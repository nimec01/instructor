/* eslint-disable no-console -- Standalone CLI script; stdout is its output channel. */

import { seedInstructions } from '../../app/lib/instruction-store/seed';
import { createReadyDatabase } from './client';
import { createDrizzleRepository } from './drizzle-repository';

async function run(): Promise<void> {
  const ready = await createReadyDatabase();
  const repository = createDrizzleRepository(ready.database);

  try {
    const created = await seedInstructions(repository);

    if (created.length === 0) {
      console.log('Seed: no new instructions inserted; documents already present.');
    } else {
      console.log(`Seed: inserted ${created.length} instruction(s): ${created.map(row => row.id).join(', ')}`);
    }
  } finally {
    ready.close();
  }
}

run().catch((error: unknown) => {
  console.error('Seed failed:', error);
  process.exitCode = 1;
});
