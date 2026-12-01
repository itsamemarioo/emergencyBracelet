export type UrgencyLevel = "critical" | "warning" | "stable";
export type Gender = "Female" | "Male" | "Other";

export interface Vitals {
  heartRate: number;
  spo2: number;
  temperatureC: number;
}

export interface TriageResult {
  urgencyScore: number;
  urgencyLevel: UrgencyLevel;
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
  urgencyScore: number;
  urgencyLevel: UrgencyLevel;
}

export interface StaffAccount {
  name: string;
  email: string;
  password: string;
  role: string;
}
