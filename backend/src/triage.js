// Triage: decides green / yellow / red for one patient from their recent readings.
// Ported from data_analysis/pipeline.py (the "safety rules"). TO CONFIRM = still TBD in the Design.

const MINUTE = 60 * 1000;

export const OXYGEN_RED = 92;     // 92% or lower = red (NHS England)
export const OXYGEN_YELLOW = 94;  // 93-94% = yellow (NHS England)
const OXYGEN_MINUTES = 5;         // TO CONFIRM
const HEART_MINUTES = 10;
const MAX_GAP = 1 * MINUTE;       // no reading for longer than this = the "in a row" count starts again

// Heart rate limits per age group. Children have a much higher normal heart rate than adults.
const AGE_GROUPS = [
  { from: 0, to: 11, group: 'child', low: 60, high: 180 },           // TO CONFIRM (paediatric source)
  { from: 12, to: 64, group: 'adult', low: 40, high: 100 },          // Design 4.2
  { from: 65, to: 200, group: 'older adult', low: 40, high: 100 },   // TO CONFIRM: same as adult for now
];

// Ordered from most to least serious; within one status the first rule's reason comes first.
const RULES = [
  {
    column: 'blood_oxygen', minutes: OXYGEN_MINUTES, status: 'red',
    breaks: (v) => v <= OXYGEN_RED,
    reason: (v, m) => `Blood oxygen ${v}% for ${m} minutes. Please check with a finger oximeter.`,
  },
  {
    column: 'heart_rate', minutes: HEART_MINUTES, status: 'red',
    breaks: (v, lim) => v < lim.low,
    reason: (v, m, lim) => `Heart rate critically low (${v} bpm) for ${m} minutes (limit for ${lim.group}: ${lim.low} bpm).`,
  },
  {
    column: 'heart_rate', minutes: HEART_MINUTES, status: 'red',
    breaks: (v, lim) => v > lim.high,
    reason: (v, m, lim) => `Heart rate critically high (${v} bpm) for ${m} minutes (limit for ${lim.group}: ${lim.high} bpm).`,
  },
  {
    column: 'blood_oxygen', minutes: OXYGEN_MINUTES, status: 'yellow',
    breaks: (v) => v > OXYGEN_RED && v <= OXYGEN_YELLOW,
    reason: (v, m) => `Potentially low blood oxygen (${v}%) for ${m} minutes. Please check with a finger oximeter.`,
  },
];

// The longest a rule needs to look back: route code fetches this many minutes of readings.
export const LOOKBACK_MINUTES = Math.max(...RULES.map((r) => r.minutes)) + 5;

export function ageOn(birthDate, now = new Date()) {
  const birth = new Date(`${birthDate}T00:00:00Z`);
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const hadBirthday =
    now.getUTCMonth() > birth.getUTCMonth() ||
    (now.getUTCMonth() === birth.getUTCMonth() && now.getUTCDate() >= birth.getUTCDate());
  return hadBirthday ? age : age - 1;
}

export function limitsFor(birthDate) {
  const age = birthDate ? ageOn(birthDate) : null;
  return AGE_GROUPS.find((g) => age !== null && age >= g.from && age <= g.to)
    ?? AGE_GROUPS.find((g) => g.group === 'adult'); // no birth date known: use adult limits
}

// How long (ms) the rule has been broken without interruption, ending at the newest reading.
// readings: oldest first, each { measured_at: Date, heart_rate, blood_oxygen }.
function brokenFor(rule, readings, limits) {
  let start = null;
  let previous = null;
  for (const r of readings) {
    const value = r[rule.column];
    const gap = previous && r.measured_at - previous.measured_at > MAX_GAP;
    if (value === null || !rule.breaks(value, limits) || gap) start = null;
    if (value !== null && rule.breaks(value, limits) && start === null) start = r.measured_at;
    previous = r;
  }
  return start === null ? 0 : readings.at(-1).measured_at - start;
}

// Returns { status, reason } for the patient. reason is null for green.
// personalReason (optional, from personalReasonAt() in simpleCheck.js): the night hour was
// unusual for this person. That makes the status yellow, but never red: the rules above decide that.
export function evaluateStatus(readings, birthDate, personalReason = null) {
  if (readings.length === 0) return { status: 'green', reason: null };
  const limits = limitsFor(birthDate);
  const newest = readings.at(-1);

  for (const status of ['red', 'yellow']) {
    const reasons = RULES
      .filter((rule) => rule.status === status)
      .map((rule) => ({ rule, duration: brokenFor(rule, readings, limits) }))
      .filter(({ rule, duration }) => duration >= rule.minutes * MINUTE)
      .map(({ rule, duration }) =>
        rule.reason(Math.round(newest[rule.column]), Math.round(duration / MINUTE), limits));
    if (status === 'yellow' && personalReason) reasons.push(personalReason);
    if (reasons.length > 0) return { status, reason: reasons.join(' ').slice(0, 255) };
  }
  return { status: 'green', reason: null };
}
