# CareFirst frontend design notes

## Phase 2 patient registration

The registration screen is `components/RegisterPatientView.tsx`. It collects a
patient's name, age, height, weight, gender, camp zone, bracelet ID, and shelter
number. The form validates required values, uses a custom gender popover and
zone buttons, and returns typed registration data to `app/page.tsx`.

The main page keeps the roster in React state while staff move between the
dashboard and registration screen. `services/patientServices.ts` creates the
new patient, applies the prototype baseline readings (heart rate 78, SpO₂ 98,
temperature 36.8°C), calculates the urgency score, and returns the complete
roster sorted from highest urgency score to lowest. The dashboard header KPIs
and triage table use that same roster, so registration appears immediately.
New patient data is currently in memory only and is lost on reload.

## Phase 3 backend integration

Replace the frontend-only portions of `registerPatient()` and `getPatients()`
with typed API calls:

1. Send validated registration data to `POST /api/patients`.
2. Let the backend assign the durable patient identifier and persist the
   patient, bracelet assignment, and camp/shelter details.
3. Replace the sample baseline vital readings and `isConnected: true` with
   real bracelet enrollment/readings returned by the sensor service.
4. Have the backend return the approved triage score and priority, or clearly
   define which trusted service calculates them.
5. Replace the in-memory roster in `app/page.tsx` with fetched/refreshed API
   data and show request failures to staff.

The phase-two baseline readings are demonstration data, not a medical
assessment. The scoring thresholds remain illustrative and require clinical
approval before any real-world use.
