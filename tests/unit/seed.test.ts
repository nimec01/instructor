import { describe, expect, it } from 'vitest';
import { MemoryInstructionRepository } from '~/lib/instruction-store/memory-repository';
import { seedInstructions } from '~/lib/instruction-store/seed';

describe('seedInstructions', () => {
  it('seeds the recipe and chore documents', async () => {
    const repo = new MemoryInstructionRepository();

    const result = await seedInstructions(repo);

    const ids = result.map(record => record.id).sort();
    expect(ids).toEqual(['morning-chore', 'pasta-dinner']);
    expect(await repo.list()).toHaveLength(2);
  });

  it('is idempotent and does not overwrite existing documents', async () => {
    const repo = new MemoryInstructionRepository();

    await seedInstructions(repo);

    const before = await repo.getById('pasta-dinner');
    const secondResult = await seedInstructions(repo);

    const after = await repo.getById('pasta-dinner');
    expect(secondResult).toHaveLength(0);
    expect(after).toEqual(before);
    expect(await repo.list()).toHaveLength(2);
  });
});
