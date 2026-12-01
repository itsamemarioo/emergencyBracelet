// Usage:
//   npm run db:reset              recreate tables and load demo data
//   npm run db:reset -- --no-seed recreate tables, leave them empty
//
// WARNING: deletes all data in the project tables of DATABASE_URL.

import { config } from '../src/config.js';
import { createPool } from '../src/db.js';
import { resetDatabase } from '../src/resetDatabase.js';

const seed = !process.argv.includes('--no-seed');
const pool = createPool(config.databaseUrl);

try {
  const { rows } = await pool.query('SELECT current_database() AS name');
  console.log(`Resetting database "${rows[0].name}" (all project data will be deleted)...`);
  await resetDatabase(pool, { seed });
  console.log(seed ? 'Done: tables created, demo data loaded.' : 'Done: tables created, no data.');
} finally {
  await pool.end();
}
