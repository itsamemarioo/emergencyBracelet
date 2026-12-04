// Critical simulator: sends BAD readings so the patients' status turns red on the dashboard.
// Useful to demo and test the triage rules (src/triage.js) without waiting for a real emergency.
//
// Usage:
//   npm run simulate:critical
//   npm run simulate:critical -- --serials BR-0001,BR-0002 --count 20
//
// Options:
//   --url       backend address                 (default http://localhost:4000)
//   --interval  seconds between live readings   (default 5)
//   --serials   comma-separated device ids      (default BR-0001,BR-0002,BR-0003)
//   --count     stop after this many live rounds (default: run until Ctrl+C)
//
// The red rules need the problem to last 5 minutes (oxygen) or 10 minutes (heart rate).
// So the script first sends the last 11 minutes of bad readings at once, with measured_at
// in the past, and the status is red right away. Then it keeps sending bad readings live.
//
// Each bracelet gets one problem, in this order (repeats for more bracelets):
//   1. low blood oxygen    SpO2 ~88%          -> red after 5 min
//   2. high heart rate     ~140 bpm           -> red after 10 min (adult limit 100)
//   3. low heart rate      ~35 bpm            -> red after 10 min (adult limit 40)
//
// Do not run this together with `npm run simulate` for the same bracelets:
// their normal readings would break the "minutes in a row" count.

import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';

const { values: options } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:4000' },
    interval: { type: 'string', default: '5' },
    serials: { type: 'string', default: 'BR-0001,BR-0002,BR-0003' },
    count: { type: 'string' },
  },
});

const endpoint = `${options.url.replace(/\/$/, '')}/api/readings`;
const intervalMs = Number(options.interval) * 1000;
const maxRounds = options.count ? Number(options.count) : Infinity;
if (!(intervalMs > 0) || !(maxRounds > 0)) {
  console.error('--interval and --count must be positive numbers');
  process.exit(1);
}

const HISTORY_MINUTES = 11; // a bit more than the longest rule (10 minutes)

const PROBLEMS = [
  { name: 'low blood oxygen', heartRate: 95, spo2: 88 },
  { name: 'high heart rate', heartRate: 140, spo2: 96 },
  { name: 'low heart rate', heartRate: 35, spo2: 95 },
];

const bracelets = options.serials.split(',').map((serial, i) => ({
  serial: serial.trim(),
  problem: PROBLEMS[i % PROBLEMS.length],
}));

// Small random noise, but always staying on the "bad" side of the limit.
const noise = (size) => Math.round((Math.random() - 0.5) * 2 * size);

function badReading(b, measuredAt) {
  return {
    device_id: b.serial,
    measured_at: measuredAt.toISOString(),
    heart_rate_bpm: b.problem.heartRate + noise(3),
    spo2_percent: Math.min(100, b.problem.spo2 + noise(1)),
    temperature_c: Math.round((33.5 + noise(3) / 10) * 10) / 10, // skin temperature, normal
  };
}

async function send(reading) {
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reading),
      signal: AbortSignal.timeout(3000),
    });
    if (response.ok) return String(response.status);
    const { error } = await response.json().catch(() => ({}));
    return `${response.status} ${error ?? ''}`.trim();
  } catch (err) {
    return `FAILED (${err.cause?.code ?? err.name})`; // e.g. ECONNREFUSED = backend not running
  }
}

// 1. History: the last 11 minutes of bad readings, one every `interval` seconds, oldest first.
console.log(`Sending ${HISTORY_MINUTES} minutes of bad history to ${endpoint}:`);
const start = Date.now() - HISTORY_MINUTES * 60 * 1000;
for (const b of bracelets) {
  let sent = 0;
  let lastResult = '';
  for (let t = start; t < Date.now(); t += intervalMs) {
    lastResult = await send(badReading(b, new Date(t)));
    if (!lastResult.startsWith('2')) break;
    sent++;
  }
  console.log(`  ${b.serial} (${b.problem.name}): ${sent} readings -> ${lastResult}`);
  if (!lastResult.startsWith('2')) process.exit(1);
}
console.log('Status should be red now. Open the dashboard.\n');

// 2. Live: keep the patients red.
for (let round = 0; round < maxRounds; round++) {
  const readings = bracelets.map((b) => badReading(b, new Date()));
  const results = await Promise.all(readings.map(send));
  const line = readings.map((r, i) =>
    `${r.device_id} HR ${r.heart_rate_bpm} SpO2 ${r.spo2_percent} -> ${results[i]}`,
  );
  console.log(`${new Date().toLocaleTimeString()} #${round}  ${line.join('  |  ')}`);
  if (round + 1 < maxRounds) await sleep(intervalMs);
}
