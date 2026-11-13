import type { InstructionRecord } from '~/lib/instruction-store/types';
import { describe, expect, it } from 'vitest';
import { MemoryInstructionRepository } from '~/lib/instruction-store/memory-repository';
import { serializeInstruction } from '~/lib/instruction/yaml';

function makeRecord(id: string, text = id): InstructionRecord {
  const instruction = {
    name: id,
    steps: [
      { text },
    ],
  };

  return {
    id,
    instruction,
    yaml: serializeInstruction(instruction),
    name: id,
    stepCount: instruction.steps.length,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    cascadingUpdatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

describe('memoryInstructionRepository', () => {
  it('lists records in id order', async () => {
    const repo = new MemoryInstructionRepository();
    await repo.create(makeRecord('b'));
    await repo.create(makeRecord('a'));

    const records = await repo.list();

    expect(records.map(record => record.id)).toEqual(['a', 'b']);
  });

  it('returns an empty list when empty', async () => {
    const repo = new MemoryInstructionRepository();
    expect(await repo.list()).toEqual([]);
  });

  it('gets a record by id', async () => {
    const repo = new MemoryInstructionRepository();
    await repo.create(makeRecord('a'));

    const record = await repo.getById('a');

    expect(record?.instruction.name).toBe('a');
  });

  it('returns null when getting a missing record', async () => {
    const repo = new MemoryInstructionRepository();
    expect(await repo.getById('missing')).toBeNull();
  });

  it('creates and returns the record', async () => {
    const repo = new MemoryInstructionRepository();
    const record = makeRecord('created');

    const created = await repo.create(record);

    expect(created.id).toBe('created');
    expect(await repo.getById('created')).toEqual(record);
  });

  it('overwrites a record when creating with an existing id', async () => {
    const repo = new MemoryInstructionRepository();
    await repo.create(makeRecord('dup', 'first'));
    await repo.create(makeRecord('dup', 'second'));

    expect((await repo.getById('dup'))?.instruction.steps[0]?.text).toBe('second');
  });

  it('updates an existing record and returns it', async () => {
    const repo = new MemoryInstructionRepository();
    await repo.create(makeRecord('a', 'old'));
    const updatedAt = new Date('2026-02-01T00:00:00.000Z');

    const updated = await repo.update({
      ...makeRecord('a', 'new'),
      updatedAt,
    });

    expect(updated?.instruction.steps[0]?.text).toBe('new');
    expect(updated?.updatedAt).toBe(updatedAt);
  });

  it('returns null when updating a missing record', async () => {
    const repo = new MemoryInstructionRepository();
    expect(await repo.update(makeRecord('missing'))).toBeNull();
  });

  it('deletes a record and reports it was removed', async () => {
    const repo = new MemoryInstructionRepository();
    await repo.create(makeRecord('gone'));

    expect(await repo.delete('gone')).toBe(true);
    expect(await repo.getById('gone')).toBeNull();
  });

  it('returns false when deleting a missing record', async () => {
    const repo = new MemoryInstructionRepository();
    expect(await repo.delete('missing')).toBe(false);
  });
});
