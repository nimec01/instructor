import type { InstructionRepository } from './repository';
import type { InstructionRecord } from './types';
import { seedSources } from './seed-data';

export type SeedOutcome = InstructionRecord[];

/**
 * Idempotently inserts the bundled seed documents. Documents whose id already
 * exists are left untouched so a stored document is never overwritten by a
 * seed.
 */
export async function seedInstructions(
  repository: InstructionRepository,
  now: Date = new Date(),
): Promise<SeedOutcome> {
  const created: InstructionRecord[] = [];

  for (const source of seedSources) {
    if (await repository.getById(source.id)) {
      continue;
    }

    const record: InstructionRecord = {
      id: source.id,
      yaml: source.yaml,
      createdAt: now,
      updatedAt: now,
    };

    created.push(await repository.create(record));
  }

  return created;
}
