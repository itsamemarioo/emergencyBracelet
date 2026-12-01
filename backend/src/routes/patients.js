import { Router } from 'express';

export function patientsRouter(pool) {
  const router = Router();

  // GET /api/patients - all patients with their current bracelet and current status
  router.get('/', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT p.patient_id, p.full_name, p.birth_date, p.height_cm, p.weight_kg, p.location, p.notes,
              b.bracelet_id, b.serial_number, b.battery, b.last_seen_at,
              s.status     AS current_status,
              s.changed_at AS status_changed_at
       FROM patient p
       LEFT JOIN bracelet_assignment a ON a.patient_id = p.patient_id AND a.unassigned_at IS NULL
       LEFT JOIN bracelet b            ON b.bracelet_id = a.bracelet_id
       LEFT JOIN patient_current_status s ON s.patient_id = p.patient_id
       ORDER BY p.patient_id`,
    );

    // SQL returns flat rows; API.md promises a nested "bracelet" object (or null).
    const patients = rows.map(({ bracelet_id, serial_number, battery, last_seen_at, ...patient }) => ({
      ...patient,
      bracelet: bracelet_id === null ? null : { bracelet_id, serial_number, battery, last_seen_at },
    }));
    res.json({ patients });
  });

  return router;
}
