import { evaluateStatus, LOOKBACK_MINUTES } from './triage.js';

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

  const { status, reason } = evaluateStatus(readings, patient.birth_date);
  return recordStatusChange(pool, patientId, status, reason);
}
