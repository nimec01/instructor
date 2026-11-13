/// <reference types="node" />

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { createInstruction, getInstruction, updateInstruction } from '~/lib/instruction-store/service';
import { parseInstruction } from '~/lib/instruction/yaml';
import { applyMigrations, applyMigrationsBeforeYamlDrop, createDatabase, createReadyDatabase } from '../../server/db/client';
import { createDrizzleRepository } from '../../server/db/drizzle-repository';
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

async function createStoreBeforeYamlDrop() {
  const directory = await mkdtemp(join(tmpdir(), 'instructor-instructions-'));
  const ready = createDatabase({
    dsn: `file:${join(directory, 'instructions.db')}`,
  });
  databases.push({
    close: ready.close,
    directory,
  });

  await applyMigrationsBeforeYamlDrop(ready.database);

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

  it('converts existing YAML rows before dropping the YAML column', async () => {
    const { database, repository } = await createStoreBeforeYamlDrop();
    const legacyYaml = `# One-time migration comment
name: Legacy recipe
type: recipe
ingredients:
  - tomatoes
steps:
  - id: first
    text: Prepare
  - id: second
    text: Cook
`;
    await database.run(sql`
      INSERT INTO instructions (
        id, yaml, name, type, tags, tools, ingredients, step_count,
        estimated_duration, created_at, updated_at, owner_id
      ) VALUES (
        'legacy', ${legacyYaml}, 'Stale metadata', NULL, NULL, NULL, NULL,
        0, NULL, 1767225600000, 1767225600000, NULL
      )
    `);
    await applyMigrations(database);
    await applyMigrations(database);

    const migrated = await repository.getById('legacy');
    const columns = await database.all<{ name: string }>(sql.raw('PRAGMA table_info(instructions)'));

    expect(migrated?.name).toBe('Legacy recipe');
    expect(migrated?.instruction.steps.map(step => step.id)).toEqual(['first', 'second']);
    expect(migrated?.yaml).not.toContain('One-time migration comment');
    expect(columns.some(column => column.name === 'yaml')).toBe(false);
  });
});
