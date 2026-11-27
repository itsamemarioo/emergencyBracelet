import type { TriageResult, UrgencyLevel, Vitals } from "@/types/medical";

type VitalName = keyof Vitals;

const VITAL_THRESHOLDS: Record<
  VitalName,
  { critical: (value: number) => boolean; warning: (value: number) => boolean }
> = {
  heartRate: {
    critical: (value) => value < 40 || value > 130,
    warning: (value) => value < 50 || value > 110,
  },
  spo2: {
    critical: (value) => value < 90,
    warning: (value) => value < 94,
  },
  temperatureC: {
    critical: (value) => value < 35 || value >= 40,
    warning: (value) => value < 36 || value >= 38,
  },
};

const SCORE_POINTS: Record<VitalName, Record<UrgencyLevel, number>> = {
  heartRate: { critical: 40, warning: 20, stable: 0 },
  spo2: { critical: 50, warning: 30, stable: 0 },
  temperatureC: { critical: 40, warning: 20, stable: 0 },
};

function validateVital(name: VitalName, value: number): void {
  const limits: Record<VitalName, [number, number]> = {
    heartRate: [0, 300],
    spo2: [0, 100],
    temperatureC: [25, 45],
  };
  const [minimum, maximum] = limits[name];

  if (!Number.isFinite(value) || value < minimum || value > maximum) {
    throw new RangeError(`${name} must be a finite value between ${minimum} and ${maximum}.`);
  }
}

/**
 * Classifies one adult vital sign using the phase-one prototype thresholds.
 * These values are illustrative only and must be reviewed by clinical staff.
 */
export function getVitalUrgency(name: VitalName, value: number): UrgencyLevel {
  validateVital(name, value);

  if (VITAL_THRESHOLDS[name].critical(value)) {
    return "critical";
  }

  if (VITAL_THRESHOLDS[name].warning(value)) {
    return "warning";
  }

  return "stable";
}

/**
 * Gives each vital sign a small severity weight and returns a capped score.
 * A single critical vital makes the overall level critical; otherwise any
 * warning vital makes it warning. This demo score is not a clinical protocol.
 */
export function calculateUrgencyScore(vitals: Vitals): TriageResult {
  const vitalNames: VitalName[] = ["heartRate", "spo2", "temperatureC"];

  const vitalLevels = vitalNames.map((name) => {
    const level = getVitalUrgency(name, vitals[name]);
    return { name, level };
  });

  const urgencyScore = Math.min(
    100,
    vitalLevels.reduce(
      (total, vital) => total + SCORE_POINTS[vital.name][vital.level],
      0,
    ),
  );

  const urgencyLevel: UrgencyLevel = vitalLevels.some(
    (vital) => vital.level === "critical",
  )
    ? "critical"
    : vitalLevels.some((vital) => vital.level === "warning")
      ? "warning"
      : "stable";

  return { urgencyScore, urgencyLevel };
}
