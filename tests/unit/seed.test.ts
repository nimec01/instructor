import { describe, expect, it } from 'vitest';
import { MemoryInstructionRepository } from '~/lib/instruction-store/memory-repository';
import { seedInstructions } from '~/lib/instruction-store/seed';

describe('seedInstructions', () => {
  it('seeds the recipe and chore documents', async () => {
    const repo = new MemoryInstructionRepository();

    const result = await seedInstructions(repo);

    const names = result.map(record => record.name).sort();
    expect(names).toEqual(['Morning Chore', 'Pasta Dinner']);
    expect(await repo.list()).toHaveLength(2);
  });

  it('is idempotent and does not overwrite existing documents', async () => {
    const repo = new MemoryInstructionRepository();

    await seedInstructions(repo);

    const before = await repo.getById((await repo.list()).find(r => r.name === 'Pasta Dinner')?.id ?? '');
    const secondResult = await seedInstructions(repo);

    const after = await repo.getById((await repo.list()).find(r => r.name === 'Pasta Dinner')?.id ?? '');
    expect(secondResult).toHaveLength(0);
    expect(after).toEqual(before);
    expect(await repo.list()).toHaveLength(2);
  });
});
