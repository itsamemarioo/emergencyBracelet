// Tests for src/simpleCheck.js and its link to src/triage.js. No database needed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkAll, checkHours, summarise, summariseHourlyRows, personalReasonAt, nightOf, isNight,
} from '../src/simpleCheck.js';
import { evaluateStatus } from '../src/triage.js';

const HOUR = 60 * 60 * 1000;

// 8 nights (22:00-06:00) with one reading per minute. Normal nights: heart rate about 55,
// oxygen 97-98, skin 33.2. The last night (number 7) has heart rate +15 between 02:00 and 03:00.
function makeReadings({ nights = 8 } = {}) {
  const readings = [];
  for (let night = 0; night < nights; night++) {
    for (let step = 0; step < 8; step++) {
      const clock = (22 + step) % 24; // 22, 23, 0, 1, ... 5
      for (let minute = 0; minute < 60; minute++) {
        const measured_at = new Date(2026, 10, 16 + night + (clock < 6 ? 1 : 0), clock, minute);
        const abnormal = night === 7 && clock === 2;
        const naturalShift = ((night * 3 + step * 5) % 5) - 2; // every night and hour is a little different
        readings.push({
          patient_id: 1,
          measured_at,
          heart_rate: 55 + naturalShift + ((minute % 3) - 1) + (abnormal ? 15 : 0),
          blood_oxygen: 97 + (minute % 2),
          temperature: 33.2 + (minute % 2) / 10 + naturalShift / 20,
        });
      }
    }
  }
  return readings;
}

test('nights: 22:00-05:59 count, and 03:00 belongs to the night that started the day before', () => {
  assert.equal(isNight(new Date(2026, 10, 19, 22)), true);
  assert.equal(isNight(new Date(2026, 10, 19, 5, 59)), true);
  assert.equal(isNight(new Date(2026, 10, 19, 6)), false);
  assert.equal(isNight(new Date(2026, 10, 19, 21, 59)), false);
  assert.equal(nightOf(new Date(2026, 10, 19, 3)), '2026-11-18');
  assert.equal(nightOf(new Date(2026, 10, 19, 23)), '2026-11-19');
  assert.equal(nightOf(new Date(2026, 11, 1, 2)), '2026-11-30'); // across a month change
});

test('personal check: normal nights give no reason, the unusual hour gets a reason', () => {
  const results = checkAll(makeReadings());
  assert.equal(results.length, 3 * 8); // nights 5, 6 and 7 are checked, the first 5 are learning
  const unusual = results.filter((r) => r.reason);
  assert.equal(unusual.length, 1);
  assert.deepEqual(unusual[0].hour, new Date(2026, 10, 24, 2)); // night 7, 02:00 on the 24th
  assert.match(unusual[0].reason, /^Night-time heart rate was at least \d+ bpm, about 1\d bpm higher than usual/);
  assert.match(unusual[0].reason, /This is not a diagnosis\.$/);
});

test('personal check: nothing is checked while the person is still learning', () => {
  assert.deepEqual(checkAll(makeReadings({ nights: 5 })), []);
});

test('personal check: hours with too few readings are not used', () => {
  const readings = makeReadings().filter((r) => !(r.measured_at.getHours() === 2 && r.measured_at.getMinutes() >= 40));
  assert.equal(summarise(readings).length, 8 * 8 - 8); // the 02:00 hour of every night is dropped
});

test('hours summed up by the database give the same result as the raw readings', () => {
  const readings = makeReadings();
  const rows = summarise(readings).map((h) => ({
    patient_id: h.patient_id, hour: h.hour, heart_count: 60, oxygen_count: 60,
    hr_mean: h.hr_mean, hr_min: h.hr_min, oxygen_mean: h.oxygen_mean, oxygen_min: h.oxygen_min,
    temp_mean: h.temp_mean,
  }));
  // Daytime hours also arrive from the database; they must be ignored.
  rows.push({ ...rows[0], hour: new Date(2026, 10, 17, 12), hr_mean: 80, hr_min: 70 });
  assert.deepEqual(checkHours(summariseHourlyRows(rows)), checkAll(readings));
});

test('personalReasonAt: only hours that have already ended count, and the last one stays', () => {
  const results = checkAll(makeReadings());
  const abnormalHour = new Date(2026, 10, 24, 2).getTime();
  assert.equal(personalReasonAt(results, new Date(abnormalHour + HOUR - 1)), null);        // 02:59: hour not ended
  assert.match(personalReasonAt(results, new Date(abnormalHour + HOUR)), /heart rate/);    // 03:00: it has ended
  assert.match(personalReasonAt(results, new Date(abnormalHour + 2 * HOUR - 1)), /heart rate/); // still there
  assert.equal(personalReasonAt(results, new Date(abnormalHour + 2 * HOUR)), null);        // next hour was normal
  assert.equal(personalReasonAt([], new Date()), null);
});

// ---------- link to triage.js ----------

// One reading every 30 s, ending now (same as in api.test.js).
function series(values) {
  const now = Date.now();
  return values.map(([heart_rate, blood_oxygen], i) => ({
    measured_at: new Date(now - (values.length - 1 - i) * 30 * 1000), heart_rate, blood_oxygen,
  }));
}
const repeat = (n, value) => Array.from({ length: n }, () => value);
const REASON = 'Night-time heart rate was at least 70 bpm, about 15 bpm higher than usual for this person (usual: 55 bpm). This is not a diagnosis.';

test('triage + personal check: normal readings stay green without a personal reason, yellow with one', () => {
  const normal = series(repeat(30, [75, 97]));
  assert.deepEqual(evaluateStatus(normal, '1990-01-01'), { status: 'green', reason: null });
  assert.deepEqual(evaluateStatus(normal, '1990-01-01', null), { status: 'green', reason: null });
  assert.deepEqual(evaluateStatus(normal, '1990-01-01', REASON), { status: 'yellow', reason: REASON });
});

test('triage + personal check: red is never lowered, yellow rules and personal reason are combined', () => {
  const red = evaluateStatus(series(repeat(11, [75, 90])), '1990-01-01', REASON);
  assert.equal(red.status, 'red');
  assert.doesNotMatch(red.reason, /Night-time/);

  const yellow = evaluateStatus(series(repeat(11, [75, 93])), '1990-01-01', REASON);
  assert.equal(yellow.status, 'yellow');
  assert.match(yellow.reason, /^Potentially low blood oxygen \(93%\) for 5 minutes\..* Night-time heart rate/);
});

test('triage + personal check: no readings is still green', () => {
  assert.deepEqual(evaluateStatus([], '1990-01-01', REASON), { status: 'green', reason: null });
});
