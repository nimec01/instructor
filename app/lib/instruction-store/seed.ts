import type { InstructionRepository } from './repository';
import type { InstructionRecord } from './types';
import { v7 as uuidv7 } from 'uuid';
// Relative imports keep this module runnable under `tsx` from the seed CLI,
// which does not apply the `~/` alias.
import { parseInstruction, serializeInstruction } from '../../lib/instruction/yaml';
import { extractInstructionMetadata } from './metadata';
import { seedSources } from './seed-data';

export type SeedOutcome = InstructionRecord[];

/**
 * Idempotently inserts the bundled seed documents. Documents whose name already
 * exists in the repository are left untouched so a stored document is never
 * overwritten by a seed.
 */
export async function seedInstructions(
  repository: InstructionRepository,
  now: Date = new Date(),
): Promise<SeedOutcome> {
  const created: InstructionRecord[] = [];
  const existing = await repository.list();
  const existingNames = new Set(existing.map(record => record.name));

  for (const source of seedSources) {
    const result = parseInstruction(source.yaml);

    if (!result.ok) {
      throw new Error(`Seed YAML document is not a valid instruction`);
    }

    const metadata = extractInstructionMetadata(result.data);

    if (existingNames.has(metadata.name)) {
      continue;
    }

    const record: InstructionRecord = {
      id: uuidv7(),
      instruction: result.data,
      yaml: serializeInstruction(result.data),
      ...metadata,
      createdAt: now,
      updatedAt: now,
      cascadingUpdatedAt: now,
    };

    created.push(await repository.create(record));
    existingNames.add(metadata.name);
  }

  return created;
}
