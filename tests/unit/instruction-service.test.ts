import type { InstructionRecord } from '~/lib/instruction-store/types';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryInstructionRepository } from '~/lib/instruction-store/memory-repository';
import {
  createInstruction,
  deleteInstruction,
  getInstruction,
  listInstructions,
  updateInstruction,
} from '~/lib/instruction-store/service';

const NOW = new Date('2026-03-01T00:00:00.000Z');

function makeRecord(id: string, yaml = `name: ${id}\nsteps:\n`): InstructionRecord {
  return {
    id,
    yaml,
    name: id,
    stepCount: 0,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

describe('instruction service', () => {
  let repo: MemoryInstructionRepository;

  beforeEach(() => {
    repo = new MemoryInstructionRepository();
  });

  describe('listInstructions', () => {
    it('returns the stored records in id order', async () => {
      await repo.create(makeRecord('b'));
      await repo.create(makeRecord('a'));

      const records = await listInstructions(repo);

      expect(records.map(record => record.id)).toEqual(['a', 'b']);
    });

    it('returns an empty list when the store is empty', async () => {
      expect(await listInstructions(repo)).toEqual([]);
    });
  });

  describe('getInstruction', () => {
    it('returns the instruction for an existing id', async () => {
      await repo.create(makeRecord('known'));

      const result = await getInstruction(repo, 'known');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.id).toBe('known');
      }
    });

    it('reports not_found for a missing id', async () => {
      const result = await getInstruction(repo, 'missing');

      expect(result).toEqual({
        ok: false,
        error: { code: 'not_found' },
      });
    });
  });

  describe('createInstruction', () => {
    it('creates an instruction with generated timestamps', async () => {
      const result = await createInstruction(
        repo,
        {
          yaml: 'name: New\nsteps:\n  - id: s1\n    text: Step',
        },
        NOW,
      );

      expect(result.ok).toBe(true);
    });

    it('reports missing_yaml when the yaml is absent', async () => {
      const result = await createInstruction(repo, { yaml: '' }, NOW);

      expect(result).toEqual({
        ok: false,
        error: { code: 'missing_yaml' },
      });
    });

    it('reports invalid_yaml when the yaml does not parse', async () => {
      const result = await createInstruction(
        repo,
        { yaml: 'invalid: [yaml' },
        NOW,
      );

      expect(result).toEqual({
        ok: false,
        error: { code: 'invalid_yaml' },
      });
    });

    it('rejects a nested instruction reference that cannot be resolved', async () => {
      const result = await createInstruction(
        repo,
        {
          yaml: `name: Parent
steps:
  - text: Start child
    instruction: missing-child
`,
        },
        NOW,
      );

      expect(result).toEqual({
        ok: false,
        error: { code: 'unresolved_reference' },
      });
    });

    it('rejects a nested instruction with invalid YAML', async () => {
      await repo.create(makeRecord('broken-child', 'name: [invalid'));

      const result = await createInstruction(
        repo,
        {
          yaml: `name: Parent
steps:
  - text: Start child
    instruction: broken-child
`,
        },
        NOW,
      );

      expect(result).toEqual({
        ok: false,
        error: { code: 'invalid_nested_instruction' },
      });
    });

    it('rejects unresolved references inside a nested instruction', async () => {
      await repo.create(makeRecord('child', `name: Child
steps:
  - text: Start missing grandchild
    instruction: missing-grandchild
`));

      const result = await createInstruction(
        repo,
        {
          yaml: `name: Parent
steps:
  - text: Start child
    instruction: child
`,
        },
        NOW,
      );

      expect(result).toEqual({
        ok: false,
        error: { code: 'unresolved_reference' },
      });
    });
  });

  describe('updateInstruction', () => {
    it('updates the yaml and refreshes the timestamp', async () => {
      await repo.create(makeRecord('a'));
      const later = new Date('2026-04-01T00:00:00.000Z');

      const result = await updateInstruction(
        repo,
        'a',
        { yaml: 'name: A\nsteps:\n  - id: s1\n    text: Step' },
        later,
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.updatedAt).toBe(later);
        expect(result.data.createdAt).toBe(NOW);
      }
    });

    it('reports missing_yaml when the yaml is absent', async () => {
      const result = await updateInstruction(repo, 'a', { yaml: '' }, NOW);

      expect(result).toEqual({
        ok: false,
        error: { code: 'missing_yaml' },
      });
    });

    it('reports invalid_yaml when the yaml does not parse', async () => {
      await repo.create(makeRecord('a'));

      const result = await updateInstruction(
        repo,
        'a',
        { yaml: 'not: [valid' },
        NOW,
      );

      expect(result).toEqual({
        ok: false,
        error: { code: 'invalid_yaml' },
      });
    });

    it('does not update an instruction with an unresolved nested reference', async () => {
      await repo.create(makeRecord('a'));

      const result = await updateInstruction(
        repo,
        'a',
        {
          yaml: `name: A
steps:
  - text: Start child
    instruction: missing-child
`,
        },
        NOW,
      );

      expect(result).toEqual({
        ok: false,
        error: { code: 'unresolved_reference' },
      });
      expect((await repo.getById('a'))?.yaml).toBe('name: a\nsteps:\n');
    });

    it('reports not_found when the id does not exist', async () => {
      const result = await updateInstruction(
        repo,
        'missing',
        { yaml: 'name: A\nsteps:\n  - id: s1\n    text: Step' },
        NOW,
      );

      expect(result).toEqual({
        ok: false,
        error: { code: 'not_found' },
      });
    });
  });

  describe('deleteInstruction', () => {
    it('deletes an existing instruction', async () => {
      await repo.create(makeRecord('gone'));

      const result = await deleteInstruction(repo, 'gone');

      expect(result).toEqual({ ok: true, data: undefined });
      expect(await repo.getById('gone')).toBeNull();
    });

    it('reports not_found when the id does not exist', async () => {
      const result = await deleteInstruction(repo, 'missing');

      expect(result).toEqual({
        ok: false,
        error: { code: 'not_found' },
      });
    });
  });
});
