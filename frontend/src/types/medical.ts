export type UrgencyLevel = "critical" | "warning" | "stable";
export type Gender = "Female" | "Male" | "Other";

// null = the bracelet sent no value (or there is no reading yet).
export interface Vitals {
  heartRate: number | null;
  spo2: number | null;
  temperatureC: number | null;
}

export interface NewPatientData {
  name: string;
  birthDate: string;
  heightCm: number;
  weightKg: number;
  gender: Gender | null;
  braceletId: string;
  location: string;
}

export interface Patient {
  id: string;
  name: string;
  birthDate: string;
  heightCm: number;
  weightKg: number;
  gender: Gender | null;
  braceletId: string;
  location: string;
  isConnected: boolean;
  displayName: string;
  primaryConcern: string;
  arrivalTime: string;
  vitals: Vitals;
  // Decided by the backend (green / yellow / red), see backend/src/triage.js.
  urgencyLevel: UrgencyLevel;
}

export interface VitalHistoryPoint {
  label: string;
  value: number;
}

export interface StaffAccount {
  name: string;
  email: string;
  password: string;
  role: string;
}
