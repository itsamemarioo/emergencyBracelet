# Wristband backend API (draft v0.1)

This is the contract between the **hardware team** (bracelet), the **backend team** and the **dashboard team**.
It is a draft: if something does not work for your team, tell us and we will change it.

## Conventions

- Base URL: `http://<server-ip>:3000/api` (port can change).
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
| `POST` | `/api/status-changes` | dashboard | Record a status change (green / yellow / red) |
| `GET` | `/api/status-changes` | dashboard | Read status change history |
| `GET` | `/api/patients` | dashboard | List patients with their bracelet and current status (**proposed**) |
| `GET` | `/api/health` | anyone | Check that the server and the database are reachable |

---

## 1. `POST /api/readings`: bracelet sends a measurement

The bracelet sends one reading per request, about every 5 seconds.

**Request**

```json
{
  "serial_number": "BR-0001",
  "measured_at": "2026-11-29T10:55:00Z",
  "heart_rate": 72,
  "blood_oxygen": 97,
  "temperature": 33.4,
  "battery": 78
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `serial_number` | string, up to 64 chars | yes | Unique serial number of the bracelet (for example its MAC address) |
| `measured_at` | timestamp | no | When the measurement was taken. If missing, the server uses the time it received the request. Must be within the last 24 hours and at most 5 minutes ahead of server time, otherwise 400: that usually means the bracelet clock is not synced, so either sync it or leave the field out |
| `heart_rate` | integer, 20–250 | no* | Beats per minute |
| `blood_oxygen` | integer, 0–100 | no* | SpO2, % |
| `temperature` | number, 20.0–45.0, one decimal | no* | Degrees Celsius |
| `battery` | integer, 0–100 | no | Battery level, % |

\* At least one of `heart_rate`, `blood_oxygen`, `temperature` must be present. A missing value can be omitted or sent as `null`.
If a sensor has no valid value (for example the bracelet is not on the wrist), send `null`, **not `0`**: a `0` is out of range and the whole request is rejected.

**Behaviour**

- An unknown `serial_number` is registered as a new bracelet automatically. The hardware team does not need to wait for us to add it.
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

The dashboard team's logic decides when a patient's status changes and reports it here.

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

## 5. `GET /api/patients`: list patients (proposed)

Not part of the four agreed endpoints. Readings and status changes only contain `patient_id`, so without this endpoint the dashboard cannot show names, rooms or the current status.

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
      "location": "Building A, room 12",
      "notes": "Allergic to penicillin",
      "bracelet": {
        "bracelet_id": 1,
        "serial_number": "BR-0001",
        "battery": 78,
        "last_seen_at": "2026-11-29T10:55:00Z"
      },
      "current_status": "yellow",
      "status_changed_at": "2026-11-29T11:00:05Z"
    }
  ]
}
```

`bracelet` is `null` if the patient has no bracelet now. `current_status` is `null` if no status was ever recorded.

---

## 6. `GET /api/health`: is the server reachable?

Open it in a browser or call it from the bracelet to check the connection.

**Response** `200 OK`

```json
{ "status": "ok", "server_time": "2026-11-29T10:55:00.123Z" }
```

`server_time` is useful for checking whether the bracelet clock is right.