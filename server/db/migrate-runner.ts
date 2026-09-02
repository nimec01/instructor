/* eslint-disable no-console -- Standalone CLI script; stdout is its output channel. */

import { applyMigrations, createDatabase } from './client';

async function run(): Promise<void> {
  const ready = createDatabase();

  try {
    await applyMigrations(ready.database);
    console.log('Database migrated.');
  } finally {
    ready.close();
  }
}

run().catch((error: unknown) => {
  console.error('Migration failed:', error);
  process.exitCode = 1;
});
