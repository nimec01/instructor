import type { InstructionRecord } from '~/lib/instruction-store/types';
import { describe, expect, it } from 'vitest';
import { MemoryInstructionRepository } from '~/lib/instruction-store/memory-repository';
import {
  createInstruction,
  deleteInstruction,
  getInstruction,
  listInstructions,
  updateInstruction,
} from '~/lib/instruction-store/service';

const NOW = new Date('2026-03-01T00:00:00.000Z');

function expectRecord(record: InstructionRecord | undefined, yaml: string): void {
  expect(record).toBeDefined();
  expect(record!.yaml).toBe(yaml);
}

describe('instruction service', () => {
  describe('listInstructions', () => {
    it('returns the stored records in id order', async () => {
      const repo = new MemoryInstructionRepository();
      await repo.create({ id: 'b', yaml: 'b', createdAt: NOW, updatedAt: NOW });
      await repo.create({ id: 'a', yaml: 'a', createdAt: NOW, updatedAt: NOW });

      const records = await listInstructions(repo);

      expect(records.map(record => record.id)).toEqual(['a', 'b']);
    });

    it('returns an empty list when the store is empty', async () => {
      const repo = new MemoryInstructionRepository();
      expect(await listInstructions(repo)).toEqual([]);
    });
  });

  describe('getInstruction', () => {
    it('returns the instruction for an existing id', async () => {
      const repo = new MemoryInstructionRepository();
      await repo.create({ id: 'known', yaml: 'yaml-known', createdAt: NOW, updatedAt: NOW });

      const result = await getInstruction(repo, 'known');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expectRecord(result.data, 'yaml-known');
      }
    });

    it('reports not_found for a missing id', async () => {
      const repo = new MemoryInstructionRepository();

      const result = await getInstruction(repo, 'missing');

      expect(result).toEqual({ ok: false, error: { code: 'not_found' } });
    });
  });

  describe('createInstruction', () => {
    it('creates an instruction with generated timestamps', async () => {
      const repo = new MemoryInstructionRepository();

      const result = await createInstruction(repo, { id: 'new', yaml: 'yaml-new' }, NOW);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.id).toBe('new');
        expect(result.data.yaml).toBe('yaml-new');
        expect(result.data.createdAt).toBe(NOW);
        expect(result.data.updatedAt).toBe(NOW);
      }
    });

    it('reports missing_id when the id is absent', async () => {
      const repo = new MemoryInstructionRepository();

      const result = await createInstruction(repo, { id: '', yaml: 'yaml' }, NOW);

      expect(result).toEqual({ ok: false, error: { code: 'missing_id' } });
    });

    it('reports missing_yaml when the yaml is absent', async () => {
      const repo = new MemoryInstructionRepository();

      const result = await createInstruction(repo, { id: 'new', yaml: '' }, NOW);

      expect(result).toEqual({ ok: false, error: { code: 'missing_yaml' } });
    });

    it('reports conflict when the id already exists', async () => {
      const repo = new MemoryInstructionRepository();
      await repo.create({ id: 'dup', yaml: 'first', createdAt: NOW, updatedAt: NOW });

      const result = await createInstruction(repo, { id: 'dup', yaml: 'second' }, NOW);

      expect(result).toEqual({ ok: false, error: { code: 'conflict' } });
    });
  });

  describe('updateInstruction', () => {
    it('updates the yaml and refreshes the timestamp', async () => {
      const repo = new MemoryInstructionRepository();
      await repo.create({ id: 'a', yaml: 'old', createdAt: NOW, updatedAt: NOW });
      const later = new Date('2026-04-01T00:00:00.000Z');

      const result = await updateInstruction(repo, 'a', { yaml: 'new' }, later);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expectRecord(result.data, 'new');
        expect(result.data.updatedAt).toBe(later);
        expect(result.data.createdAt).toBe(NOW);
      }
    });

    it('reports missing_yaml when the yaml is absent', async () => {
      const repo = new MemoryInstructionRepository();

      const result = await updateInstruction(repo, 'a', { yaml: '' }, NOW);

      expect(result).toEqual({ ok: false, error: { code: 'missing_yaml' } });
    });

    it('reports not_found when the id does not exist', async () => {
      const repo = new MemoryInstructionRepository();

      const result = await updateInstruction(repo, 'missing', { yaml: 'yaml' }, NOW);

      expect(result).toEqual({ ok: false, error: { code: 'not_found' } });
    });
  });

  describe('deleteInstruction', () => {
    it('deletes an existing instruction', async () => {
      const repo = new MemoryInstructionRepository();
      await repo.create({ id: 'gone', yaml: 'yaml', createdAt: NOW, updatedAt: NOW });

      const result = await deleteInstruction(repo, 'gone');

      expect(result).toEqual({ ok: true, data: undefined });
      expect(await repo.getById('gone')).toBeNull();
    });

    it('reports not_found when the id does not exist', async () => {
      const repo = new MemoryInstructionRepository();

      const result = await deleteInstruction(repo, 'missing');

      expect(result).toEqual({ ok: false, error: { code: 'not_found' } });
    });
  });
});
