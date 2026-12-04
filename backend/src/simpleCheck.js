// Personal ("simple") check: is this night hour unusual for THIS person?
// Ported from data_analysis/simple_check.py. TO CONFIRM = still TBD in the Design.
//
// Pure functions, no database and no files, like triage.js. patientStatus.js fetches the data
// and passes the result of personalReasonAt() to evaluateStatus() in triage.js.
// Input: the patient's readings, each { patient_id, measured_at: Date, heart_rate,
// blood_oxygen, temperature } (same fields as the reading table; heart_rate and blood_oxygen
// may be null), or hours that were already summed up (see summariseHourlyRows).
// Only night readings are used, because there is no movement data and
// only a sleeping person counts as resting.
// Output: checkAll() / checkHours() return one { patient_id, hour, reason } per checked night
// hour. reason is a text if the hour was unusual, null if not.
//
// "Night" and "hour" use the server's local time zone, like the Python version.

export const LEARNING_NIGHTS = 5;         // Design 5.3: my own choice, to test
export const MIN_READINGS_PER_HOUR = 50;  // an hour with fewer readings is not used
export const MIN_HOURS_PER_NIGHT = 6;     // a night with fewer clean hours does not count
export const SIMPLE_LIMIT = 3;            // more than 3 x the usual spread = unusual

export const FEATURES = ['hr_mean', 'hr_min', 'oxygen_mean', 'temp_mean'];

// The smallest change that matters for a nurse. Smaller changes never set
// yellow, even if they are unusual for this person. TO CONFIRM: my own choice.
// Blood oxygen only counts when it goes DOWN.
export const MIN_CHANGE = { hr_mean: 5, hr_min: 5, oxygen_mean: 2, temp_mean: 0.5 };

const HOUR = 60 * 60 * 1000;

// --- small helpers ---------------------------------------------------------
const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

// Sample standard deviation (n - 1), the same as Python's statistics.stdev.
function stdev(values) {
  const m = mean(values);
  return Math.sqrt(values.reduce((sum, v) => sum + (v - m) ** 2, 0) / (values.length - 1));
}

// Python's round() sends .5 to the nearest EVEN number; Math.round does not.
function pyRound(x) {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (diff !== 0.5) return diff < 0.5 ? floor : floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

// Python's f"{x:.1f}". toFixed rounds an exact tie up, Python rounds it to even.
function fixed1(x) {
  const scaled = x * 10;
  const isTie = Number.isInteger(scaled * 2) && !Number.isInteger(scaled);
  return isTie ? (pyRound(scaled) / 10).toFixed(1) : x.toFixed(1);
}

const pad = (n) => String(n).padStart(2, '0');
const dateString = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function isNight(time) {
  return time.getHours() >= 22 || time.getHours() < 6;
}

// The night starts at 22:00. 03:00 on the 19th belongs to the night of the 18th.
// Returned as 'YYYY-MM-DD', so nights can be compared and used as map keys.
export function nightOf(time) {
  if (time.getHours() < 6) {
    const before = new Date(time);
    before.setDate(before.getDate() - 1); // calendar day, so it is also right around DST changes
    return dateString(before);
  }
  return dateString(time);
}

// 1. Summariser --------------------------------------------------
// Groups the readings per patient per night hour.
export function summarise(readings) {
  const groups = new Map();
  for (const r of readings) {
    if (!isNight(r.measured_at)) continue;
    const hour = new Date(r.measured_at);
    hour.setMinutes(0, 0, 0);
    const key = `${r.patient_id}|${hour.getTime()}`;
    if (!groups.has(key)) groups.set(key, { patient_id: r.patient_id, hour, rows: [] });
    groups.get(key).rows.push(r);
  }

  const hours = [];
  for (const { patient_id, hour, rows } of groups.values()) {
    const heart = rows.map((r) => r.heart_rate).filter((v) => v !== null && v !== undefined);
    const oxygen = rows.map((r) => r.blood_oxygen).filter((v) => v !== null && v !== undefined);
    const temp = rows.map((r) => r.temperature).filter((v) => v !== null && v !== undefined);
    if (heart.length < MIN_READINGS_PER_HOUR || oxygen.length < MIN_READINGS_PER_HOUR) continue;
    if (temp.length === 0) continue; // no temperature at all in this hour: cannot be summarised
    hours.push({
      patient_id,
      hour,
      night: nightOf(hour),
      hr_mean: mean(heart),
      hr_min: Math.min(...heart),
      oxygen_mean: mean(oxygen),
      oxygen_min: Math.min(...oxygen),
      temp_mean: mean(temp),
    });
  }
  return hours.sort((a, b) => compare(a.patient_id, b.patient_id) || a.hour - b.hour);
}

// The same as summarise(), for hours that the database already summed up (one row per hour):
// { patient_id, hour: Date, heart_count, oxygen_count, hr_mean, hr_min, oxygen_mean, oxygen_min,
// temp_mean }. This way the backend does not have to load 17 000 readings per day.
export function summariseHourlyRows(rows) {
  return rows
    .filter((r) => isNight(r.hour)
      && r.heart_count >= MIN_READINGS_PER_HOUR && r.oxygen_count >= MIN_READINGS_PER_HOUR
      && r.temp_mean !== null)
    .map((r) => ({
      patient_id: r.patient_id,
      hour: r.hour,
      night: nightOf(r.hour),
      hr_mean: r.hr_mean,
      hr_min: r.hr_min,
      oxygen_mean: r.oxygen_mean,
      oxygen_min: r.oxygen_min,
      temp_mean: r.temp_mean,
    }))
    .sort((a, b) => compare(a.patient_id, b.patient_id) || a.hour - b.hour);
}

// Hours where a safety rule could fire are not used to learn "normal".
export function isClean(hour) {
  return hour.hr_min >= 40 && hour.oxygen_min > 94;
}

// 2. Learning period ---------------------------------------------
// Returns { learning, toCheck } for one patient. Both are empty while the person is still learning.
export function splitLearning(hours) {
  const cleanHoursPerNight = new Map();
  for (const hour of hours) {
    if (isClean(hour)) cleanHoursPerNight.set(hour.night, (cleanHoursPerNight.get(hour.night) ?? 0) + 1);
  }
  const goodNights = [...cleanHoursPerNight]
    .filter(([, count]) => count >= MIN_HOURS_PER_NIGHT)
    .map(([night]) => night)
    .sort(compare);
  if (goodNights.length < LEARNING_NIGHTS) return { learning: [], toCheck: [] }; // only the safety rules decide

  const lastLearning = goodNights[LEARNING_NIGHTS - 1];
  return {
    learning: hours.filter((h) => h.night <= lastLearning && isClean(h)),
    toCheck: hours.filter((h) => h.night > lastLearning),
  };
}

// The person's usual value and spread for every feature: { feature: { mean, spread } }.
export function usualValues(learning) {
  const usual = {};
  for (const feature of FEATURES) {
    const values = learning.map((h) => h[feature]);
    usual[feature] = { mean: mean(values), spread: stdev(values) };
  }
  return usual;
}

// 3. Simple check ------------------------------------------------
export function simpleSaysUnusual(usual, hour) {
  return FEATURES.some((feature) => {
    const { mean: usualMean, spread } = usual[feature];
    return spread > 0 && Math.abs(hour[feature] - usualMean) > SIMPLE_LIMIT * spread;
  });
}

// Minimum real change: true if the change from usual is at least MIN_CHANGE.
function bigEnough(usual, hour, feature) {
  const change = hour[feature] - usual[feature].mean;
  if (feature === 'oxygen_mean') return -change >= MIN_CHANGE[feature]; // only a drop counts
  return Math.abs(change) >= MIN_CHANGE[feature];
}

export function hasRealChange(usual, hour) {
  return FEATURES.some((feature) => bigEnough(usual, hour, feature));
}

// 4. Reason builder ----------------------------------------------
// Explains the big-enough feature that is furthest from the person's usual value.
export function buildReason(usual, hour) {
  const distance = (feature) => {
    const { mean: usualMean, spread } = usual[feature];
    return spread > 0 ? Math.abs(hour[feature] - usualMean) / spread : 0;
  };

  const big = FEATURES.filter((f) => bigEnough(usual, hour, f));
  const candidates = big.length > 0 ? big : FEATURES;
  // The first one wins a tie, like Python's max().
  const feature = candidates.reduce((best, f) => (distance(f) > distance(best) ? f : best));
  const end = ' This is not a diagnosis.';

  if (feature === 'hr_mean' || feature === 'hr_min') {
    const usualMin = pyRound(usual.hr_min.mean);
    const diff = pyRound(hour.hr_min - usual.hr_min.mean);
    const word = diff >= 0 ? 'higher' : 'lower';
    return `Night-time heart rate was at least ${pyRound(hour.hr_min)} bpm, about ` +
      `${Math.abs(diff)} bpm ${word} than usual for this person (usual: ${usualMin} bpm).${end}`;
  }
  if (feature === 'temp_mean') {
    const diff = hour.temp_mean - usual.temp_mean.mean;
    const word = diff >= 0 ? 'higher' : 'lower';
    return `Skin temperature was ${fixed1(Math.abs(diff))} °C ${word} than usual for this person.${end}`;
  }
  const usualOxygen = usual.oxygen_mean.mean;
  const word = hour.oxygen_mean >= usualOxygen ? 'higher' : 'lower';
  return `Night-time blood oxygen was ${fixed1(hour.oxygen_mean)}% on average, ` +
    `${word} than usual for this person (usual: ${fixed1(usualOxygen)}%).${end}`;
}

// Putting it together --------------------------------------------
// Checks every night hour that comes after each patient's learning period.
// Returns [{ patient_id, hour: Date, reason: string | null }], oldest first per patient.
export function checkAll(readings) {
  return checkHours(summarise(readings));
}

// The same as checkAll(), starting from hours that are already summed up
// (the result of summarise() or summariseHourlyRows()).
export function checkHours(hours) {
  const results = [];
  const patients = [...new Set(hours.map((h) => h.patient_id))].sort(compare);
  for (const patientId of patients) {
    const mine = hours.filter((h) => h.patient_id === patientId);
    const { learning, toCheck } = splitLearning(mine);
    if (learning.length === 0) continue;
    const usual = usualValues(learning);
    for (const hour of toCheck) {
      const unusual = simpleSaysUnusual(usual, hour) && hasRealChange(usual, hour);
      results.push({
        patient_id: patientId,
        hour: hour.hour,
        reason: unusual ? buildReason(usual, hour) : null,
      });
    }
  }
  return results;
}

// The personal check result that counts at this moment: the last checked hour that has already
// ended. It stays until the next checked hour ends. Results of ONE patient, as from checkHours().
// Returns the reason text, or null if that hour was normal (or nothing was checked yet).
export function personalReasonAt(results, now = new Date()) {
  const ended = results.filter((r) => r.hour.getTime() + HOUR <= now.getTime());
  return ended.length > 0 ? ended.at(-1).reason : null;
}
