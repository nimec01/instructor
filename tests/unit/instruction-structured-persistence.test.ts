/// <reference types="node" />

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { createInstruction, deleteInstruction, getInstruction, updateInstruction } from '~/lib/instruction-store/service';
import { parseInstruction } from '~/lib/instruction/yaml';
import { applyMigrations, createReadyDatabase } from '../../server/db/client';
import { createDrizzleRepository } from '../../server/db/drizzle-repository';
import { instructionsTable, instructionStepsTable } from '../../server/db/schema';

const databases: Array<{
  close: () => void;
  directory: string;
}> = [];

afterEach(async () => {
  for (const database of databases.splice(0)) {
    database.close();
    await rm(database.directory, { recursive: true, force: true });
  }
});

async function createStore() {
  const directory = await mkdtemp(join(tmpdir(), 'instructor-instructions-'));
  const ready = await createReadyDatabase({
    dsn: `file:${join(directory, 'instructions.db')}`,
  });
  databases.push({
    close: ready.close,
    directory,
  });

  return {
    database: ready.database,
    repository: createDrizzleRepository(ready.database),
  };
}

describe('structured instruction persistence', () => {
  it('does not retain a YAML column in the instruction table', async () => {
    const { database } = await createStore();
    const columns = await database.all<{ name: string }>(sql.raw('PRAGMA table_info(instructions)'));

    expect(columns.some(column => column.name === 'yaml')).toBe(false);
  });

  it('stores authored fields and ordered steps, then generates normalized YAML on reload', async () => {
    const { database, repository } = await createStore();
    const authoredYaml = `# Private author note
name: Structured recipe
type: recipe
tags:
  - dinner
tools:
  - name: skillet
    optional: true
estimated_duration: 25m
ingredients:
  - 2 onions
steps:
  - id: prepare
    text: Chop the onions
  - id: cook
    text: Cook them in the skillet
    duration: 10m
`;

    const created = await createInstruction(repository, { yaml: authoredYaml });

    expect(created.ok).toBe(true);
    if (!created.ok)
      return;

    expect(created.data.yaml).not.toContain('Private author note');
    expect(created.data.instruction).toEqual({
      name: 'Structured recipe',
      type: 'recipe',
      tags: ['dinner'],
      tools: [
        { name: 'skillet', optional: true },
      ],
      estimated_duration: '25m',
      ingredients: ['2 onions'],
      steps: [
        { id: 'prepare', text: 'Chop the onions' },
        { id: 'cook', text: 'Cook them in the skillet', duration: '10m' },
      ],
    });
    const storedRows = await database
      .select()
      .from(instructionsTable)
      .where(eq(instructionsTable.id, created.data.id));
    expect(storedRows[0]?.tools).toEqual([
      { name: 'skillet', optional: true },
    ]);
    expect(storedRows[0]?.ingredients).toEqual(['2 onions']);

    const createdReload = await getInstruction(repository, created.data.id);
    expect(createdReload.ok).toBe(true);
    if (createdReload.ok) {
      expect(createdReload.data.instruction).toEqual(created.data.instruction);
      expect(parseInstruction(createdReload.data.yaml)).toEqual({
        ok: true,
        data: createdReload.data.instruction,
      });
    }

    const updated = await updateInstruction(repository, created.data.id, {
      yaml: `name: Structured recipe
type: recipe
ingredients:
  - 3 onions
steps:
  - id: cook
    text: Cook them
  - id: serve
    text: Serve dinner
`,
    });

    expect(updated.ok).toBe(true);
    const reloaded = await getInstruction(repository, created.data.id);

    expect(reloaded.ok).toBe(true);
    if (reloaded.ok) {
      expect(reloaded.data.instruction.steps.map(step => step.id)).toEqual(['cook', 'serve']);
      expect('ingredients' in reloaded.data.instruction
        ? reloaded.data.instruction.ingredients
        : undefined).toEqual(['3 onions']);
      expect(reloaded.data.yaml).toContain('Serve dinner');
      expect(reloaded.data.yaml).not.toContain('Private author note');
    }
  });

  it('advances cascading timestamps for concurrent updates', async () => {
    const { repository } = await createStore();
    const created = await createInstruction(repository, {
      yaml: 'name: Concurrent recipe\nsteps:\n  - id: prepare\n    text: Prepare\n',
    });
    expect(created.ok).toBe(true);
    if (!created.ok)
      return;

    const createdTimestamp = created.data.cascadingUpdatedAt;
    const requestedAt = new Date((typeof createdTimestamp === 'string'
      ? Date.parse(createdTimestamp)
      : createdTimestamp.getTime()) + 1000);
    const updates = await Promise.all([
      updateInstruction(repository, created.data.id, {
        yaml: 'name: Concurrent recipe\nsteps:\n  - id: prepare\n    text: Prepare first update\n',
      }, requestedAt),
      updateInstruction(repository, created.data.id, {
        yaml: 'name: Concurrent recipe\nsteps:\n  - id: prepare\n    text: Prepare second update\n',
      }, requestedAt),
    ]);

    expect(updates.every(update => update.ok)).toBe(true);

    const reloaded = await getInstruction(repository, created.data.id);
    expect(reloaded.ok).toBe(true);
    if (reloaded.ok) {
      const savedTimestamp = reloaded.data.cascadingUpdatedAt;
      const savedMilliseconds = typeof savedTimestamp === 'string'
        ? Date.parse(savedTimestamp)
        : savedTimestamp.getTime();
      expect(savedMilliseconds).toBeGreaterThan(requestedAt.getTime());
    }
  });

  it('keeps shared ancestors current across multiple reference paths', async () => {
    const { repository } = await createStore();
    const now = new Date('2026-03-01T00:00:00.000Z');
    const indirectTimestamp = new Date(now.getTime() + 100);
    const child = await createInstruction(repository, {
      yaml: 'name: Child\nsteps:\n  - text: Original\n',
      allowReference: true,
    }, now);
    expect(child.ok).toBe(true);
    if (!child.ok)
      return;

    const parent = await createInstruction(repository, {
      yaml: `name: Parent
steps:
  - text: Start child
    instruction: ${child.data.id}
`,
      allowReference: true,
    }, now);
    expect(parent.ok).toBe(true);
    if (!parent.ok)
      return;

    const grandchild = await createInstruction(repository, {
      yaml: `name: Grandchild
steps:
  - text: Start parent
    instruction: ${parent.data.id}
`,
      allowReference: true,
    }, indirectTimestamp);
    expect(grandchild.ok).toBe(true);
    if (!grandchild.ok)
      return;

    const shared = await createInstruction(repository, {
      yaml: `name: Shared
steps:
  - text: Start child
    instruction: ${child.data.id}
  - text: Start grandchild
    instruction: ${grandchild.data.id}
`,
    }, now);
    expect(shared.ok).toBe(true);
    if (!shared.ok)
      return;

    const updated = await updateInstruction(repository, child.data.id, {
      yaml: 'name: Child\nsteps:\n  - text: Changed\n',
    }, new Date(now.getTime() + 50));
    expect(updated.ok).toBe(true);

    const reloadedGrandchild = await getInstruction(repository, grandchild.data.id);
    const reloadedShared = await getInstruction(repository, shared.data.id);
    expect(reloadedGrandchild.ok && reloadedShared.ok).toBe(true);
    if (reloadedGrandchild.ok && reloadedShared.ok) {
      const grandchildTimestamp = reloadedGrandchild.data.cascadingUpdatedAt;
      const sharedTimestamp = reloadedShared.data.cascadingUpdatedAt;
      const grandchildMilliseconds = typeof grandchildTimestamp === 'string'
        ? Date.parse(grandchildTimestamp)
        : grandchildTimestamp.getTime();
      const sharedMilliseconds = typeof sharedTimestamp === 'string'
        ? Date.parse(sharedTimestamp)
        : sharedTimestamp.getTime();
      expect(sharedMilliseconds).toBeGreaterThanOrEqual(grandchildMilliseconds);
    }
  });

  it('stores reference permissions and ordered nested instruction keys', async () => {
    const { database, repository } = await createStore();
    const child = await createInstruction(repository, {
      yaml: 'name: Nested\nsteps:\n  - text: Child step\n',
      allowReference: true,
    });
    expect(child.ok).toBe(true);
    if (!child.ok)
      return;

    const parent = await createInstruction(repository, {
      yaml: `name: Parent
steps:
  - text: Before
  - text: Start nested
    instruction: ${child.data.id}
  - text: After
`,
      allowReference: true,
    });

    expect(parent.ok).toBe(true);
    if (!parent.ok)
      return;

    const reloaded = await getInstruction(repository, parent.data.id);
    expect(reloaded.ok).toBe(true);
    if (reloaded.ok) {
      expect(reloaded.data.allowReference).toBe(true);
      expect(reloaded.data.instruction.steps.map(step => step.instruction ?? null)).toEqual([
        null,
        child.data.id,
        null,
      ]);
    }

    const rows = await database
      .select()
      .from(instructionStepsTable)
      .where(eq(instructionStepsTable.instructionId, parent.data.id));
    expect(rows.map(row => [row.position, row.instruction])).toEqual([
      [0, null],
      [1, child.data.id],
      [2, null],
    ]);

    const defaultPermission = await createInstruction(repository, {
      yaml: 'name: Default permission\nsteps:\n  - text: Private step\n',
    });
    expect(defaultPermission.ok && defaultPermission.data.allowReference).toBe(false);

    expect(await deleteInstruction(repository, child.data.id)).toEqual({
      ok: true,
      data: undefined,
    });
    expect(await getInstruction(repository, child.data.id)).toEqual({
      ok: false,
      error: { code: 'not_found' },
    });
    expect(await repository.getByIdForReference?.(child.data.id)).toEqual({
      status: 'deleted',
    });
    const retainedParent = await getInstruction(repository, parent.data.id);
    expect(retainedParent.ok && retainedParent.data.instruction.steps[1]?.instruction).toBe(child.data.id);
  });

  it('initializes a new instruction from newer referenced timestamps', async () => {
    const { repository } = await createStore();
    const now = new Date('2026-03-01T00:00:00.000Z');
    const childTimestamp = new Date(now.getTime() + 100);
    const child = await createInstruction(repository, {
      yaml: 'name: Child\nsteps:\n  - text: Child step\n',
      allowReference: true,
    }, childTimestamp);
    expect(child.ok).toBe(true);
    if (!child.ok)
      return;

    const parent = await createInstruction(repository, {
      yaml: `name: Parent
steps:
  - text: Start child
    instruction: ${child.data.id}
`,
    }, now);

    expect(parent.ok).toBe(true);
    if (parent.ok) {
      expect(parent.data.cascadingUpdatedAt).toEqual(childTimestamp);
    }
  });

  it('prevents concurrent saves from creating a reference cycle', async () => {
    const { repository } = await createStore();
    const first = await createInstruction(repository, {
      yaml: 'name: First\nsteps:\n  - text: First step\n',
      allowReference: true,
    });
    const second = await createInstruction(repository, {
      yaml: 'name: Second\nsteps:\n  - text: Second step\n',
      allowReference: true,
    });
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok)
      return;

    const updates = await Promise.all([
      updateInstruction(repository, first.data.id, {
        yaml: `name: First\nsteps:\n  - text: Start second\n    instruction: ${second.data.id}\n`,
      }),
      updateInstruction(repository, second.data.id, {
        yaml: `name: Second\nsteps:\n  - text: Start first\n    instruction: ${first.data.id}\n`,
      }),
    ]);
    expect(updates.filter(result => !result.ok).map(result => result.error.code)).toEqual([
      'cyclic_reference',
    ]);

    const firstReloaded = await getInstruction(repository, first.data.id);
    const secondReloaded = await getInstruction(repository, second.data.id);
    expect(firstReloaded.ok && secondReloaded.ok).toBe(true);
    if (firstReloaded.ok && secondReloaded.ok) {
      expect(
        firstReloaded.data.instruction.steps[0]?.instruction === second.data.id
        && secondReloaded.data.instruction.steps[0]?.instruction === first.data.id,
      ).toBe(false);
    }
  });

  it('can reapply schema migrations without error', async () => {
    const { database } = await createStore();

    await applyMigrations(database);

    const columns = await database.all<{ name: string }>(sql.raw('PRAGMA table_info(instructions)'));
    expect(columns.some(column => column.name === 'yaml')).toBe(false);
  });
});
