"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Activity,
  ArrowLeft,
  Droplets,
  Heart,
  Thermometer,
  Trash2,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Patient, VitalHistoryPoint } from "@/types/medical";
import { getReadings } from "@/services/patientServices";
import { BodySymptomMap } from "@/components/BodySymptomMap";
import { calculateAge } from "@/utils/birthDate";

interface PatientDetailViewProps {
  patient: Patient;
  onBack: () => void;
}

interface VitalChartProps {
  accent: string;
  axisLabels: [string, string, string];
  history: VitalHistoryPoint[];
  icon: "heart" | "oxygen" | "temperature";
  max: number;
  min: number;
  normalRange: string;
  title: string;
  unit: string;
  value: number | null;
}

interface SavedClinicalNote {
  recordedAt: string;
  text: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function isSavedClinicalNote(value: unknown): value is SavedClinicalNote {
  return (
    isRecord(value) &&
    typeof value.text === "string" &&
    typeof value.recordedAt === "string" &&
    Number.isFinite(Date.parse(value.recordedAt))
  );
}

interface ClinicalNotesState {
  error: string;
  notes: SavedClinicalNote[];
}

const STORAGE_READ_ERROR = "\u0000storage-read-error";
const clinicalNoteListeners = new Map<string, Set<() => void>>();

function getClinicalNotesSnapshot(storageKey: string): string {
  try {
    return window.localStorage.getItem(storageKey) ?? "";
  } catch {
    return STORAGE_READ_ERROR;
  }
}

function getServerClinicalNotesSnapshot(): null {
  return null;
}

function subscribeToClinicalNotes(
  storageKey: string,
  listener: () => void,
): () => void {
  const listeners =
    clinicalNoteListeners.get(storageKey) ?? new Set<() => void>();
  listeners.add(listener);
  clinicalNoteListeners.set(storageKey, listeners);

  const handleStorage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) {
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
    if (listeners.size === 0) {
      clinicalNoteListeners.delete(storageKey);
    }
  };
}

function notifyClinicalNotesChanged(storageKey: string): void {
  clinicalNoteListeners.get(storageKey)?.forEach((listener) => listener());
}

function readSavedClinicalNotes(storageValue: string | null): ClinicalNotesState {
  if (storageValue === null || storageValue === "") {
    return { error: "", notes: [] };
  }
  if (storageValue === STORAGE_READ_ERROR) {
    return {
      error:
        "Saved notes could not be loaded from this browser. Check browser storage and reopen this patient.",
      notes: [],
    };
  }

  try {
    const parsedValue: unknown = JSON.parse(storageValue);
    if (
      !isUnknownArray(parsedValue) ||
      !parsedValue.every(isSavedClinicalNote)
    ) {
      return {
        error: "Saved clinical notes have an invalid format.",
        notes: [],
      };
    }

    return { error: "", notes: parsedValue };
  } catch {
    return {
      error: "Saved clinical notes could not be read because their data is invalid.",
      notes: [],
    };
  }
}

const vitalIcons = {
  heart: Heart,
  oxygen: Droplets,
  temperature: Thermometer,
};

const vitalStyles = {
  heart: {
    badge: "bg-rose-100 text-rose-600",
    cardAccent: "border-t-rose-400",
    range: "border-rose-200 bg-rose-50 text-rose-800",
  },
  oxygen: {
    badge: "bg-sky-100 text-sky-600",
    cardAccent: "border-t-sky-400",
    range: "border-sky-200 bg-sky-50 text-sky-800",
  },
  temperature: {
    badge: "bg-amber-100 text-amber-600",
    cardAccent: "border-t-amber-400",
    range: "border-amber-200 bg-amber-50 text-amber-800",
  },
} satisfies Record<
  VitalChartProps["icon"],
  { badge: string; cardAccent: string; range: string }
>;

function formatVital(value: number | null, icon: VitalChartProps["icon"]): string {
  if (value === null) {
    return "—";
  }
  return icon === "temperature" ? value.toFixed(1) : String(Math.round(value));
}

type Reading = Awaited<ReturnType<typeof getReadings>>[number];
const CHART_STEP_MS = 5 * 60 * 1000;

// One chart point per 5 minutes: the last value measured in that period.
function toHistory(
  readings: Reading[],
  column: "heart_rate" | "blood_oxygen" | "temperature",
): VitalHistoryPoint[] {
  const points = new Map<number, VitalHistoryPoint>();
  for (const reading of readings) {
    const value = reading[column];
    if (value === null) {
      continue;
    }
    const time = Date.parse(reading.measured_at);
    const step = Math.floor(time / CHART_STEP_MS);
    const label = new Date(step * CHART_STEP_MS).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    points.set(step, { label, value });
  }
  return [...points.values()];
}

export function PatientDetailView({
  patient,
  onBack,
}: PatientDetailViewProps) {
  const [readings, setReadings] = useState<Reading[]>([]);
  const [clinicalNote, setClinicalNote] = useState("");

  // Readings of the last 30 minutes for the trend charts, refreshed like the dashboard.
  useEffect(() => {
    const load = () => getReadings(patient.id).then(setReadings).catch(() => {});
    const firstLoad = window.setTimeout(load, 0);
    const timerId = window.setInterval(load, 5000);
    return () => {
      window.clearTimeout(firstLoad);
      window.clearInterval(timerId);
    };
  }, [patient.id]);
  const [noteFeedback, setNoteFeedback] = useState("");
  const notesStorageKey = `carefirst-patient-notes:${patient.id}`;
  const subscribe = useCallback(
    (listener: () => void) =>
      subscribeToClinicalNotes(notesStorageKey, listener),
    [notesStorageKey],
  );
  const getSnapshot = useCallback(
    () => getClinicalNotesSnapshot(notesStorageKey),
    [notesStorageKey],
  );
  const serializedNotes = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerClinicalNotesSnapshot,
  );
  const { error: notesLoadError, notes: savedNotes } = useMemo(
    () => readSavedClinicalNotes(serializedNotes),
    [serializedNotes],
  );
  const notesLoaded = serializedNotes !== null;

  function saveClinicalNote() {
    const text = clinicalNote.trim();
    if (!text || !notesLoaded || notesLoadError) {
      return;
    }

    const note: SavedClinicalNote = {
      text,
      recordedAt: new Date().toISOString(),
    };
    const updatedNotes = [note, ...savedNotes];

    try {
      window.localStorage.setItem(
        notesStorageKey,
        JSON.stringify(updatedNotes),
      );
    } catch {
      setNoteFeedback(
        "The note could not be saved. Check browser storage and try again.",
      );
      return;
    }

    notifyClinicalNotesChanged(notesStorageKey);
    setClinicalNote("");
    setNoteFeedback("Note saved");
  }

  function deleteClinicalNote(noteIndex: number) {
    if (!notesLoaded || notesLoadError) {
      return;
    }

    const updatedNotes = savedNotes.filter((_, index) => index !== noteIndex);
    try {
      window.localStorage.setItem(
        notesStorageKey,
        JSON.stringify(updatedNotes),
      );
    } catch {
      setNoteFeedback(
        "The note could not be deleted. Check browser storage and try again.",
      );
      return;
    }

    notifyClinicalNotesChanged(notesStorageKey);
    setNoteFeedback("Note deleted");
  }

  const heartRateHistory = toHistory(readings, "heart_rate");
  const oxygenHistory = toHistory(readings, "blood_oxygen");
  const temperatureHistory = toHistory(readings, "temperature");

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <button
            className="inline-flex items-center gap-2 rounded-lg py-2 text-sm font-semibold text-teal-800 transition-colors hover:text-teal-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            onClick={onBack}
            type="button"
          >
            <ArrowLeft aria-hidden="true" size={17} />
            Back to Live Triage
          </button>
        </header>

        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-teal-800">
            Patient record
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {patient.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review patient information, recent vitals, and reported concern.
          </p>
          <p className="mt-1 text-xs font-medium text-amber-800">
          
          </p>
        </div>

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <section
            aria-labelledby="patient-info-title"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-4"
          >
            <div className="mb-5">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-teal-800">
                Patient profile
              </p>
              <h2
                className="mt-1 text-lg font-bold text-slate-900"
                id="patient-info-title"
              >
                Patient information
              </h2>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
              <PatientField className="col-span-2" label="Patient name">
                {patient.name}
              </PatientField>
              <PatientField className="col-span-2" label="Patient ID">
                <span className="font-mono">{patient.id}</span>
              </PatientField>
              <PatientField className="col-span-2" label="Bracelet ID">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono">{patient.braceletId}</span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${
                      patient.isConnected
                        ? "bg-emerald-50 text-emerald-800"
                        : "bg-red-50 text-red-800"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        patient.isConnected ? "bg-emerald-600" : "bg-red-600"
                      }`}
                    />
                    {patient.isConnected ? "Connected" : "Disconnected"}
                  </span>
                </span>
              </PatientField>
              <PatientField label="Age">
                {`${calculateAge(patient.birthDate)} years`}
              </PatientField>
              <PatientField label="Gender">
                {patient.gender ?? "Not provided"}
              </PatientField>
              <PatientField label="Height">{`${patient.heightCm} cm`}</PatientField>
              <PatientField label="Weight">{`${patient.weightKg} kg`}</PatientField>
              <PatientField className="col-span-2" label="Location">
                {patient.location}
              </PatientField>
            </dl>

            <div className="mt-6 border-t border-slate-200 pt-5">
              <label
                className="block text-sm font-bold text-slate-900"
                htmlFor="clinical-note"
              >
                Clinical note
              </label>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Quick observation notes for this demo session.
              </p>
              {/* TODO: Sync browser-stored notes with PATCH /api/patients/:id/notes. */}
              <textarea
                className="mt-3 min-h-32 w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-500 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                id="clinical-note"
                onChange={(event) => {
                  setClinicalNote(event.target.value);
                  setNoteFeedback("");
                }}
                onKeyDown={(event) => {
                  if (
                    (event.ctrlKey || event.metaKey) &&
                    event.key === "Enter"
                  ) {
                    event.preventDefault();
                    saveClinicalNote();
                  }
                }}
                placeholder="Add a brief observation..."
                value={clinicalNote}
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p aria-live="polite" className="text-sm text-emerald-800">
                  {noteFeedback}
                </p>
                <button
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={
                    !clinicalNote.trim() ||
                    !notesLoaded ||
                    Boolean(notesLoadError)
                  }
                  onClick={saveClinicalNote}
                  type="button"
                >
                  Save Note
                </button>
              </div>
              {notesLoadError && (
                <p className="mt-2 text-sm text-red-700" role="alert">
                  {notesLoadError}
                </p>
              )}
              {savedNotes.length > 0 && (
                <ul
                  aria-label="Saved clinical notes"
                  className="mt-4 space-y-3"
                >
                  {savedNotes.map((note, index) => (
                    <li
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3"
                      key={`${note.recordedAt}-${index}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                            {note.text}
                          </p>
                          <time
                            className="mt-2 block text-xs text-slate-500"
                            dateTime={note.recordedAt}
                          >
                            {new Date(note.recordedAt).toLocaleString()}
                          </time>
                        </div>
                        <button
                          aria-label="Delete note"
                          className="shrink-0 rounded px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                          onClick={() => deleteClinicalNote(index)}
                          type="button"
                        >
                          <Trash2 aria-hidden="true" size={15} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <div className="space-y-5 lg:col-span-8">
            <section aria-label="Recent vital-sign charts">
              <div className="mb-3">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-teal-800">
                  Recent readings
                </p>
                <h2 className="mt-1 text-lg font-bold text-slate-900">
                  Vital signs
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <VitalChart
                  accent="#e11d48"
                  axisLabels={["160", "120", "80"]}
                  history={heartRateHistory}
                  icon="heart"
                  max={160}
                  min={80}
                  normalRange="Typical: 60–100 BPM"
                  title="Heart rate"
                  unit="BPM"
                  value={patient.vitals.heartRate}
                />
                <VitalChart
                  accent="#0284c7"
                  axisLabels={["100%", "92.5%", "85%"]}
                  history={oxygenHistory}
                  icon="oxygen"
                  max={100}
                  min={85}
                  normalRange="Target: 95–100%"
                  title="Blood oxygen (SpO₂)"
                  unit="%"
                  value={patient.vitals.spo2}
                />
                <VitalChart
                  accent="#d97706"
                  axisLabels={["38°", "34°", "30°"]}
                  history={temperatureHistory}
                  icon="temperature"
                  max={38}
                  min={30}
                  normalRange="Wrist skin, not core temperature"
                  title="Skin temperature"
                  unit="°C"
                  value={patient.vitals.temperatureC}
                />
              </div>
            </section>

            <BodySymptomMap
              primaryConcern={patient.primaryConcern}
              urgencyLevel={patient.urgencyLevel}
            />
          </div>
        </div>
      </div>
    </main>
  );
}

interface PatientFieldProps {
  children: ReactNode;
  className?: string;
  label: string;
}

function PatientField({ children, className = "", label }: PatientFieldProps) {
  return (
    <div className={className}>
      <dt className="text-xs font-semibold text-slate-600">{label}</dt>
      <dd className="mt-1 text-sm font-semibold text-slate-900">{children}</dd>
    </div>
  );
}

function VitalChart({
  accent,
  axisLabels,
  history,
  icon,
  max,
  min,
  normalRange,
  title,
  unit,
  value,
}: VitalChartProps) {
  const Icon = vitalIcons[icon];
  const styles = vitalStyles[icon];
  const [hoveredPointIndex, setHoveredPointIndex] = useState<number | null>(
    null,
  );
  const chartLeft = 43;
  const chartRight = 306;
  const chartTop = 12;
  const chartBottom = 112;
  const chartHeight = chartBottom - chartTop;
  const step = history.length > 1 ? (chartRight - chartLeft) / (history.length - 1) : 0;
  const points = history.map((point, index) => {
    const boundedValue = Math.min(max, Math.max(min, point.value));
    const x = chartLeft + step * index;
    const y = chartBottom - ((boundedValue - min) / (max - min)) * chartHeight;
    return { ...point, x, y };
  });
  const linePoints = points.map((point) => `${point.x},${point.y}`).join(" ");
  const hoveredPoint =
    hoveredPointIndex === null ? null : points[hoveredPointIndex];

  return (
    <article
      className={`min-w-0 rounded-xl border border-slate-200 border-t-2 ${styles.cardAccent} bg-white p-4 shadow-sm transition-shadow duration-200 hover:shadow-md`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${styles.badge}`}
          >
            <Icon
              aria-hidden="true"
              className={icon === "heart" ? "animate-pulse" : undefined}
              fill={icon === "heart" ? "currentColor" : "none"}
              size={17}
            />
          </span>
          <h3 className="text-sm font-bold leading-tight text-slate-900">
            {title}
          </h3>
        </div>
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="text-2xl font-bold tabular-nums text-slate-950">
          {formatVital(value, icon)}
        </span>
        <span className="text-xs font-semibold text-slate-600">{unit}</span>
      </div>
      <span
        className={`mt-2 inline-flex max-w-full rounded-full border px-2.5 py-1 text-[10px] font-semibold leading-tight ${styles.range}`}
      >
        {normalRange}
      </span>

      <div className="relative mt-2">
        <svg
          aria-label={`${title} trend chart, from ${history[0]?.label ?? "no data"} to ${history[history.length - 1]?.label ?? "no data"}`}
          className="block h-auto w-full overflow-visible"
          role="img"
          viewBox="0 0 320 150"
        >
          <defs>
            <linearGradient
              id={`vital-area-${icon}`}
              x1="0"
              x2="0"
              y1="0"
              y2="1"
            >
              <stop offset="0%" stopColor={accent} stopOpacity="0.24" />
              <stop offset="100%" stopColor={accent} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((fraction, index) => {
            const y = chartTop + chartHeight * fraction;
            return (
              <g key={fraction}>
                <line
                  stroke="#e2e8f0"
                  strokeDasharray={index === 2 ? undefined : "3 4"}
                  x1={chartLeft}
                  x2={chartRight}
                  y1={y}
                  y2={y}
                />
                <text
                  fill="#52616d"
                  fontSize="9"
                  textAnchor="end"
                  x={chartLeft - 6}
                  y={y + 3}
                >
                  {axisLabels[index]}
                </text>
              </g>
            );
          })}
          <polygon
            fill={`url(#vital-area-${icon})`}
            points={`${chartLeft},${chartBottom} ${linePoints} ${chartRight},${chartBottom}`}
          />
          <polyline
            fill="none"
            points={linePoints}
            stroke={accent}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.5"
          />
          {points.map((point, index) => {
            const isHovered = hoveredPointIndex === index;
            const pointLabel = `${point.label} — ${formatVital(point.value, icon)} ${unit}`;
            return (
              <circle
                aria-label={pointLabel}
                cx={point.x}
                cy={point.y}
                fill={isHovered ? accent : "white"}
                key={point.label}
                onBlur={() => setHoveredPointIndex(null)}
                onFocus={() => setHoveredPointIndex(index)}
                onMouseEnter={() => setHoveredPointIndex(index)}
                onMouseLeave={() => setHoveredPointIndex(null)}
                r={isHovered ? "5" : "3.5"}
                role="img"
                stroke={accent}
                strokeWidth="2"
                tabIndex={0}
              >
                <title>{pointLabel}</title>
              </circle>
            );
          })}
          {points.map((point) => (
            <text
              fill="#52616d"
              fontSize="9"
              key={`${point.label}-time`}
              textAnchor="middle"
              x={point.x}
              y="133"
            >
              {point.label}
            </text>
          ))}
        </svg>
        {hoveredPoint && (
          <span
            className="pointer-events-none absolute z-10 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white shadow-md"
            style={{
              left: `${(hoveredPoint.x / 320) * 100}%`,
              top: `${(hoveredPoint.y / 150) * 100}%`,
              transform: "translate(-50%, calc(-100% - 8px))",
            }}
          >
            {hoveredPoint.label} — {formatVital(hoveredPoint.value, icon)} {unit}
          </span>
        )}
      </div>
    </article>
  );
}
