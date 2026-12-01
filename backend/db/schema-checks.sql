-- Behaviour checks for db/schema.sql (12 checks). Each prints PASS or stops with an error.
--
-- Run on a FRESH database with schema and demo data, because the checks add and change rows:
--   npm run db:reset
--   psql -d wristband -f db/schema-checks.sql
--   npm run db:reset        (to get clean demo data back)
--
\set ON_ERROR_STOP 1
SET client_min_messages = notice;

-- 1. Ingestion: serial -> active assignment -> patient
DO $$
DECLARE pid integer; anna integer;
BEGIN
  SELECT patient_id INTO anna FROM patient WHERE full_name = 'Anna Smith';
  INSERT INTO reading (bracelet_id, patient_id, measured_at, heart_rate, blood_oxygen, temperature)
  SELECT b.bracelet_id, a.patient_id, now(), 72, 97, 33.4
  FROM bracelet b
  LEFT JOIN bracelet_assignment a ON a.bracelet_id = b.bracelet_id AND a.unassigned_at IS NULL
  WHERE b.serial_number = 'BR-0001'
  RETURNING patient_id INTO pid;
  ASSERT pid = anna, 'reading from BR-0001 should belong to Anna';
  RAISE NOTICE 'PASS 1: serial -> active assignment -> patient';
END $$;

-- 2. Unassigned bracelet -> patient_id NULL
DO $$
DECLARE pid integer; n integer;
BEGIN
  INSERT INTO reading (bracelet_id, patient_id, measured_at, heart_rate)
  SELECT b.bracelet_id, a.patient_id, now(), 80
  FROM bracelet b
  LEFT JOIN bracelet_assignment a ON a.bracelet_id = b.bracelet_id AND a.unassigned_at IS NULL
  WHERE b.serial_number = 'BR-0004'
  RETURNING patient_id INTO pid;
  GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 1 AND pid IS NULL, 'reading from unassigned bracelet should have NULL patient';
  RAISE NOTICE 'PASS 2: unassigned bracelet -> patient_id NULL';
END $$;

-- 3. Battery is nullable and can be updated
DO $$
DECLARE bat smallint;
BEGIN
  ASSERT (SELECT battery FROM bracelet WHERE serial_number = 'BR-0001') IS NULL, 'battery should start NULL';
  UPDATE bracelet SET battery = 78, last_seen_at = now() WHERE serial_number = 'BR-0001';
  SELECT battery INTO bat FROM bracelet WHERE serial_number = 'BR-0001';
  ASSERT bat = 78, 'battery should be updated';
  RAISE NOTICE 'PASS 3: battery nullable and updatable';
END $$;

-- 4. Second active assignment for the same bracelet must fail
--    (target patient has no bracelet, so only the per-bracelet index can fire)
DO $$
DECLARE newp integer; idx text;
BEGIN
  INSERT INTO patient (full_name, birth_date, height_cm, weight_kg, location)
  VALUES ('Temp Patient', '1950-01-01', 170, 70, 'Nowhere') RETURNING patient_id INTO newp;
  BEGIN
    INSERT INTO bracelet_assignment (bracelet_id, patient_id)
    SELECT (SELECT bracelet_id FROM bracelet WHERE serial_number = 'BR-0001'), newp;
    RAISE EXCEPTION 'FAIL 4: second active assignment per bracelet was accepted';
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS idx = CONSTRAINT_NAME;
    ASSERT idx = 'bracelet_assignment_one_active_per_bracelet', 'wrong index fired: ' || idx;
    RAISE NOTICE 'PASS 4: one active assignment per bracelet (%)', idx;
  END;
  DELETE FROM patient WHERE patient_id = newp;
END $$;

-- 5. Second active bracelet for the same patient must fail
--    (BR-0004 is unassigned, so only the per-patient index can fire)
DO $$
DECLARE idx text;
BEGIN
  BEGIN
    INSERT INTO bracelet_assignment (bracelet_id, patient_id)
    SELECT (SELECT bracelet_id FROM bracelet WHERE serial_number = 'BR-0004'),
           (SELECT patient_id FROM patient WHERE full_name = 'Anna Smith');
    RAISE EXCEPTION 'FAIL 5: second active bracelet per patient was accepted';
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS idx = CONSTRAINT_NAME;
    ASSERT idx = 'bracelet_assignment_one_active_per_patient', 'wrong index fired: ' || idx;
    RAISE NOTICE 'PASS 5: one active bracelet per patient (%)', idx;
  END;
END $$;

-- 6. Reassignment: BR-0001 goes from Anna to John; old readings stay with Anna
DO $$
DECLARE anna integer; john integer; br1 integer; pid integer;
BEGIN
  SELECT patient_id INTO anna FROM patient WHERE full_name = 'Anna Smith';
  SELECT patient_id INTO john FROM patient WHERE full_name = 'John Brown';
  SELECT bracelet_id INTO br1 FROM bracelet WHERE serial_number = 'BR-0001';

  UPDATE bracelet_assignment SET unassigned_at = now()
  WHERE unassigned_at IS NULL AND patient_id IN (anna, john);
  INSERT INTO bracelet_assignment (bracelet_id, patient_id) VALUES (br1, john);

  INSERT INTO reading (bracelet_id, patient_id, measured_at, heart_rate)
  SELECT b.bracelet_id, a.patient_id, now(), 65
  FROM bracelet b
  LEFT JOIN bracelet_assignment a ON a.bracelet_id = b.bracelet_id AND a.unassigned_at IS NULL
  WHERE b.serial_number = 'BR-0001'
  RETURNING patient_id INTO pid;

  ASSERT pid = john, 'new reading from BR-0001 should belong to John';
  ASSERT (SELECT count(*) FROM reading WHERE patient_id = anna) = 1, 'Anna should keep her old reading';
  ASSERT (SELECT count(*) FROM reading WHERE patient_id = john) = 1, 'John should have only the new reading';
  RAISE NOTICE 'PASS 6: reassignment keeps history with the right patient';
END $$;

-- 7. Invalid status value must fail
DO $$
BEGIN
  BEGIN
    INSERT INTO status_change (patient_id, new_status) VALUES (1, 'blue');
    RAISE EXCEPTION 'FAIL 7: invalid status accepted';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS 7: invalid status rejected';
  END;
END $$;

-- 8. previous_status = new_status must fail
DO $$
BEGIN
  BEGIN
    INSERT INTO status_change (patient_id, previous_status, new_status) VALUES (1, 'green', 'green');
    RAISE EXCEPTION 'FAIL 8: no-op status change accepted';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS 8: no-op status change rejected';
  END;
END $$;

-- 9. Reading without any measurement must fail
DO $$
BEGIN
  BEGIN
    INSERT INTO reading (bracelet_id, measured_at) VALUES (1, now());
    RAISE EXCEPTION 'FAIL 9: empty reading accepted';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS 9: empty reading rejected';
  END;
END $$;

-- 10. Out-of-range heart rate must fail
DO $$
BEGIN
  BEGIN
    INSERT INTO reading (bracelet_id, measured_at, heart_rate) VALUES (1, now(), 300);
    RAISE EXCEPTION 'FAIL 10: heart_rate 300 accepted';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS 10: out-of-range heart_rate rejected';
  END;
END $$;

-- 11. Status flow as the backend will do it: previous_status taken from the latest change
DO $$
DECLARE anna integer; prev varchar;
BEGIN
  SELECT patient_id INTO anna FROM patient WHERE full_name = 'Anna Smith';

  SELECT new_status INTO prev FROM status_change
  WHERE patient_id = anna ORDER BY changed_at DESC, status_change_id DESC LIMIT 1;
  ASSERT prev IS NULL, 'no status yet';
  INSERT INTO status_change (patient_id, previous_status, new_status, reason)
  VALUES (anna, prev, 'green', 'First status');

  SELECT new_status INTO prev FROM status_change
  WHERE patient_id = anna ORDER BY changed_at DESC, status_change_id DESC LIMIT 1;
  ASSERT prev = 'green', 'previous should be green';
  INSERT INTO status_change (patient_id, previous_status, new_status, reason)
  VALUES (anna, prev, 'yellow', 'Blood oxygen below 94% for 5 minutes');

  ASSERT (SELECT status FROM patient_current_status WHERE patient_id = anna) = 'yellow',
         'view should show the latest status (same changed_at, tie broken by id)';
  ASSERT (SELECT count(*) FROM patient_current_status) = 1, 'only Anna has a status';
  RAISE NOTICE 'PASS 11: status flow and patient_current_status view';
END $$;

-- 12. Reading query for one patient and period (as GET /api/readings)
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM reading
  WHERE patient_id = (SELECT patient_id FROM patient WHERE full_name = 'Anna Smith')
    AND measured_at BETWEEN now() - interval '1 hour' AND now() + interval '1 minute';
  ASSERT n = 1, 'Anna should have exactly 1 reading in the period';
  RAISE NOTICE 'PASS 12: readings by patient and period';
END $$;

SELECT 'ALL TESTS PASSED' AS result;
