import { Router } from 'express';
import {
  HttpError, badRequest, requireObject, requiredInt, requiredOneOf, optionalString,
  queryInt, queryTimestamp,
} from '../validation.js';

// Keep in sync with the health_status domain in db/schema.sql.
const STATUSES = ['green', 'yellow', 'red'];

const MAX_ID = 2147483647;
const HOUR = 60 * 60 * 1000;
const FOREIGN_KEY_VIOLATION = '23503'; // Postgres error code

export function statusChangesRouter(pool) {
  const router = Router();

  // POST /api/status-changes - the dashboard team's logic reports a new status
  router.post('/', async (req, res) => {
    const body = requireObject(req.body);
    const patientId = requiredInt(body.patient_id, 'patient_id', 1, MAX_ID);
    const newStatus = requiredOneOf(body.new_status, 'new_status', STATUSES);
    const reason = optionalString(body.reason, 'reason', 255);

    // previous_status is taken from our own data, not from the request.
    const { rows: [latest] } = await pool.query(
      `SELECT new_status FROM status_change
       WHERE patient_id = $1
       ORDER BY changed_at DESC, status_change_id DESC
       LIMIT 1`,
      [patientId],
    );

    // Same status as now: nothing changed, nothing to store.
    if (latest && latest.new_status === newStatus) {
      return res.status(200).json({ changed: false, current_status: newStatus });
    }

    try {
      const { rows } = await pool.query(
        `INSERT INTO status_change (patient_id, previous_status, new_status, reason)
         VALUES ($1, $2, $3, $4)
         RETURNING status_change_id, patient_id, changed_at, previous_status, new_status, reason`,
        [patientId, latest ? latest.new_status : null, newStatus, reason],
      );
      res.status(201).json({ changed: true, status_change: rows[0] });
    } catch (err) {
      // The database refuses a patient_id that does not exist in the patient table.
      if (err.code === FOREIGN_KEY_VIOLATION) {
        throw new HttpError(404, `Patient ${patientId} not found`);
      }
      throw err;
    }
  });

  // GET /api/status-changes?patient_id=&from=&to=&limit=
  router.get('/', async (req, res) => {
    const patientId = queryInt(req.query.patient_id, 'patient_id', 1, MAX_ID);
    const to = queryTimestamp(req.query.to, 'to') ?? new Date();
    const from = queryTimestamp(req.query.from, 'from') ?? new Date(to.getTime() - 24 * HOUR);
    const limit = queryInt(req.query.limit, 'limit', 1, 1000) ?? 100;
    if (from > to) throw badRequest('from must be earlier than to');

    const { rows } = await pool.query(
      `SELECT status_change_id, patient_id, changed_at, previous_status, new_status, reason
       FROM status_change
       WHERE ($1::integer IS NULL OR patient_id = $1)
         AND changed_at BETWEEN $2 AND $3
       ORDER BY changed_at DESC, status_change_id DESC
       LIMIT $4`,
      [patientId, from, to, limit + 1],
    );

    const truncated = rows.length > limit;
    if (truncated) rows.pop(); // newest first, so the extra row is the oldest one, at the end
    res.json({ status_changes: rows, truncated });
  });

  return router;
}
