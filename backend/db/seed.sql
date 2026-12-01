-- Demo data: 3 patients, 4 bracelets, 3 active assignments.
-- Run after schema.sql on an empty database.
-- Bracelet BR-0004 is registered but not assigned to anyone.

INSERT INTO patient (full_name, birth_date, height_cm, weight_kg, location, notes) VALUES
    ('Anna Smith',    '1941-03-02', 162, 58.0, 'Building A, room 12', 'Allergic to penicillin'),
    ('John Brown',    '1938-11-20', 175, 81.5, 'Building A, room 14', NULL),
    ('Maria Garcia',  '1945-07-09', 158, 64.2, 'Building B, room 3',  'Uses a wheelchair');

INSERT INTO bracelet (serial_number) VALUES
    ('BR-0001'), ('BR-0002'), ('BR-0003'), ('BR-0004');

INSERT INTO bracelet_assignment (bracelet_id, patient_id)
SELECT b.bracelet_id, p.patient_id
FROM (VALUES ('BR-0001', 'Anna Smith'),
             ('BR-0002', 'John Brown'),
             ('BR-0003', 'Maria Garcia')) AS pair (serial_number, full_name)
JOIN bracelet b ON b.serial_number = pair.serial_number
JOIN patient  p ON p.full_name     = pair.full_name;
