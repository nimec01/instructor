import type { InstructionDatabase } from './client';
import { eq, sql } from 'drizzle-orm';
import { extractInstructionMetadata } from '../../app/lib/instruction-store/metadata';
import { parseInstruction } from '../../app/lib/instruction/yaml';
import { instructionStepsToRows } from './instruction-step-rows';
import { instructionsTable, instructionStepsTable } from './schema';

export async function migrateLegacyInstructions(database: InstructionDatabase): Promise<void> {
  const columns = await database.all<{ name: string }>(sql.raw('PRAGMA table_info(instructions)'));
  if (!columns.some(column => column.name === 'yaml'))
    return;

  const rows = await database.all<{ id: string; yaml: string }>(sql`SELECT id, yaml FROM instructions WHERE yaml <> ''`);

  for (const row of rows) {
    const parsed = parseInstruction(row.yaml);
    if (!parsed.ok) {
      throw new Error(`Cannot migrate instruction ${row.id}: ${parsed.errors.map(error => `${error.path}: ${error.message}`).join('; ')}`);
    }

    const instruction = parsed.data;
    const metadata = extractInstructionMetadata(instruction);
    await database.transaction(async (tx) => {
      await tx
        .update(instructionsTable)
        .set({
          name: metadata.name,
          type: metadata.type,
          tags: metadata.tags,
          tools: instruction.tools ?? null,
          ingredients: 'ingredients' in instruction
            ? instruction.ingredients
            : null,
          stepCount: metadata.stepCount,
          estimatedDuration: metadata.estimatedDuration,
        })
        .where(eq(instructionsTable.id, row.id));

      await tx.insert(instructionStepsTable).values(instructionStepsToRows(row.id, instruction.steps));
      await tx.run(sql`UPDATE instructions SET yaml = '' WHERE id = ${row.id}`);
    });
  }
}
