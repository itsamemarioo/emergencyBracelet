-- Wristband health monitoring: database schema
-- PostgreSQL 13+
--
-- Tables:
--   patient              - person who wears a bracelet (filled in by caretakers)
--   bracelet             - physical device, identified by the serial number it sends
--   bracelet_assignment  - which bracelet is worn by which patient, and when
--   reading              - one measurement sent by a bracelet (every ~5 seconds)
--   status_change        - green/yellow/red change, created by the dashboard team's logic
--
-- All timestamps are timestamptz (stored in UTC, returned with a time zone).


-- Allowed health status values, kept in one place.
-- If the dashboard team adds a value (e.g. 'grey' = no data), change it only here.
CREATE DOMAIN health_status AS varchar(10)
    CHECK (VALUE IN ('green', 'yellow', 'red'));


CREATE TABLE patient (
    patient_id  integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name   varchar(100) NOT NULL,
    birth_date  date         NOT NULL,          -- age is calculated from it
    height_cm   smallint     NOT NULL CHECK (height_cm BETWEEN 30 AND 250),
    weight_kg   numeric(4,1) NOT NULL CHECK (weight_kg BETWEEN 1 AND 400),
    gender      varchar(10)  CHECK (gender IN ('Female', 'Male', 'Other')),  -- NULL = not provided
    location   varchar(255) NOT NULL,          -- e.g. 'Building A, room 12'
    notes       text,                           -- anything useful for treatment
    created_at  timestamptz  NOT NULL DEFAULT now()
);


CREATE TABLE bracelet (
    bracelet_id    integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    serial_number  varchar(64) NOT NULL UNIQUE,  -- sent by the bracelet with every reading
    battery        smallint CHECK (battery BETWEEN 0 AND 100),  -- last known %, NULL if not reported
    last_seen_at   timestamptz,                  -- time of the last reading received
    created_at     timestamptz NOT NULL DEFAULT now()
);


-- History of who wore which bracelet.
-- unassigned_at IS NULL means the assignment is active right now.
CREATE TABLE bracelet_assignment (
    assignment_id  integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    bracelet_id    integer     NOT NULL REFERENCES bracelet (bracelet_id),
    patient_id     integer     NOT NULL REFERENCES patient (patient_id),
    assigned_at    timestamptz NOT NULL DEFAULT now(),
    unassigned_at  timestamptz,
    CHECK (unassigned_at IS NULL OR unassigned_at > assigned_at)
);

-- A bracelet can have only one active assignment at a time ...
CREATE UNIQUE INDEX bracelet_assignment_one_active_per_bracelet
    ON bracelet_assignment (bracelet_id) WHERE unassigned_at IS NULL;

-- ... and a patient can wear only one bracelet at a time.
CREATE UNIQUE INDEX bracelet_assignment_one_active_per_patient
    ON bracelet_assignment (patient_id) WHERE unassigned_at IS NULL;


-- One measurement. patient_id is copied from the active assignment when the
-- reading arrives, so history stays with the right person even after the
-- bracelet is given to someone else. NULL = bracelet was not assigned.
CREATE TABLE reading (
    reading_id    bigint  GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    bracelet_id   integer NOT NULL REFERENCES bracelet (bracelet_id),
    patient_id    integer REFERENCES patient (patient_id),
    measured_at   timestamptz NOT NULL,                -- bracelet time, or server time if not sent
    received_at   timestamptz NOT NULL DEFAULT now(),  -- server time
    heart_rate    smallint     CHECK (heart_rate BETWEEN 20 AND 250),    -- beats per minute
    blood_oxygen  smallint     CHECK (blood_oxygen BETWEEN 0 AND 100),   -- SpO2, %
    temperature   numeric(3,1) CHECK (temperature BETWEEN 20 AND 45),    -- degrees Celsius
    CHECK (heart_rate IS NOT NULL OR blood_oxygen IS NOT NULL OR temperature IS NOT NULL)
);

CREATE INDEX reading_patient_time  ON reading (patient_id, measured_at);
CREATE INDEX reading_bracelet_time ON reading (bracelet_id, measured_at);


-- A change of a patient's health status. Rows are created through the API by
-- the dashboard team's logic; the backend fills previous_status itself.
CREATE TABLE status_change (
    status_change_id  integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    patient_id        integer       NOT NULL REFERENCES patient (patient_id),
    changed_at        timestamptz   NOT NULL DEFAULT now(),
    previous_status   health_status,                 -- NULL for the patient's first status
    new_status        health_status NOT NULL,
    reason            varchar(255),                  -- e.g. 'Blood oxygen below 94% for 5 minutes'
    CHECK (previous_status IS DISTINCT FROM new_status)
);

CREATE INDEX status_change_patient_time ON status_change (patient_id, changed_at);


-- Current status of every patient = their latest status change.
CREATE VIEW patient_current_status AS
SELECT DISTINCT ON (patient_id)
       patient_id,
       new_status AS status,
       changed_at,
       reason
FROM status_change
ORDER BY patient_id, changed_at DESC, status_change_id DESC;
