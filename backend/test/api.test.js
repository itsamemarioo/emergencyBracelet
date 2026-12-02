// API tests. They check the behaviour promised in API.md against a real Postgres database.
// Run with: npm test   (needs TEST_DATABASE_URL in .env; that database is wiped on every run)

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config.js';
import { createPool } from '../src/db.js';
import { createApp } from '../src/app.js';
import { resetDatabase } from '../src/resetDatabase.js';
import { evaluateStatus } from '../src/triage.js';

if (!config.testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is not set. Add a separate test database to .env (see .env.example).');
}
if (config.testDatabaseUrl === config.databaseUrl) {
  throw new Error('TEST_DATABASE_URL must not be the same as DATABASE_URL: tests delete all data.');
}

let pool;
let server;
let baseUrl;

before(async () => {
  pool = createPool(config.testDatabaseUrl);
  await resetDatabase(pool, { seed: true }); // patients 1-3 wear BR-0001..BR-0003, BR-0004 is free
  const app = createApp(pool, { logRequests: false });
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', (err) => (err ? reject(err) : resolve())); // port 0 = any free port
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

// Sends a request and returns { status, body }. Fails the test if the body is not JSON.
async function api(method, path, body, { headers = {}, raw = false } = {}) {
  const options = { method, headers: { ...headers } };
  if (body !== undefined) {
    options.body = raw ? body : JSON.stringify(body);
    if (!('Content-Type' in options.headers)) options.headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(baseUrl + path, options);
  const text = await response.text();
  return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
}

const minutesAgo = (n) => new Date(Date.now() - n * 60 * 1000).toISOString();

// ---------- health ----------

test('GET /api/health answers ok', async () => {
  const res = await api('GET', '/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
});

// ---------- POST /api/readings ----------

test('a reading from an assigned bracelet is linked to its patient', async () => {
  const res = await api('POST', '/api/readings', {
    serial_number: 'BR-0001', heart_rate: 72, blood_oxygen: 97, temperature: 33.4, battery: 80,
  });
  assert.equal(res.status, 201);
  assert.equal(typeof res.body.reading_id, 'number');
  assert.equal(res.body.patient_id, 1);
});

test('an unknown serial number is registered once, without wasting bracelet ids', async () => {
  const first = await api('POST', '/api/readings', { serial_number: 'NEW-1', heart_rate: 70 });
  assert.equal(first.status, 201);
  assert.equal(first.body.patient_id, null); // nobody wears it yet

  await api('POST', '/api/readings', { serial_number: 'NEW-1', heart_rate: 71 });
  await api('POST', '/api/readings', { serial_number: 'NEW-2', heart_rate: 72 });

  const { rows } = await pool.query(
    "SELECT serial_number, bracelet_id FROM bracelet WHERE serial_number LIKE 'NEW-%' ORDER BY bracelet_id",
  );
  assert.deepEqual(rows, [
    { serial_number: 'NEW-1', bracelet_id: 5 },
    { serial_number: 'NEW-2', bracelet_id: 6 }, // 6, not 7: the repeated NEW-1 did not use up an id
  ]);
});

test('battery is updated when sent and kept when not sent', async () => {
  await api('POST', '/api/readings', { serial_number: 'BR-0002', heart_rate: 75, battery: 64 });
  await api('POST', '/api/readings', { serial_number: 'BR-0002', heart_rate: 76 });
  const { rows } = await pool.query("SELECT battery FROM bracelet WHERE serial_number = 'BR-0002'");
  assert.equal(rows[0].battery, 64);
});

test('invalid readings are rejected with 400 and a JSON error', async () => {
  const invalid = [
    {},                                                                  // no serial_number
    { serial_number: 'BR-0001' },                                        // no measurement
    { serial_number: 'BR-0001', heart_rate: 0 },                         // 0 instead of null
    { serial_number: 'BR-0001', heart_rate: '72' },                      // string, not number
    { serial_number: 'BR-0001', heart_rate: 72.5 },                      // not an integer
    { serial_number: 'BR-0001', temperature: 50 },                       // out of range
    { serial_number: 'BR-0001', heart_rate: 72, measured_at: '2026-11-29T10:55:00' },  // no time zone
    { serial_number: 'BR-0001', heart_rate: 72, measured_at: '1970-01-01T00:00:05Z' }, // clock never synced
    { serial_number: 'BR-0001', heart_rate: 72, measured_at: new Date(Date.now() + 3600e3).toISOString() },
    [{ serial_number: 'BR-0001', heart_rate: 72 }],                      // array, not object
  ];
  for (const body of invalid) {
    const res = await api('POST', '/api/readings', body);
    assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(body)}`);
    assert.equal(typeof res.body.error, 'string');
  }
});

test('null values are accepted as "no value"', async () => {
  const res = await api('POST', '/api/readings', {
    serial_number: 'BR-0001', heart_rate: 73, blood_oxygen: null, temperature: null, battery: null,
  });
  assert.equal(res.status, 201);
});

test('broken JSON gives a JSON error, not an HTML page', async () => {
  const res = await api('POST', '/api/readings', '{"serial_number": "BR-0001",', { raw: true });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /not valid JSON/);
});

test('a body without Content-Type: application/json gives a clear error', async () => {
  const res = await api('POST', '/api/readings', JSON.stringify({ serial_number: 'BR-0001', heart_rate: 70 }), {
    raw: true, headers: { 'Content-Type': 'text/plain' },
  });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /Content-Type: application\/json/);
});

// ---------- GET /api/readings ----------

test('readings come back with numbers, oldest first, for the requested patient only', async () => {
  const res = await api('GET', '/api/readings?patient_id=1');
  assert.equal(res.status, 200);
  assert.equal(res.body.truncated, false);
  assert.ok(res.body.readings.length >= 2);

  const first = res.body.readings[0];
  assert.equal(typeof first.reading_id, 'number'); // bigint in Postgres
  assert.equal(first.temperature, 33.4);           // numeric in Postgres, number in JSON
  assert.ok(res.body.readings.every((r) => r.patient_id === 1));

  const times = res.body.readings.map((r) => r.measured_at);
  assert.deepEqual(times, [...times].sort());
});

test('readings of unassigned bracelets are not returned', async () => {
  const res = await api('GET', '/api/readings');
  assert.ok(res.body.readings.length > 0);
  assert.ok(res.body.readings.every((r) => r.patient_id !== null));
});

test('when there are more readings than limit, the newest ones are kept', async () => {
  for (const n of [5, 4, 3, 2, 1]) {
    await api('POST', '/api/readings', { serial_number: 'BR-0003', heart_rate: 60 + n, measured_at: minutesAgo(n) });
  }
  const res = await api('GET', '/api/readings?patient_id=3&limit=3');
  assert.equal(res.body.truncated, true);
  assert.deepEqual(res.body.readings.map((r) => r.heart_rate), [63, 62, 61]); // 3, 2, 1 minutes ago
});

test('from/to filter the period, "+" in the time zone works even if not URL-encoded', async () => {
  const from = new Date(Date.now() - 4.5 * 60 * 1000);
  const to = new Date(Date.now() - 1.5 * 60 * 1000);
  // Write the times with a +03:00 offset and an unencoded "+", as a person typing the URL would.
  const withOffset = (d) => new Date(d.getTime() + 3 * 3600e3).toISOString().replace('Z', '+03:00');
  const res = await api('GET', `/api/readings?patient_id=3&from=${withOffset(from)}&to=${withOffset(to)}`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.readings.map((r) => r.heart_rate), [64, 63, 62]); // 4, 3, 2 minutes ago
});

test('bad query parameters give 400', async () => {
  for (const query of ['patient_id=abc', 'limit=0', 'from=yesterday', `from=${minutesAgo(1)}&to=${minutesAgo(5)}`]) {
    const res = await api('GET', `/api/readings?${query}`);
    assert.equal(res.status, 400, `expected 400 for ${query}`);
  }
});

// ---------- status changes ----------

// A new patient without a bracelet: no readings, so only these manual changes set the status.
let manualId;
test('status changes: first, repeated, then different status', async () => {
  manualId = (await api('POST', '/api/patients', {
    full_name: 'No Bracelet', birth_date: '1990-01-01', height_cm: 170, weight_kg: 70, location: 'Tent 1',
  })).body.patient_id;
  const first = await api('POST', '/api/status-changes', { patient_id: manualId, new_status: 'green' });
  assert.equal(first.status, 201);
  assert.equal(first.body.changed, true);
  assert.equal(first.body.status_change.previous_status, null);

  const same = await api('POST', '/api/status-changes', { patient_id: manualId, new_status: 'green' });
  assert.equal(same.status, 200);
  assert.deepEqual(same.body, { changed: false, current_status: 'green' });

  const yellow = await api('POST', '/api/status-changes', {
    patient_id: manualId, new_status: 'yellow', reason: 'Blood oxygen below 94% for 5 minutes',
  });
  assert.equal(yellow.status, 201);
  assert.equal(yellow.body.status_change.previous_status, 'green'); // filled in by the server
  assert.equal(yellow.body.status_change.reason, 'Blood oxygen below 94% for 5 minutes');
});

test('invalid status changes give 400, unknown patient gives 404', async () => {
  assert.equal((await api('POST', '/api/status-changes', { patient_id: 1, new_status: 'blue' })).status, 400);
  assert.equal((await api('POST', '/api/status-changes', { new_status: 'red' })).status, 400);
  const unknown = await api('POST', '/api/status-changes', { patient_id: 999, new_status: 'red' });
  assert.equal(unknown.status, 404);
  assert.equal(typeof unknown.body.error, 'string');
});

test('status history comes back newest first', async () => {
  const res = await api('GET', `/api/status-changes?patient_id=${manualId}`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.status_changes.map((s) => s.new_status), ['yellow', 'green']);
});

// ---------- triage (src/triage.js) ----------

// One reading every 30 s, ending now. values: [heart_rate, blood_oxygen] per reading.
function series(values) {
  const now = Date.now();
  return values.map(([heart_rate, blood_oxygen], i) => ({
    measured_at: new Date(now - (values.length - 1 - i) * 30 * 1000), heart_rate, blood_oxygen,
  }));
}
const repeat = (n, value) => Array.from({ length: n }, () => value);

test('triage: normal readings are green', () => {
  assert.deepEqual(evaluateStatus(series(repeat(30, [75, 97])), '1990-01-01'), { status: 'green', reason: null });
});

test('triage: oxygen 93% for 5 minutes is yellow, for 4 minutes still green', () => {
  assert.equal(evaluateStatus(series(repeat(11, [75, 93])), '1990-01-01').status, 'yellow'); // 10 x 30 s
  assert.equal(evaluateStatus(series(repeat(9, [75, 93])), '1990-01-01').status, 'green');   // 8 x 30 s
});

test('triage: oxygen 90% for 5 minutes is red, and red wins over yellow', () => {
  const result = evaluateStatus(series(repeat(11, [75, 90])), '1990-01-01');
  assert.equal(result.status, 'red');
  assert.match(result.reason, /Blood oxygen 90%/);
});

test('triage: a missing value or a gap starts the count again', () => {
  const withNull = [...repeat(6, [75, 90]), [75, null], ...repeat(6, [75, 90])];
  assert.equal(evaluateStatus(series(withNull), '1990-01-01').status, 'green');

  const readings = series(repeat(11, [75, 90]));
  readings.slice(0, 5).forEach((r) => { r.measured_at = new Date(r.measured_at - 5 * 60 * 1000); }); // 5 min gap
  assert.equal(evaluateStatus(readings, '1990-01-01').status, 'green');
});

test('triage: heart rate limits depend on age (child vs adult)', () => {
  const fast = series(repeat(21, [150, 97])); // 10 minutes at 150 bpm
  assert.equal(evaluateStatus(fast, '1990-01-01').status, 'red');                 // adult: above 100
  const sixYearsAgo = `${new Date().getUTCFullYear() - 6}-01-01`;
  assert.equal(evaluateStatus(fast, sixYearsAgo).status, 'green');                // child: limit is 180
});

test('a registered patient turns red after 5 minutes of low oxygen readings', async () => {
  const created = await api('POST', '/api/patients', {
    full_name: 'Test Patient', birth_date: '1980-06-15', height_cm: 170, weight_kg: 70,
    gender: 'Other', location: 'Tent 4', serial_number: 'BR-TRIAGE',
  });
  assert.equal(created.status, 201);
  const patientId = created.body.patient_id;

  const taken = await api('POST', '/api/patients', {
    full_name: 'Second', birth_date: '1980-06-15', height_cm: 170, weight_kg: 70,
    location: 'Tent 4', serial_number: 'BR-TRIAGE',
  });
  assert.equal(taken.status, 409); // the bracelet is already worn

  for (let seconds = 6 * 60; seconds >= 0; seconds -= 30) {
    const sent = await api('POST', '/api/readings', {
      serial_number: 'BR-TRIAGE', measured_at: new Date(Date.now() - seconds * 1000).toISOString(),
      heart_rate: 80, blood_oxygen: 89, temperature: 33.5,
    });
    assert.equal(sent.status, 201);
  }

  const patient = (await api('GET', '/api/patients')).body.patients.find((p) => p.patient_id === patientId);
  assert.equal(patient.current_status, 'red');
  assert.match(patient.status_reason, /Blood oxygen 89%/);
  assert.equal(patient.latest_reading.blood_oxygen, 89);
  assert.equal(patient.gender, 'Other');

  const history = (await api('GET', `/api/status-changes?patient_id=${patientId}`)).body.status_changes;
  assert.deepEqual(history.map((s) => s.new_status), ['red', 'green']); // green first, red after 5 min
});

// ---------- patients ----------

test('patients list has exact dates, numbers, bracelet and current status', async () => {
  const res = await api('GET', '/api/patients');
  assert.equal(res.status, 200);
  assert.ok(res.body.patients.length >= 3);

  const [anna, , maria] = res.body.patients;
  assert.equal(anna.birth_date, '1941-03-02'); // not shifted to the previous day
  assert.equal(anna.weight_kg, 58);
  assert.equal(anna.bracelet.serial_number, 'BR-0001');
  assert.equal(anna.bracelet.battery, 80);
  assert.equal(anna.current_status, 'green'); // set by the backend from her readings
  assert.equal(typeof anna.latest_reading.heart_rate, 'number');
  assert.equal(typeof maria.latest_reading.heart_rate, 'number');
  const manual = res.body.patients.find((p) => p.patient_id === manualId);
  assert.equal(manual.current_status, 'yellow'); // set manually above
  assert.equal(manual.bracelet, null);
  assert.equal(manual.latest_reading, null);
});

// ---------- general ----------

test('unknown routes give a JSON 404', async () => {
  const res = await api('GET', '/api/nothing-here');
  assert.equal(res.status, 404);
  assert.equal(typeof res.body.error, 'string');
});

test('CORS preflight for a JSON POST from the dashboard succeeds', async () => {
  const response = await fetch(`${baseUrl}/api/status-changes`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://localhost:5173',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type',
    },
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
});
