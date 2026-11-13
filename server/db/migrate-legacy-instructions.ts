import type { InstructionDatabase } from './client';
import { eq, ne } from 'drizzle-orm';
import { extractInstructionMetadata } from '../../app/lib/instruction-store/metadata';
import { parseInstruction } from '../../app/lib/instruction/yaml';
import { instructionsTable, instructionStepsTable } from './schema';

export async function migrateLegacyInstructions(database: InstructionDatabase): Promise<void> {
  const rows = await database
    .select()
    .from(instructionsTable)
    .where(ne(instructionsTable.legacyYaml, ''));

  for (const row of rows) {
    const parsed = parseInstruction(row.legacyYaml);
    if (!parsed.ok) {
      throw new Error(`Cannot migrate instruction ${row.id}: ${parsed.errors.map(error => `${error.path}: ${error.message}`).join('; ')}`);
    }

    const instruction = parsed.data;
    const metadata = extractInstructionMetadata(instruction);
    await database.transaction(async (tx) => {
      await tx
        .update(instructionsTable)
        .set({
          legacyYaml: '',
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

      await tx.insert(instructionStepsTable).values(instruction.steps.map((step, position) => ({
        instructionId: row.id,
        position,
        stepId: step.id ?? null,
        text: step.text,
        duration: step.duration ?? null,
        image: step.image ?? null,
        video: step.video ?? null,
        instruction: step.instruction ?? null,
        syncEnd: step.sync_end ?? false,
        group: step.group ?? null,
        optional: step.optional ?? false,
      })));
    });
  }
}
