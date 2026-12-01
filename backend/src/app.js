import express from 'express';
import cors from 'cors';
import { HttpError } from './validation.js';
import { readingsRouter } from './routes/readings.js';
import { statusChangesRouter } from './routes/statusChanges.js';
import { patientsRouter } from './routes/patients.js';

// Builds the Express application. The database pool is passed in instead of being created
// here, so tests can give the app their own test database.
export function createApp(pool, { logRequests = true } = {}) {
  const app = express();

  if (logRequests) app.use(requestLogger);
  app.use(cors()); // lets the dashboard call the API from a browser page on another address
  app.use(express.json()); // parses bodies sent with Content-Type: application/json

  // GET /api/health - quick check that the server and the database are reachable
  app.get('/api/health', async (req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', server_time: new Date() });
  });

  app.use('/api/readings', readingsRouter(pool));
  app.use('/api/status-changes', statusChangesRouter(pool));
  app.use('/api/patients', patientsRouter(pool));

  // No route matched.
  app.use((req, res) => {
    res.status(404).json({ error: `Not found: ${req.method} ${req.path}` });
  });

  app.use(errorHandler);
  return app;
}

function requestLogger(req, res, next) {
  const started = Date.now();
  res.on('finish', () => {
    console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - started} ms)`);
  });
  next();
}

// Express recognises an error handler by its 4 parameters, so `next` must stay even though it is unused.
// Every error leaves as JSON { "error": "..." }, never as Express's default HTML page.
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  // Errors from express.json(): broken JSON, body too large, etc. `expose` means the message is safe to show.
  if (err.expose && err.status >= 400 && err.status < 500) {
    const message = err.type === 'entity.parse.failed' ? `Request body is not valid JSON: ${err.message}` : err.message;
    return res.status(err.status).json({ error: message });
  }
  // Safety net: a value our validation let through but a CHECK rule in the database refused.
  if (err.code === '23514') {
    return res.status(400).json({ error: `Value refused by database rule ${err.constraint}` });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
}
