export type UrgencyLevel = "critical" | "warning" | "stable";
export type PatientLocation = "Zone A" | "Zone B" | "Zone C" | "Zone D";

export interface Vitals {
  heartRate: number;
  spo2: number;
  temperatureC: number;
}

export interface TriageResult {
  urgencyScore: number;
  urgencyLevel: UrgencyLevel;
}

export interface Patient {
  id: string;
  displayName: string;
  location: PatientLocation;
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
