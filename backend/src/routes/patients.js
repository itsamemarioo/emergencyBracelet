import { Router } from 'express';
import {
  HttpError, badRequest, requireObject, requiredString, requiredInt, optionalNumber, optionalString,
} from '../validation.js';

const GENDERS = ['Female', 'Male', 'Other'];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const UNIQUE_VIOLATION = '23505'; // Postgres error code

export function patientsRouter(pool) {
  const router = Router();

  // GET /api/patients - all patients with their bracelet, current status and latest reading
  router.get('/', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT p.patient_id, p.full_name, p.birth_date, p.height_cm, p.weight_kg, p.gender,
              p.location, p.notes, p.created_at,
              b.bracelet_id, b.serial_number, b.battery, b.last_seen_at,
              s.status     AS current_status,
              s.changed_at AS status_changed_at,
              s.reason     AS status_reason,
              r.measured_at, r.heart_rate, r.blood_oxygen, r.temperature
       FROM patient p
       LEFT JOIN bracelet_assignment a ON a.patient_id = p.patient_id AND a.unassigned_at IS NULL
       LEFT JOIN bracelet b            ON b.bracelet_id = a.bracelet_id
       LEFT JOIN patient_current_status s ON s.patient_id = p.patient_id
       LEFT JOIN LATERAL (
         SELECT measured_at, heart_rate, blood_oxygen, temperature
         FROM reading
         WHERE reading.patient_id = p.patient_id
         ORDER BY measured_at DESC, reading_id DESC
         LIMIT 1
       ) r ON true
       ORDER BY p.patient_id`,
    );

    // SQL returns flat rows; API.md promises nested "bracelet" and "latest_reading" objects (or null).
    const patients = rows.map(({
      bracelet_id, serial_number, battery, last_seen_at,
      measured_at, heart_rate, blood_oxygen, temperature, ...patient
    }) => ({
      ...patient,
      bracelet: bracelet_id === null ? null : { bracelet_id, serial_number, battery, last_seen_at },
      latest_reading: measured_at === null ? null : { measured_at, heart_rate, blood_oxygen, temperature },
    }));
    res.json({ patients });
  });

  // POST /api/patients - register a patient and (optionally) give them a bracelet
  router.post('/', async (req, res) => {
    const body = requireObject(req.body);
    const fullName = requiredString(body.full_name, 'full_name', 100).trim();
    const birthDate = requiredString(body.birth_date, 'birth_date', 10);
    if (!DATE_PATTERN.test(birthDate) || Number.isNaN(Date.parse(birthDate))) {
      throw badRequest('birth_date must be a date like 1990-05-12');
    }
    const heightCm = requiredInt(body.height_cm, 'height_cm', 30, 250);
    const weightKg = optionalNumber(body.weight_kg, 'weight_kg', 1, 400);
    if (weightKg === null) throw badRequest('weight_kg is required');
    const gender = optionalString(body.gender, 'gender', 10);
    if (gender !== null && !GENDERS.includes(gender)) {
      throw badRequest(`gender must be one of: ${GENDERS.join(', ')}`);
    }
    const location = requiredString(body.location, 'location', 255);
    const notes = optionalString(body.notes, 'notes', 2000);
    const serialNumber = optionalString(body.serial_number, 'serial_number', 64)?.trim() || null;

    // Patient, bracelet and assignment are saved together or not at all.
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: [patient] } = await client.query(
        `INSERT INTO patient (full_name, birth_date, height_cm, weight_kg, gender, location, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING patient_id`,
        [fullName, birthDate, heightCm, weightKg, gender, location, notes],
      );
      if (serialNumber) {
        const { rows: [bracelet] } = await client.query(
          `INSERT INTO bracelet (serial_number) VALUES ($1)
           ON CONFLICT (serial_number) DO UPDATE SET serial_number = EXCLUDED.serial_number
           RETURNING bracelet_id`,
          [serialNumber],
        );
        await client.query(
          'INSERT INTO bracelet_assignment (bracelet_id, patient_id) VALUES ($1, $2)',
          [bracelet.bracelet_id, patient.patient_id],
        );
      }
      await client.query('COMMIT');
      res.status(201).json({ patient_id: patient.patient_id });
    } catch (err) {
      await client.query('ROLLBACK');
      // The unique index allows only one active assignment per bracelet.
      if (err.code === UNIQUE_VIOLATION) {
        throw new HttpError(409, `Bracelet ${serialNumber} is already assigned to a patient`);
      }
      throw err;
    } finally {
      client.release();
    }
  });

  return router;
}
