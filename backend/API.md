# Wristband backend API (draft v0.1)

This is the contract between the **hardware team** (bracelet), the **backend team** and the **dashboard team**.
It is a draft: if something does not work for your team, tell us and we will change it.

## Conventions

- Base URL: `http://<server-ip>:4000/api` (port can change).
- Bodies are JSON, UTF-8. Requests with a body must have the header `Content-Type: application/json`, otherwise the server returns 400.
- Timestamps are ISO 8601 in UTC, for example `"2026-11-29T10:55:00Z"`. Dates without time are `"YYYY-MM-DD"`.
  A timestamp must include a time zone (`Z` or an offset like `+03:00`); without one the server returns 400.
- Errors return an HTTP error code and a body like `{ "error": "heart_rate must be between 20 and 250" }`.
- Plain HTTP, no HTTPS, for the local demo network.
- No authentication in v0.1 (see [Open questions](#open-questions)).
- CORS is enabled, so the dashboard can call the API directly from a browser.

## Endpoints

| Method | Path | Called by | Purpose |
|---|---|---|---|
| `POST` | `/api/readings` | bracelet | Send one measurement |
| `GET` | `/api/readings` | dashboard | Read measurements |
| `POST` | `/api/status-changes` | dashboard | Manual status override (green / yellow / red) |
| `GET` | `/api/status-changes` | dashboard | Read status change history |
| `GET` | `/api/patients` | dashboard | List patients with bracelet, current status and latest reading |
| `POST` | `/api/patients` | dashboard | Register a patient and assign a bracelet |
| `GET` | `/api/health` | anyone | Check that the server and the database are reachable |

---

## 1. `POST /api/readings`: bracelet sends a measurement

The bracelet sends one reading per request, about every 5 seconds.

**Request**

```json
{
  "device_id": "BR-0001",
  "measured_at": "2026-11-29T10:55:00Z",
  "heart_rate_bpm": 72,
  "spo2_percent": 97,
  "temperature_c": 33.4,
  "battery": 78
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `device_id` | string, up to 64 chars | yes | Unique id of the bracelet (for example its MAC address). Stored as the bracelet's `serial_number` |
| `measured_at` | timestamp | no | When the measurement was taken. If missing, the server uses the time it received the request. Must be within the last 24 hours and at most 5 minutes ahead of server time, otherwise 400: that usually means the bracelet clock is not synced, so either sync it or leave the field out |
| `heart_rate_bpm` | integer, 20–250 | no* | Beats per minute |
| `spo2_percent` | integer, 0–100 | no* | SpO2, % |
| `temperature_c` | number, 20.0–45.0, one decimal | no* | Skin temperature, degrees Celsius |
| `battery` | integer, 0–100 | no | Battery level, % |

\* At least one of `heart_rate_bpm`, `spo2_percent`, `temperature_c` must be present. A missing value can be omitted or sent as `null`.
If a sensor has no valid value (for example the bracelet is not on the wrist), send `null`, **not `0`**: a `0` is out of range and the whole request is rejected.

These names are only for what the bracelet sends. Everything the dashboard reads back
(`GET /api/readings`, `GET /api/patients`) uses the database names `serial_number`, `heart_rate`, `blood_oxygen`, `temperature`.

**Behaviour**

- An unknown `device_id` is registered as a new bracelet automatically. The hardware team does not need to wait for us to add it.
- The reading is linked to the patient who wears the bracelet right now. If the bracelet is not assigned to anyone, the reading is stored with `patient_id: null` and the dashboard does not show it.
- `battery`, if sent, updates the bracelet's last known battery level.

**Responses**

- `201 Created`

  ```json
  { "reading_id": 1042, "patient_id": 1 }
  ```

- `400 Bad Request`: invalid JSON, a missing `serial_number`, no measurement at all, or a value out of range.

---

## 2. `GET /api/readings`: read measurements

**Query parameters** (all optional)

| Parameter | Default | Description |
|---|---|---|
| `patient_id` | all patients | Only readings of this patient |
| `from` | `to` minus 10 minutes | Start of the period (inclusive) |
| `to` | now | End of the period (inclusive) |
| `limit` | 1000 (max 20000) | Maximum number of readings returned |

Example: `GET /api/readings?patient_id=1&from=2026-11-29T10:00:00Z&to=2026-11-29T11:00:00Z`

Only readings linked to a patient are returned. They are sorted by `measured_at`, oldest first.
If the period has more than `limit` readings, the **most recent** `limit` readings are returned, so the latest data is never cut off.

**Response** `200 OK`

```json
{
  "readings": [
    {
      "reading_id": 1042,
      "patient_id": 1,
      "bracelet_id": 1,
      "measured_at": "2026-11-29T10:55:00Z",
      "heart_rate": 72,
      "blood_oxygen": 97,
      "temperature": 33.4
    }
  ],
  "truncated": false
}
```

`truncated: true` means there were more than `limit` readings in the period and the oldest ones were left out. Ask for a shorter period or a single patient.

One bracelet sends about 720 readings per hour and 17 000 per day, so keep periods short, especially without `patient_id`.

---

## 3. `POST /api/status-changes`: record a status change

**The backend sets the status itself** after every `POST /api/readings` (rules in `src/triage.js`,
ported from `data_analysis/pipeline.py`):

| Status | Rule |
|---|---|
| red | blood oxygen ≤ 92% for 5 minutes |
| red | heart rate below / above the age-group limit for 10 minutes (adult 40–100, child 60–180 bpm) |
| yellow | blood oxygen 93–94% for 5 minutes |
| yellow | the last finished night hour (22:00–06:00) was unusual for this patient compared with their own previous nights (`src/simpleCheck.js`). Never overrides red |
| green | none of the above |

A `null` value or a gap of more than 1 minute between readings starts the count again.
This endpoint is only for a manual override (for example after a nurse checked the patient);
the next reading will apply the rules again.

**Request**

```json
{
  "patient_id": 1,
  "new_status": "yellow",
  "reason": "Blood oxygen below 94% for 5 minutes"
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `patient_id` | integer | yes | Patient whose status changed |
| `new_status` | string | yes | `"green"`, `"yellow"` or `"red"` |
| `reason` | string, up to 255 chars | no | Human-readable reason shown on the dashboard |

**Behaviour**

- The server fills `previous_status` itself from the patient's latest status change. For the first status of a patient it is `null`.
- `changed_at` is the server time when the request arrived.
- If `new_status` equals the patient's current status, nothing is stored. Sending the same status twice is therefore safe.

**Responses**

- `201 Created`: the status changed.

  ```json
  {
    "changed": true,
    "status_change": {
      "status_change_id": 17,
      "patient_id": 1,
      "changed_at": "2026-11-29T11:00:05Z",
      "previous_status": "green",
      "new_status": "yellow",
      "reason": "Blood oxygen below 94% for 5 minutes"
    }
  }
  ```

- `200 OK`: the patient already had this status, so nothing was stored.

  ```json
  { "changed": false, "current_status": "yellow" }
  ```

- `400 Bad Request`: unknown status value or missing field.
- `404 Not Found`: no patient with this `patient_id`.

---

## 4. `GET /api/status-changes`: read status history

**Query parameters** (all optional)

| Parameter | Default | Description |
|---|---|---|
| `patient_id` | all patients | Only changes of this patient |
| `from` | `to` minus 24 hours | Start of the period (inclusive) |
| `to` | now | End of the period (inclusive) |
| `limit` | 100 (max 1000) | Maximum number of changes returned |

Sorted by `changed_at`, **newest first**, to fit an alert feed.

**Response** `200 OK`

```json
{
  "status_changes": [
    {
      "status_change_id": 17,
      "patient_id": 1,
      "changed_at": "2026-11-29T11:00:05Z",
      "previous_status": "green",
      "new_status": "yellow",
      "reason": "Blood oxygen below 94% for 5 minutes"
    }
  ],
  "truncated": false
}
```

---

## 5. `GET /api/patients`: list patients

Everything the dashboard needs in one request: patient data, bracelet, current status with its reason, and the newest reading.

**Response** `200 OK`

```json
{
  "patients": [
    {
      "patient_id": 1,
      "full_name": "Anna Smith",
      "birth_date": "1941-03-02",
      "height_cm": 162,
      "weight_kg": 58.0,
      "gender": "Female",
      "location": "Building A, room 12",
      "notes": "Allergic to penicillin",
      "created_at": "2026-11-29T08:00:00Z",
      "bracelet": {
        "bracelet_id": 1,
        "serial_number": "BR-0001",
        "battery": 78,
        "last_seen_at": "2026-11-29T10:55:00Z"
      },
      "current_status": "yellow",
      "status_changed_at": "2026-11-29T11:00:05Z",
      "status_reason": "Potentially low blood oxygen (93%) for 5 minutes. Please check with a finger oximeter.",
      "latest_reading": {
        "measured_at": "2026-11-29T11:00:05Z",
        "heart_rate": 74,
        "blood_oxygen": 93,
        "temperature": 33.4
      }
    }
  ]
}
```

`bracelet` is `null` if the patient has no bracelet now. `current_status` is `null` if no status was ever recorded.
`latest_reading` is `null` if the patient has no readings; single values in it can be `null`.

## 5b. `POST /api/patients`: register a patient

```json
{
  "full_name": "Amina K.",
  "birth_date": "1992-05-12",
  "height_cm": 162,
  "weight_kg": 58,
  "gender": "Female",
  "location": "Tent R10-3",
  "notes": "optional",
  "serial_number": "BR-0004"
}
```

`gender` (`Female` / `Male` / `Other`), `notes` and `serial_number` are optional. An unknown serial number is registered as a new bracelet.

- `201 Created`: `{ "patient_id": 4 }`
- `400 Bad Request`: missing or invalid field.
- `409 Conflict`: the bracelet is already worn by another patient.

---

## 6. `GET /api/health`: is the server reachable?

Open it in a browser or call it from the bracelet to check the connection.

**Response** `200 OK`

```json
{ "status": "ok", "server_time": "2026-11-29T10:55:00.123Z" }
```

`server_time` is useful for checking whether the bracelet clock is right.