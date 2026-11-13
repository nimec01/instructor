/// <reference types="node" />

import type { Client } from '@libsql/client';
import type { LibSQLDatabase } from 'drizzle-orm/libsql';
import { mkdirSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { migrateLegacyInstructions } from './migrate-legacy-instructions';
import { databaseSchema } from './schema';

// The working directory is the project root in development and `/app` in the
// container. Deriving the root from `import.meta.url` does not survive Nitro's
// bundling: the generated entry URL (`file:///_entry.js`) resolves to `/`,
// which would put the data directory at `/.data`.
const rootDir = process.cwd();
const defaultDatabasePath = resolve(rootDir, '.data', 'local.db');
const migrationsFolder = resolve(rootDir, 'drizzle');
const yamlDropMigrationTag = '0011_remove-legacy-yaml';

interface MigrationJournal {
  version: string;
  dialect: string;
  entries: {
    idx: number;
    version: string;
    when: number;
    tag: string;
    breakpoints: boolean;
  }[];
}

export type InstructionDatabase = LibSQLDatabase<typeof databaseSchema>;

export interface DatabaseOptions {
  dsn?: string;
}

export interface ReadyDatabase {
  database: InstructionDatabase;
  close: () => void;
}

function createLibSqlClient(options: DatabaseOptions): Client {
  const dsn = options.dsn ?? process.env.DATABASE_URL ?? `file:${defaultDatabasePath}`;

  if (dsn.startsWith('file:')) {
    const filePath = dsn.slice('file:'.length);
    mkdirSync(dirname(filePath), { recursive: true });
  }

  return createClient({ url: dsn });
}

function buildDatabase(client: Client): InstructionDatabase {
  return drizzle(client, { schema: databaseSchema }) as InstructionDatabase;
}

/**
 * Applies the Drizzle migrations in `drizzle/` to bring the schema up to date.
 * Missing migration files yield an error rather than an implicit table.
 */
export async function applyMigrations(database: InstructionDatabase): Promise<void> {
  await applyMigrationsBeforeYamlDrop(database);
  await migrateLegacyInstructions(database);
  await migrate(database, { migrationsFolder });
}

export async function applyMigrationsBeforeYamlDrop(database: InstructionDatabase): Promise<void> {
  const journal = JSON.parse(await readFile(resolve(migrationsFolder, 'meta/_journal.json'), 'utf8')) as MigrationJournal;
  const yamlDropMigrationIndex = journal.entries.findIndex(entry => entry.tag === yamlDropMigrationTag);
  if (yamlDropMigrationIndex < 0) {
    throw new Error(`Migration ${yamlDropMigrationTag} is missing from the Drizzle journal`);
  }

  const migrationFolder = await mkdtemp(join(tmpdir(), 'instructor-migrations-'));
  const migrationEntries = journal.entries.slice(0, yamlDropMigrationIndex);
  try {
    // Apply the migration prefix separately so legacy YAML can be converted before its column is dropped.
    await mkdir(join(migrationFolder, 'meta'));
    await writeFile(
      join(migrationFolder, 'meta/_journal.json'),
      JSON.stringify({ ...journal, entries: migrationEntries }),
    );
    for (const entry of migrationEntries) {
      await copyFile(
        join(migrationsFolder, `${entry.tag}.sql`),
        join(migrationFolder, `${entry.tag}.sql`),
      );
    }

    await migrate(database, { migrationsFolder: migrationFolder });
  } finally {
    await rm(migrationFolder, { recursive: true, force: true });
  }
}

export function createDatabase(options: DatabaseOptions = {}): ReadyDatabase {
  const client = createLibSqlClient(options);

  return {
    database: buildDatabase(client),
    close: () => client.close(),
  };
}

export async function createReadyDatabase(options: DatabaseOptions = {}): Promise<ReadyDatabase> {
  const ready = createDatabase(options);

  await applyMigrations(ready.database);

  return ready;
}
