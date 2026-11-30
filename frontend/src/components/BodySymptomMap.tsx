import { useId } from "react";
import { TriangleAlert } from "lucide-react";
import Image from "next/image";
import type { UrgencyLevel } from "@/types/medical";

export type BodyZone = "head" | "chest" | "abdomen" | "limb" | "systemic";

interface BodySymptomMapProps {
  primaryConcern: string;
  urgencyLevel: UrgencyLevel;
}

interface SymptomRegion {
  calloutX: number;
  calloutY: number;
  centerX: number;
  centerY: number;
  label: string;
  radiusX: number;
  radiusY: number;
}

interface UrgencyStyle {
  badge: string;
  label: string;
}

const urgencyStyles: Record<UrgencyLevel, UrgencyStyle> = {
  critical: {
    badge: "border-rose-200 bg-rose-50 text-rose-800",
    label: "CRITICAL",
  },
  warning: {
    badge: "border-amber-200 bg-amber-50 text-amber-800",
    label: "WARNING",
  },
  stable: {
    badge: "border-emerald-200 bg-emerald-50 text-emerald-800",
    label: "STABLE",
  },
};

function getWords(primaryConcern: string): Set<string> {
  return new Set(primaryConcern.toLowerCase().match(/[a-z]+/g) ?? []);
}

function hasAnyWord(words: Set<string>, candidates: readonly string[]): boolean {
  return candidates.some((word) => words.has(word));
}

export function mapPrimaryConcernToZone(primaryConcern: string): BodyZone {
  const words = getWords(primaryConcern);

  if (
    hasAnyWord(words, [
      "breath",
      "breathing",
      "chest",
      "heart",
      "cardiac",
      "cough",
      "respiratory",
    ])
  ) {
    return "chest";
  }

  if (
    hasAnyWord(words, [
      "head",
      "headache",
      "migraine",
      "dizzy",
      "dizziness",
      "fever",
      "neurological",
    ])
  ) {
    return "head";
  }

  if (
    hasAnyWord(words, [
      "abdomen",
      "abdominal",
      "stomach",
      "dehydration",
      "nausea",
    ])
  ) {
    return "abdomen";
  }

  if (
    hasAnyWord(words, [
      "arm",
      "arms",
      "hand",
      "hands",
      "shoulder",
      "shoulders",
      "leg",
      "legs",
      "wound",
      "wounds",
      "joint",
      "joints",
      "fracture",
      "knee",
      "ankle",
      "foot",
    ])
  ) {
    return "limb";
  }

  return "systemic";
}

function getSymptomRegion(zone: BodyZone, primaryConcern: string): SymptomRegion {
  const words = getWords(primaryConcern);

  if (zone === "head") {
    return {
      calloutX: 58,
      calloutY: 12,
      centerX: 44,
      centerY: 13,
      label: "Head",
      radiusX: 7,
      radiusY: 5,
    };
  }

  if (zone === "chest") {
    return {
      calloutX: 58,
      calloutY: 27,
      centerX: 39,
      centerY: 28,
      label: "Chest",
      radiusX: 10,
      radiusY: 8,
    };
  }

  if (zone === "abdomen") {
    return {
      calloutX: 58,
      calloutY: 42,
      centerX: 40,
      centerY: 42,
      label: "Abdomen",
      radiusX: 8,
      radiusY: 10,
    };
  }

  if (
    zone === "limb" &&
    hasAnyWord(words, ["arm", "arms", "hand", "hands", "shoulder", "shoulders"])
  ) {
    return {
      calloutX: 58,
      calloutY: 54,
      centerX: 30,
      centerY: 54,
      label: "Arm",
      radiusX: 7,
      radiusY: 12,
    };
  }

  if (zone === "limb") {
    return {
      calloutX: 58,
      calloutY: 72,
      centerX: 41,
      centerY: 73,
      label: "Leg",
      radiusX: 8,
      radiusY: 13,
    };
  }

  return {
    calloutX: 58,
    calloutY: 42,
    centerX: 40,
    centerY: 42,
    label: "Torso",
    radiusX: 10,
    radiusY: 17,
  };
}

export function BodySymptomMap({
  primaryConcern,
  urgencyLevel,
}: BodySymptomMapProps) {
  const zone = mapPrimaryConcernToZone(primaryConcern);
  const region = getSymptomRegion(zone, primaryConcern);
  const urgency = urgencyStyles[urgencyLevel];
  const instanceId = useId().replace(/:/g, "");
  const gradientId = `${instanceId}-symptom-region-glow`;
  const glowId = `${instanceId}-symptom-region-blur`;

  return (
    <section
      aria-labelledby="body-map-title"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <header className="mb-1">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-teal-800">
          Clinical overview
        </p>
        <h2
          className="mt-1 text-lg font-bold tracking-tight text-slate-900"
          id="body-map-title"
        >
          Symptom location
        </h2>
      </header>

      <div className="mt-1 flex justify-center bg-white">
        <div
          className="relative mx-auto"
          style={{
            aspectRatio: "1792 / 2400",
            width: "min(100%, 20rem, 42.4vh)",
          }}
        >
          <Image
            alt="Anatomical illustration of a human body"
            className="object-contain mix-blend-multiply"
            fill
            priority
            src="/images/body-anatomy.png"
            sizes="(max-width: 640px) 100vw, 320px"
          />
          <svg
            aria-hidden="true"
            className="absolute inset-0 h-full w-full overflow-visible"
            preserveAspectRatio="none"
            viewBox="0 0 100 100"
          >
            <defs>
              <radialGradient id={gradientId}>
                <stop offset="0%" stopColor="#ef4444" stopOpacity="0.56" />
                <stop offset="58%" stopColor="#ef4444" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#ef4444" stopOpacity="0.04" />
              </radialGradient>
              <filter
                height="180%"
                id={glowId}
                width="180%"
                x="-40%"
                y="-40%"
              >
                <feGaussianBlur stdDeviation="1.4" />
              </filter>
            </defs>
            <ellipse
              className="animate-ping"
              cx={region.centerX}
              cy={region.centerY}
              fill="none"
              rx={region.radiusX * 1.08}
              ry={region.radiusY * 1.08}
              stroke="#dc2626"
              strokeOpacity="0.58"
              strokeWidth="0.9"
              style={{ transformBox: "fill-box", transformOrigin: "center" }}
            />
            <ellipse
              className="animate-pulse"
              cx={region.centerX}
              cy={region.centerY}
              fill={`url(#${gradientId})`}
              filter={`url(#${glowId})`}
              rx={region.radiusX}
              ry={region.radiusY}
              style={{ mixBlendMode: "multiply" }}
            />
            <path
              d={`M ${region.centerX + region.radiusX * 0.75} ${region.centerY} L ${region.calloutX} ${region.calloutY}`}
              fill="none"
              opacity="0.34"
              stroke="#475569"
              strokeLinecap="round"
              strokeWidth="0.7"
            />
            <path
              d={`M ${region.centerX + region.radiusX * 0.75} ${region.centerY} L ${region.calloutX} ${region.calloutY}`}
              fill="none"
              stroke="#ffffff"
              strokeLinecap="round"
              strokeWidth="0.35"
            />
          </svg>
          <div
            className="absolute z-20 rounded-xl border border-white/80 bg-white/90 p-2.5 shadow-lg backdrop-blur-sm sm:p-3"
            role="status"
            style={{
              left: `${region.calloutX}%`,
              top: `${region.calloutY}%`,
              transform: "translateY(-50%)",
              width: "40%",
            }}
          >
            <div className="flex items-start justify-between gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                {region.label}
              </span>
              <span
                className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-bold ${urgency.badge}`}
              >
                {urgency.label}
              </span>
            </div>
            <p className="mt-1 flex items-start gap-1.5 text-xs leading-snug">
              <TriangleAlert
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-red-600"
                size={14}
              />
              <span className="min-w-0">
                <span className="font-semibold text-slate-800">
                  Primary Concern:{" "}
                </span>
                <span className="font-normal text-slate-600">
                  {primaryConcern || "Not recorded"}
                </span>
              </span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
