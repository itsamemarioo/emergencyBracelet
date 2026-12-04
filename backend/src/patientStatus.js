import { evaluateStatus, LOOKBACK_MINUTES } from './triage.js';
import { summariseHourlyRows, checkHours, personalReasonAt } from './simpleCheck.js';

// How far back the personal check looks for the person's "usual" values. TO CONFIRM: my own choice.
// The first nights in this period are used to learn, so it must be longer than LEARNING_NIGHTS.
const PERSONAL_LOOKBACK_DAYS = 14;
const HOUR = 60 * 60 * 1000;

// The personal check only changes when a night hour ends, so it is worked out at most once per
// clock hour per patient. Kept per pool, so a test database with its own pool starts empty.
const personalCache = new WeakMap(); // pool -> Map(patientId -> { hour, reason })

// One row per finished hour. Values outside the Design's valid range are ignored, like in
// pipeline.py. The hour that is still running is left out: it is incomplete.
async function personalReasonFor(pool, patientId) {
  const now = new Date();
  const thisHour = Math.floor(now.getTime() / HOUR);
  if (!personalCache.has(pool)) personalCache.set(pool, new Map());
  const cache = personalCache.get(pool);
  const cached = cache.get(patientId);
  if (cached && cached.hour === thisHour) return cached.reason;

  const { rows } = await pool.query(
    `SELECT date_trunc('hour', measured_at) AS hour,
            count(heart_rate) AS heart_count,
            count(blood_oxygen) FILTER (WHERE blood_oxygen >= 50) AS oxygen_count,
            avg(heart_rate) AS hr_mean,
            min(heart_rate) AS hr_min,
            avg(blood_oxygen) FILTER (WHERE blood_oxygen >= 50) AS oxygen_mean,
            min(blood_oxygen) FILTER (WHERE blood_oxygen >= 50) AS oxygen_min,
            avg(temperature) AS temp_mean
     FROM reading
     WHERE patient_id = $1
       AND measured_at >= now() - make_interval(days => $2)
       AND measured_at < date_trunc('hour', now())
     GROUP BY 1
     ORDER BY 1`,
    [patientId, PERSONAL_LOOKBACK_DAYS],
  );

  const hours = summariseHourlyRows(rows.map((r) => ({ ...r, patient_id: patientId })));
  const reason = personalReasonAt(checkHours(hours), now);
  cache.set(patientId, { hour: thisHour, reason });
  return reason;
}

// Stores a new status for the patient, unless it is the same as the current one.
// Returns { changed: false, current_status } or { changed: true, status_change }.
export async function recordStatusChange(pool, patientId, newStatus, reason) {
  // previous_status is taken from our own data, not from the caller.
  const { rows: [latest] } = await pool.query(
    `SELECT new_status FROM status_change
     WHERE patient_id = $1
     ORDER BY changed_at DESC, status_change_id DESC
     LIMIT 1`,
    [patientId],
  );
  if (latest && latest.new_status === newStatus) {
    return { changed: false, current_status: newStatus };
  }

  const { rows } = await pool.query(
    `INSERT INTO status_change (patient_id, previous_status, new_status, reason)
     VALUES ($1, $2, $3, $4)
     RETURNING status_change_id, patient_id, changed_at, previous_status, new_status, reason`,
    [patientId, latest ? latest.new_status : null, newStatus, reason],
  );
  return { changed: true, status_change: rows[0] };
}

// Called after every new reading: re-runs the triage rules on the patient's recent readings.
export async function updatePatientStatus(pool, patientId) {
  const { rows: [patient] } = await pool.query(
    'SELECT birth_date FROM patient WHERE patient_id = $1',
    [patientId],
  );
  if (!patient) return null;

  const { rows: readings } = await pool.query(
    `SELECT measured_at, heart_rate, blood_oxygen
     FROM reading
     WHERE patient_id = $1 AND measured_at > now() - make_interval(mins => $2)
     ORDER BY measured_at, reading_id`,
    [patientId, LOOKBACK_MINUTES],
  );

  // The safety rules must keep working even if the personal check fails, so its errors are only logged.
  let personalReason = null;
  try {
    personalReason = await personalReasonFor(pool, patientId);
  } catch (err) {
    console.error('Personal check failed:', err);
  }

  const { status, reason } = evaluateStatus(readings, patient.birth_date, personalReason);
  return recordStatusChange(pool, patientId, status, reason);
}
