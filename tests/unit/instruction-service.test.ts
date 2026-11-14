import type { InstructionRecord } from '~/lib/instruction-store/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryInstructionRepository } from '~/lib/instruction-store/memory-repository';
import {
  createInstruction,
  deleteInstruction,
  duplicateInstruction,
  getInstruction,
  listInstructions,
  updateInstruction,
} from '~/lib/instruction-store/service';
import { parseInstruction, serializeInstruction } from '~/lib/instruction/yaml';

const NOW = new Date('2026-03-01T00:00:00.000Z');

function makeRecord(id: string, yaml = `name: ${id}\nsteps:\n  - text: Step\n`): InstructionRecord {
  const parsed = parseInstruction(yaml);
  if (!parsed.ok)
    throw new Error(`Invalid test instruction: ${yaml}`);

  return {
    id,
    instruction: parsed.data,
    yaml: serializeInstruction(parsed.data),
    name: parsed.data.name,
    stepCount: parsed.data.steps.length,
    createdAt: NOW,
    updatedAt: NOW,
    cascadingUpdatedAt: NOW,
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
      if (result.ok) {
        expect(result.data.cascadingUpdatedAt).toEqual(NOW);
      }
    });

    it('includes referenced instruction timestamps when creating', async () => {
      const childTimestamp = new Date(NOW.getTime() + 100);
      const child = await createInstruction(repo, {
        id: 'child',
        allowReference: true,
        yaml: 'name: Child\nsteps:\n  - text: Child step',
      }, childTimestamp);
      expect(child.ok).toBe(true);
      if (!child.ok)
        return;

      const parent = await createInstruction(repo, {
        id: 'parent',
        yaml: 'name: Parent\nsteps:\n  - text: Start child\n    instruction: child',
      }, NOW);

      expect(parent.ok).toBe(true);
      if (parent.ok) {
        expect(parent.data.cascadingUpdatedAt).toEqual(childTimestamp);
      }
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

    it('requires an explicit reference opt-in without an access-aware repository', async () => {
      await repo.create({
        ...makeRecord('private-child'),
        allowReference: false,
      });

      const result = await createInstruction(repo, {
        yaml: `name: Parent
steps:
  - text: Start child
    instruction: private-child
`,
      }, NOW);

      expect(result).toEqual({
        ok: false,
        error: { code: 'reference_permission_denied' },
      });
    });

    it('rejects a nested instruction whose owner has not allowed references', async () => {
      await repo.create({
        ...makeRecord('private-child'),
        permissions: {
          view: true,
          edit: false,
          duplicate: false,
          delete: false,
          manageSharing: false,
          canReference: false,
        },
      });

      const result = await createInstruction(repo, {
        yaml: `name: Parent
steps:
  - text: Start child
    instruction: private-child
`,
      }, NOW);

      expect(result).toEqual({
        ok: false,
        error: { code: 'reference_permission_denied' },
      });
    });

    it('keeps existing references when permission is revoked', async () => {
      await repo.create({
        ...makeRecord('child'),
        allowReference: true,
      });
      const parent = await createInstruction(repo, {
        yaml: `name: Parent
steps:
  - text: Start child
    instruction: child
`,
      }, NOW);
      expect(parent.ok).toBe(true);
      if (!parent.ok)
        return;

      await repo.update({
        ...makeRecord('child'),
        permissions: {
          view: true,
          edit: false,
          duplicate: false,
          delete: false,
          manageSharing: false,
          canReference: false,
        },
      });

      const result = await updateInstruction(repo, parent.data.id, {
        yaml: parent.data.yaml,
      }, NOW);

      expect(result).toEqual({
        ok: false,
        error: { code: 'reference_permission_denied' },
      });
      expect((await repo.getById(parent.data.id))?.instruction.steps[0]?.instruction).toBe('child');
    });

    it('rejects unresolved references inside a nested instruction', async () => {
      await repo.create({
        ...makeRecord('child', `name: Child
steps:
  - text: Start missing grandchild
    instruction: missing-grandchild
`),
        allowReference: true,
      });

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
    it('propagates cascading timestamps through referring ancestors', async () => {
      await createInstruction(repo, {
        id: 'child',
        allowReference: true,
        yaml: 'name: Child\nsteps:\n  - text: Original',
      }, NOW);
      await createInstruction(repo, {
        id: 'parent',
        allowReference: true,
        yaml: `name: Parent
steps:
  - text: Start child
    instruction: child
`,
      }, NOW);
      await createInstruction(repo, {
        id: 'grandparent',
        yaml: `name: Grandparent
steps:
  - text: Start parent
    instruction: parent
`,
      }, NOW);
      const changedAt = new Date('2026-04-01T00:00:00.001Z');

      await updateInstruction(repo, 'child', {
        yaml: 'name: Child\nsteps:\n  - text: Changed',
        allowReference: false,
      }, changedAt);

      expect((await repo.getById('child'))?.cascadingUpdatedAt).toEqual(changedAt);
      expect((await repo.getById('parent'))?.cascadingUpdatedAt).toEqual(changedAt);
      expect((await repo.getById('grandparent'))?.cascadingUpdatedAt).toEqual(changedAt);
      expect((await repo.getById('parent'))?.updatedAt).toEqual(NOW);

      await updateInstruction(repo, 'child', {
        yaml: 'name: Child\nsteps:\n  - text: Changed',
        allowReference: false,
      }, changedAt);
      const sameMillisecondUpdate = new Date(changedAt.getTime() + 1);
      expect((await repo.getById('child'))?.cascadingUpdatedAt).toEqual(sameMillisecondUpdate);
      expect((await repo.getById('parent'))?.cascadingUpdatedAt).toEqual(sameMillisecondUpdate);
      expect((await repo.getById('grandparent'))?.cascadingUpdatedAt).toEqual(sameMillisecondUpdate);
    });

    it('keeps a shared ancestor current after a later indirect timestamp arrives', async () => {
      const indirectTimestamp = new Date(NOW.getTime() + 100);
      await createInstruction(repo, {
        id: 'child',
        allowReference: true,
        yaml: 'name: Child\nsteps:\n  - text: Original',
      }, NOW);
      await createInstruction(repo, {
        id: 'parent',
        allowReference: true,
        yaml: 'name: Parent\nsteps:\n  - text: Start child\n    instruction: child\n',
      }, NOW);
      await createInstruction(repo, {
        id: 'grandchild',
        allowReference: true,
        yaml: 'name: Grandchild\nsteps:\n  - text: Start parent\n    instruction: parent\n',
      }, indirectTimestamp);
      await createInstruction(repo, {
        id: 'shared',
        yaml: `name: Shared
steps:
  - text: Start child
    instruction: child
  - text: Start grandchild
    instruction: grandchild
`,
      }, NOW);

      await updateInstruction(repo, 'child', {
        yaml: 'name: Child\nsteps:\n  - text: Changed',
      }, new Date(NOW.getTime() + 50));

      const grandchild = await repo.getById('grandchild');
      const shared = await repo.getById('shared');
      expect(grandchild).not.toBeNull();
      expect(shared).not.toBeNull();
      if (!grandchild || !shared)
        return;

      const grandchildTimestamp = grandchild.cascadingUpdatedAt;
      const sharedTimestamp = shared.cascadingUpdatedAt;
      const grandchildMilliseconds = typeof grandchildTimestamp === 'string'
        ? Date.parse(grandchildTimestamp)
        : grandchildTimestamp.getTime();
      const sharedMilliseconds = typeof sharedTimestamp === 'string'
        ? Date.parse(sharedTimestamp)
        : sharedTimestamp.getTime();
      expect(sharedMilliseconds).toBeGreaterThanOrEqual(grandchildMilliseconds);
    });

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
      expect((await repo.getById('a'))?.yaml).toBe('name: a\nsteps:\n  - text: Step\n');
    });

    it('rejects a cycle introduced through an update', async () => {
      await repo.create({
        ...makeRecord('child'),
        allowReference: true,
      });
      const parent = await createInstruction(repo, {
        allowReference: true,
        yaml: `name: Parent
steps:
  - text: Start child
    instruction: child
`,
      }, NOW);
      expect(parent.ok).toBe(true);

      const result = await updateInstruction(repo, 'child', {
        yaml: `name: Child
steps:
  - text: Start parent
    instruction: ${parent.ok ? parent.data.id : 'missing'}
`,
      }, NOW);

      expect(result).toEqual({
        ok: false,
        error: { code: 'cyclic_reference' },
      });
      expect((await repo.getById('child'))?.instruction.steps[0]?.instruction).toBeUndefined();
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

  describe('duplicateInstruction', () => {
    it('duplicates structured fields and ordered steps with remapped media', async () => {
      const baseRepository = new MemoryInstructionRepository();
      const child = makeRecord('child');
      child.allowReference = true;
      await baseRepository.create(child);
      const source = makeRecord('source', `name: Dinner
type: recipe
tags:
  - family
tools:
  - knife
estimated_duration: 20m
ingredients:
  - onion
steps:
  - id: prepare
    text: Prepare ingredients
    image: 018f47d1-7b6a-7abc-8def-0123456789ab
    instruction: child
  - id: cook
    text: Cook dinner
    video: 018f47d1-7b6a-7abc-8def-0123456789ac
`);
      source.allowReference = true;
      source.yaml = 'intentionally stale and invalid: [';
      await baseRepository.create(source);

      let savedAssetIds: string[] = [];
      const repository = Object.assign(baseRepository, {
        async saveWithMedia(
          record: InstructionRecord,
          options: { mode: 'create' | 'update'; assetIds: string[]; draftId?: string },
        ) {
          savedAssetIds = options.assetIds;
          const saved = options.mode === 'create'
            ? await baseRepository.create(record)
            : await baseRepository.update(record);
          if (!saved)
            return { ok: false as const, code: 'not_found' as const };
          return { ok: true as const, record: saved, cleanupObjectKeys: [] };
        },
      });

      const result = await duplicateInstruction(repository, 'source', {
        id: 'copy',
        ownerId: 'owner',
        draftId: 'copy-draft',
        mediaIdMapping: {
          '018f47d1-7b6a-7abc-8def-0123456789ab': '018f47d1-7b6a-7abc-8def-0123456789ad',
          '018f47d1-7b6a-7abc-8def-0123456789ac': '018f47d1-7b6a-7abc-8def-0123456789ae',
        },
        now: NOW,
      });

      expect(result.ok).toBe(true);
      if (!result.ok)
        return;

      expect(result.data).toMatchObject({
        id: 'copy',
        ownerId: 'owner',
        name: 'Copy of Dinner',
        instruction: {
          type: 'recipe',
          tags: ['family'],
          tools: ['knife'],
          estimated_duration: '20m',
          ingredients: ['onion'],
          steps: [
            {
              id: 'prepare',
              text: 'Prepare ingredients',
              image: '018f47d1-7b6a-7abc-8def-0123456789ad',
              instruction: 'child',
            },
            {
              id: 'cook',
              text: 'Cook dinner',
              video: '018f47d1-7b6a-7abc-8def-0123456789ae',
            },
          ],
        },
      });
      expect(result.data.createdAt).toBe(NOW);
      expect(savedAssetIds).toEqual([
        '018f47d1-7b6a-7abc-8def-0123456789ad',
        '018f47d1-7b6a-7abc-8def-0123456789ae',
      ]);
    });
  });

  describe('deleteInstruction', () => {
    it('propagates cascading timestamps when a referenced instruction is deleted', async () => {
      await createInstruction(repo, {
        id: 'child',
        allowReference: true,
        yaml: 'name: Child\nsteps:\n  - text: Child step',
      }, NOW);
      await createInstruction(repo, {
        id: 'parent',
        allowReference: true,
        yaml: `name: Parent
steps:
  - text: Start child
    instruction: child
`,
      }, NOW);
      await createInstruction(repo, {
        id: 'grandparent',
        yaml: `name: Grandparent
steps:
  - text: Start parent
    instruction: parent
`,
      }, NOW);
      const deletedAt = new Date('2026-04-01T00:00:00.001Z');

      vi.useFakeTimers();
      vi.setSystemTime(deletedAt);
      try {
        const result = await deleteInstruction(repo, 'child');

        expect(result.ok).toBe(true);
        expect(await repo.getByIdForReference?.('child')).toMatchObject({ status: 'deleted' });
        expect((await repo.getById('parent'))?.cascadingUpdatedAt).toEqual(deletedAt);
        expect((await repo.getById('grandparent'))?.cascadingUpdatedAt).toEqual(deletedAt);
      } finally {
        vi.useRealTimers();
      }
    });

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
