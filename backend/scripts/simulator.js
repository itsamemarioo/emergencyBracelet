// Bracelet simulator: sends realistic readings to the backend, like real bracelets would.
// Lets the backend and dashboard teams work before the hardware is ready.
//
// Usage:
//   npm run simulate
//   npm run simulate -- --url http://192.168.1.20:4000 --interval 2 --count 10
//
// Options:
//   --url       backend address                 (default http://localhost:4000)
//   --interval  seconds between readings        (default 5)
//   --serials   comma-separated serial numbers  (default BR-0001,BR-0002,BR-0003)
//   --count     stop after this many rounds     (default: run until Ctrl+C)
//
// Scenario: the SECOND bracelet in the list has a breathing problem. In every 15-minute
// cycle (180 rounds at the default interval) its blood oxygen drops to about 88% and its
// heart rate rises between rounds 24 and 96 (minutes 2-8), then it recovers.
// This gives the dashboard team something to detect.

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

const CYCLE = 180;
const PROBLEM_START = 24;
const PROBLEM_END = 96;

// Each bracelet has its own "normal" values, so the lines on the dashboard differ.
const bracelets = options.serials.split(',').map((serial, i) => ({
  serial: serial.trim(),
  hasProblem: i === 1,
  normalHeartRate: 68 + i * 6,
  heartRate: 68 + i * 6,
  bloodOxygen: 97,
  temperature: 33.2 + i * 0.3, // wrist skin is cooler than the body core
  battery: 100 - i * 7,
}));

// Moves a value a little towards its target, plus some random noise.
function drift(value, target, noise, min, max) {
  const next = value + (target - value) * 0.1 + (Math.random() - 0.5) * noise;
  return Math.min(max, Math.max(min, next));
}

function nextReading(b, round) {
  const phase = round % CYCLE;
  const inProblem = b.hasProblem && phase >= PROBLEM_START && phase < PROBLEM_END;

  b.heartRate = drift(b.heartRate, inProblem ? b.normalHeartRate + 25 : b.normalHeartRate, 4, 40, 180);
  b.bloodOxygen = drift(b.bloodOxygen, inProblem ? 88 : 97, 1, 80, 100);
  b.temperature = drift(b.temperature, 33.5, 0.1, 30, 37);
  if (round > 0 && round % 60 === 0) b.battery = Math.max(0, b.battery - 1);

  return {
    device_id: b.serial,
    measured_at: new Date().toISOString(),
    heart_rate_bpm: Math.round(b.heartRate),
    // Now and then the oxygen sensor gives no value; a real bracelet sends null then.
    spo2_percent: Math.random() < 0.02 ? null : Math.round(b.bloodOxygen),
    temperature_c: Math.round(b.temperature * 10) / 10,
    battery: b.battery,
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

console.log(`Sending readings for ${bracelets.map((b) => b.serial).join(', ')} to ${endpoint} every ${options.interval} s`);

for (let round = 0; round < maxRounds; round++) {
  const readings = bracelets.map((b) => nextReading(b, round));
  const results = await Promise.all(readings.map(send));

  const line = readings.map((r, i) =>
    `${r.device_id} HR ${r.heart_rate_bpm} SpO2 ${r.spo2_percent ?? '--'} T ${r.temperature_c} -> ${results[i]}`,
  );
  console.log(`${new Date().toLocaleTimeString()} #${round}  ${line.join('  |  ')}`);

  if (round + 1 < maxRounds) await sleep(intervalMs);
}
