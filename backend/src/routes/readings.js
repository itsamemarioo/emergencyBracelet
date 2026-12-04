import { Router } from 'express';
import {
  badRequest, requireObject, requiredString, optionalInt, optionalNumber,
  optionalTimestamp, queryInt, queryTimestamp,
} from '../validation.js';
import { updatePatientStatus } from '../patientStatus.js';

const MAX_ID = 2147483647; // largest Postgres integer
const MINUTE = 60 * 1000;

// A bracelet whose clock was never synced usually reports a date in 1970.
// Such readings would be stored but never shown, so we reject them loudly instead.
const MAX_READING_AGE = 24 * 60 * MINUTE;
const MAX_READING_AHEAD = 5 * MINUTE;

export function readingsRouter(pool) {
  const router = Router();

  // POST /api/readings - the bracelet sends one measurement
  router.post('/', async (req, res) => {
    const body = requireObject(req.body);
    // Field names are the ones the bracelet firmware sends (API.md, section 1).
    const serialNumber = requiredString(body.device_id, 'device_id', 64);
    const measuredAt = optionalTimestamp(body.measured_at, 'measured_at');
    const heartRate = optionalInt(body.heart_rate_bpm, 'heart_rate_bpm', 20, 250);
    const bloodOxygen = optionalInt(body.spo2_percent, 'spo2_percent', 0, 100);
    const temperature = optionalNumber(body.temperature_c, 'temperature_c', 20, 45);
    const battery = optionalInt(body.battery, 'battery', 0, 100);

    if (heartRate === null && bloodOxygen === null && temperature === null) {
      throw badRequest('At least one of heart_rate_bpm, spo2_percent, temperature_c is required');
    }
    if (measuredAt) checkBraceletClock(measuredAt);

    const braceletId = await touchBracelet(pool, serialNumber, battery);

    // patient_id = whoever wears this bracelet right now (NULL if nobody).
    // measured_at = bracelet time, or server time if the bracelet did not send it.
    const { rows } = await pool.query(
      `INSERT INTO reading (bracelet_id, patient_id, measured_at, heart_rate, blood_oxygen, temperature)
       VALUES (
         $1,
         (SELECT patient_id FROM bracelet_assignment WHERE bracelet_id = $1 AND unassigned_at IS NULL),
         COALESCE($2, now()),
         $3, $4, $5
       )
       RETURNING reading_id, patient_id`,
      [braceletId, measuredAt, heartRate, bloodOxygen, temperature],
    );
    // Every new reading can change the patient's status (rules in src/triage.js).
    if (rows[0].patient_id !== null) await updatePatientStatus(pool, rows[0].patient_id);
    res.status(201).json(rows[0]);
  });

  // GET /api/readings?patient_id=&from=&to=&limit=
  router.get('/', async (req, res) => {
    const patientId = queryInt(req.query.patient_id, 'patient_id', 1, MAX_ID);
    const to = queryTimestamp(req.query.to, 'to') ?? new Date();
    const from = queryTimestamp(req.query.from, 'from') ?? new Date(to.getTime() - 10 * MINUTE);
    const limit = queryInt(req.query.limit, 'limit', 1, 20000) ?? 1000;
    if (from > to) throw badRequest('from must be earlier than to');

    // The inner query takes the NEWEST limit+1 rows; the outer one puts them oldest-first.
    // The extra row only tells us whether something was cut off.
    const { rows } = await pool.query(
      `SELECT * FROM (
         SELECT reading_id, patient_id, bracelet_id, measured_at, heart_rate, blood_oxygen, temperature
         FROM reading
         WHERE patient_id IS NOT NULL
           AND ($1::integer IS NULL OR patient_id = $1)
           AND measured_at BETWEEN $2 AND $3
         ORDER BY measured_at DESC, reading_id DESC
         LIMIT $4
       ) AS newest
       ORDER BY measured_at, reading_id`,
      [patientId, from, to, limit + 1],
    );

    const truncated = rows.length > limit;
    if (truncated) rows.shift(); // drop the oldest row, it was only the "is there more?" marker
    res.json({ readings: rows, truncated });
  });

  return router;
}

function checkBraceletClock(measuredAt) {
  const diff = measuredAt.getTime() - Date.now();
  if (diff < -MAX_READING_AGE || diff > MAX_READING_AHEAD) {
    throw badRequest(
      `measured_at ${measuredAt.toISOString()} is too far from server time ${new Date().toISOString()}. ` +
      'Sync the bracelet clock or leave measured_at out.',
    );
  }
}

// Finds the bracelet by serial number, updates last_seen_at and battery, and returns its id.
// An unknown serial number is registered as a new bracelet.
async function touchBracelet(pool, serialNumber, battery) {
  // Usual case: the bracelet is already known. COALESCE keeps the old battery value if none was sent.
  const updated = await pool.query(
    `UPDATE bracelet
     SET last_seen_at = now(), battery = COALESCE($2, battery)
     WHERE serial_number = $1
     RETURNING bracelet_id`,
    [serialNumber, battery],
  );
  if (updated.rows.length > 0) return updated.rows[0].bracelet_id;

  // First request from this bracelet. We do not start with INSERT ... ON CONFLICT, because
  // that uses up a new bracelet_id on every call, even when the bracelet already exists.
  // ON CONFLICT here only covers two first requests from the same bracelet arriving together.
  const inserted = await pool.query(
    `INSERT INTO bracelet (serial_number, battery, last_seen_at)
     VALUES ($1, $2, now())
     ON CONFLICT (serial_number)
       DO UPDATE SET last_seen_at = now(), battery = COALESCE(EXCLUDED.battery, bracelet.battery)
     RETURNING bracelet_id`,
    [serialNumber, battery],
  );
  return inserted.rows[0].bracelet_id;
}
