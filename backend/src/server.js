import os from 'node:os';
import { config } from './config.js';
import { createPool } from './db.js';
import { createApp } from './app.js';

const pool = createPool(config.databaseUrl);

// Fail early with a clear message instead of on the first request.
try {
  await pool.query('SELECT 1');
} catch (err) {
  console.error(`Cannot connect to the database (DATABASE_URL in .env): ${err.message}`);
  process.exit(1);
}

const app = createApp(pool);

app.listen(config.port, config.host, (err) => {
  if (err) {
    console.error(`Cannot start the server on ${config.host}:${config.port}: ${err.message}`);
    process.exit(1);
  }
  console.log(`Backend is running on port ${config.port}`);
  console.log(`  On this computer:  http://localhost:${config.port}/api/health`);

  // Addresses the bracelet and the dashboard can use from other devices on the same network.
  if (config.host === '0.0.0.0') {
    for (const addresses of Object.values(os.networkInterfaces())) {
      for (const address of addresses ?? []) {
        if (address.family === 'IPv4' && !address.internal) {
          console.log(`  On the network:    http://${address.address}:${config.port}/api/health`);
        }
      }
    }
  }
});
