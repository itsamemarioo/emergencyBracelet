import { readFile } from 'node:fs/promises';

// Objects created by db/schema.sql, dropped in reverse order.
// If you add a table, view or type to schema.sql, add it here too.
const DROP_SQL = `
  DROP VIEW   IF EXISTS patient_current_status;
  DROP TABLE  IF EXISTS status_change;
  DROP TABLE  IF EXISTS reading;
  DROP TABLE  IF EXISTS bracelet_assignment;
  DROP TABLE  IF EXISTS bracelet;
  DROP TABLE  IF EXISTS patient;
  DROP DOMAIN IF EXISTS health_status;
`;

const readSql = (name) => readFile(new URL(`../db/${name}`, import.meta.url), 'utf8');

// Deletes all project tables (with their data!) and creates them again from db/schema.sql.
// With { seed: true } it also loads the demo data from db/seed.sql.
export async function resetDatabase(pool, { seed = true } = {}) {
  await pool.query(DROP_SQL);
  await pool.query(await readSql('schema.sql'));
  if (seed) {
    await pool.query(await readSql('seed.sql'));
  }
}
