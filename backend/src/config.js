// Reads settings from environment variables (and from the .env file, if it exists).

try {
  process.loadEnvFile(); // built into Node.js 20.12+, no extra package needed
} catch (err) {
  if (err.code !== 'ENOENT') throw err; // no .env file is fine, a broken one is not
}

export const config = {
  port: Number(process.env.PORT) || 4000,
  host: process.env.HOST || '0.0.0.0',
  databaseUrl: process.env.DATABASE_URL,
  testDatabaseUrl: process.env.TEST_DATABASE_URL,
};
