export type UrgencyLevel = "critical" | "warning" | "stable";
export type PatientLocation = "Zone A" | "Zone B" | "Zone C" | "Zone D";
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
  age: number;
  heightCm: number;
  weightKg: number;
  gender: Gender | null;
  campZone: PatientLocation;
  braceletId: string;
  shelterNumber: string;
}

export interface Patient {
  id: string;
  name: string;
  age: number;
  heightCm: number;
  weightKg: number;
  gender: Gender | null;
  campZone: PatientLocation;
  braceletId: string;
  shelterNumber: string;
  isConnected: boolean;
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
