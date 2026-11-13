/// <reference types="node" />

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { createInstruction, getInstruction, updateInstruction } from '~/lib/instruction-store/service';
import { parseInstruction } from '~/lib/instruction/yaml';
import { createReadyDatabase } from '../../server/db/client';
import { createDrizzleRepository } from '../../server/db/drizzle-repository';
import { migrateLegacyInstructions } from '../../server/db/migrate-legacy-instructions';
import { instructionsTable } from '../../server/db/schema';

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
    expect(storedRows[0]?.legacyYaml).toBe('');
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

  it('converts legacy YAML rows into structured data and clears the imported source', async () => {
    const { database, repository } = await createStore();
    const now = new Date('2026-01-01T00:00:00.000Z');
    await database.insert(instructionsTable).values({
      id: 'legacy',
      legacyYaml: `# One-time migration comment
name: Legacy recipe
type: recipe
ingredients:
  - tomatoes
steps:
  - id: first
    text: Prepare
  - id: second
    text: Cook
`,
      name: 'Stale metadata',
      type: null,
      tags: null,
      tools: null,
      ingredients: null,
      stepCount: 0,
      estimatedDuration: null,
      createdAt: now,
      updatedAt: now,
      ownerId: null,
    });

    await migrateLegacyInstructions(database);

    const migrated = await repository.getById('legacy');
    const rows = await database
      .select({ legacyYaml: instructionsTable.legacyYaml })
      .from(instructionsTable);

    expect(migrated?.name).toBe('Legacy recipe');
    expect(migrated?.instruction.steps.map(step => step.id)).toEqual(['first', 'second']);
    expect(migrated?.yaml).not.toContain('One-time migration comment');
    expect(rows[0]?.legacyYaml).toBe('');
  });
});
