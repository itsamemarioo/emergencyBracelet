import pg from 'pg';

// By default the pg driver returns some Postgres types in an inconvenient form.
// We fix that once here, so every query returns what API.md promises.

// numeric (temperature, weight_kg) comes back as a string like "33.4"; we want a number.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (value) => parseFloat(value));

// bigint (reading_id) comes back as a string, because JavaScript numbers cannot hold every
// bigint. Our ids stay far below 2^53, so converting to a number is safe.
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => parseInt(value, 10));

// date (birth_date) would become a JavaScript Date at local midnight. When that Date is
// turned into JSON it is converted to UTC and can move to the previous day
// ("1941-03-02" -> "1941-03-01T21:00:00.000Z"). Keeping it as the plain string avoids that.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

export function createPool(connectionString) {
  if (!connectionString) {
    throw new Error('Database URL is not set. Copy .env.example to .env and fill it in.');
  }
  return new pg.Pool({ connectionString });
}
