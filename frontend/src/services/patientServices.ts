// Talks to the wristband backend (backend/API.md). The backend decides each patient's
// status (green / yellow / red); the dashboard only shows it.
import type { NewPatientData, Patient, UrgencyLevel, Vitals } from "@/types/medical";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

// A bracelet that sent nothing for this long is shown as disconnected.
const CONNECTED_WITHIN_MS = 30 * 1000;

const LEVEL_BY_STATUS: Record<string, UrgencyLevel> = {
  red: "critical",
  yellow: "warning",
  green: "stable",
};
const LEVEL_ORDER: Record<UrgencyLevel, number> = { critical: 0, warning: 1, stable: 2 };

// Shape of one patient in GET /api/patients.
interface ApiPatient {
  patient_id: number;
  full_name: string;
  birth_date: string;
  height_cm: number;
  weight_kg: number;
  gender: Patient["gender"];
  location: string;
  notes: string | null;
  created_at: string;
  bracelet: { serial_number: string; last_seen_at: string | null } | null;
  current_status: "green" | "yellow" | "red" | null;
  status_reason: string | null;
  latest_reading: {
    heart_rate: number | null;
    blood_oxygen: number | null;
    temperature: number | null;
  } | null;
}

interface ApiReading {
  measured_at: string;
  heart_rate: number | null;
  blood_oxygen: number | null;
  temperature: number | null;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    throw new Error(`The backend at ${API_URL} cannot be reached. Is it running?`);
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error ?? `Backend error ${response.status}`);
  }
  return body as T;
}

function toPatient(p: ApiPatient): Patient {
  const lastSeen = p.bracelet?.last_seen_at ? Date.parse(p.bracelet.last_seen_at) : 0;
  const reading = p.latest_reading;
  const vitals: Vitals = {
    heartRate: reading?.heart_rate ?? null,
    spo2: reading?.blood_oxygen ?? null,
    temperatureC: reading?.temperature ?? null,
  };

  return {
    id: String(p.patient_id),
    name: p.full_name,
    displayName: p.full_name,
    birthDate: p.birth_date,
    heightCm: p.height_cm,
    weightKg: p.weight_kg,
    gender: p.gender,
    braceletId: p.bracelet?.serial_number ?? "—",
    location: p.location,
    isConnected: Date.now() - lastSeen < CONNECTED_WITHIN_MS,
    primaryConcern: p.status_reason ?? p.notes ?? "",
    arrivalTime: p.created_at,
    vitals,
    urgencyLevel: LEVEL_BY_STATUS[p.current_status ?? "green"],
  };
}

// Most urgent first, then by id.
export async function getPatients(): Promise<Patient[]> {
  const { patients } = await request<{ patients: ApiPatient[] }>("/patients");
  return patients
    .map(toPatient)
    .sort(
      (a, b) =>
        LEVEL_ORDER[a.urgencyLevel] - LEVEL_ORDER[b.urgencyLevel] ||
        Number(a.id) - Number(b.id),
    );
}

export async function registerPatient(data: NewPatientData): Promise<void> {
  await request("/patients", {
    method: "POST",
    body: JSON.stringify({
      full_name: data.name.trim(),
      birth_date: data.birthDate,
      height_cm: data.heightCm,
      weight_kg: data.weightKg,
      gender: data.gender,
      location: data.location.trim(),
      serial_number: data.braceletId.trim() || null,
    }),
  });
}

// Readings of the last `minutes` minutes, oldest first.
export async function getReadings(patientId: string, minutes = 30): Promise<ApiReading[]> {
  const from = new Date(Date.now() - minutes * 60 * 1000).toISOString();
  const { readings } = await request<{ readings: ApiReading[] }>(
    `/readings?patient_id=${patientId}&from=${encodeURIComponent(from)}`,
  );
  return readings;
}
