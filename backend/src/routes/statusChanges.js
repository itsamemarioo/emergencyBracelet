import { Router } from 'express';
import {
  HttpError, badRequest, requireObject, requiredInt, requiredOneOf, optionalString,
  queryInt, queryTimestamp,
} from '../validation.js';
import { recordStatusChange } from '../patientStatus.js';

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

    // Normally the backend sets the status itself after every reading (src/triage.js).
    // This endpoint stays for a manual override, e.g. a nurse who checked the patient.
    try {
      const result = await recordStatusChange(pool, patientId, newStatus, reason);
      res.status(result.changed ? 201 : 200).json(result);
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
