import type { Patient, StaffAccount } from "@/types/medical";

// TODO(backend): Replace these fictional records with patients returned by the API.
export const MOCK_PATIENTS: Omit<
  Patient,
  "urgencyScore" | "urgencyLevel"
>[] = [
  {
    id: "CF-1042",
    displayName: "Amina K.",
    location: "Zone A",
    primaryConcern: "Difficulty breathing",
    arrivalTime: "08:42",
    vitals: { heartRate: 136, spo2: 87, temperatureC: 38.4 },
  },
  {
    id: "CF-1038",
    displayName: "Musa D.",
    location: "Zone B",
    primaryConcern: "Fever and weakness",
    arrivalTime: "08:35",
    vitals: { heartRate: 116, spo2: 93, temperatureC: 39.1 },
  },
  {
    id: "CF-1045",
    displayName: "Laila S.",
    location: "Zone C",
    primaryConcern: "Persistent cough",
    arrivalTime: "08:51",
    vitals: { heartRate: 88, spo2: 96, temperatureC: 37.4 },
  },
  {
    id: "CF-1031",
    displayName: "Samir H.",
    location: "Zone D",
    primaryConcern: "Dehydration",
    arrivalTime: "08:19",
    vitals: { heartRate: 112, spo2: 97, temperatureC: 37.2 },
  },
  {
    id: "CF-1040",
    displayName: "Nadia R.",
    location: "Zone A",
    primaryConcern: "Minor wound",
    arrivalTime: "08:39",
    vitals: { heartRate: 76, spo2: 98, temperatureC: 36.8 },
  },
];

// TODO(backend): Remove the demo credential and authenticate staff with a secure API.
export const ADMIN_ACCOUNTS: StaffAccount[] = [
  {
    name: "Rila Gt",
    email: "admin@carefirst.org",
    password: "Rilla2026",
    role: "Camp health administrator",
  },
];
