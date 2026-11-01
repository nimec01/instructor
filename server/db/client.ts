import type { Client } from '@libsql/client';
import type { LibSQLDatabase } from 'drizzle-orm/libsql';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { instructionsTable, mediaAssetsTable } from './schema';

// The working directory is the project root in development and `/app` in the
// container. Deriving the root from `import.meta.url` does not survive Nitro's
// bundling: the generated entry URL (`file:///_entry.js`) resolves to `/`,
// which would put the data directory at `/.data`.
const rootDir = process.cwd();
const defaultDatabasePath = resolve(rootDir, '.data', 'local.db');
const migrationsFolder = resolve(rootDir, 'drizzle');

export type InstructionDatabase = LibSQLDatabase<{
  instructions: typeof instructionsTable;
  mediaAssets: typeof mediaAssetsTable;
}>;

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
  return drizzle(client, {
    schema: {
      instructions: instructionsTable,
      mediaAssets: mediaAssetsTable,
    },
  }) as InstructionDatabase;
}

/**
 * Applies the Drizzle migrations in `drizzle/` to bring the schema up to date.
 * Missing migration files yield an error rather than an implicit table.
 */
export async function applyMigrations(database: InstructionDatabase): Promise<void> {
  await migrate(database, { migrationsFolder });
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
