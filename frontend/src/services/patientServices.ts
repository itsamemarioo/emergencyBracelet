import { MOCK_PATIENTS } from "@/data/mockData";
import type { NewPatientData, Patient } from "@/types/medical";
import { calculateUrgencyScore } from "@/utils/triageEngine";

function scoreAndSortPatients(
  patients: readonly Omit<Patient, "urgencyScore" | "urgencyLevel">[],
): Patient[] {
  return patients
    .map((patient) => ({
      ...patient,
      ...calculateUrgencyScore(patient.vitals),
    }))
    .sort(
      (first, second) =>
        second.urgencyScore - first.urgencyScore ||
        first.id.localeCompare(second.id),
    );
}

// TODO: Replace this in-memory source with patients returned by the backend API.
export function getPatients(registeredPatients: readonly Patient[] = []): Patient[] {
  return scoreAndSortPatients([...MOCK_PATIENTS, ...registeredPatients]);
}

function getNextPatientId(patients: readonly Patient[]): string {
  const highestPatientNumber = patients.reduce((highest, patient) => {
    const match = /(\d+)$/.exec(patient.id);
    if (!match) {
      return highest;
    }

    const patientNumber = Number(match[1]);
    return Number.isSafeInteger(patientNumber)
      ? Math.max(highest, patientNumber)
      : highest;
  }, 0);

  return (highestPatientNumber + 1).toString().padStart(3, "0");
}

// TODO: Replace this frontend registration and score calculation with POST /api/patients.
export function registerPatient(
  newPatientData: NewPatientData,
  currentPatients: readonly Patient[],
): Patient[] {
  const normalizedBraceletId = newPatientData.braceletId.trim().toLowerCase();
  const braceletAlreadyAssigned = currentPatients.some(
    (patient) => patient.braceletId.trim().toLowerCase() === normalizedBraceletId,
  );

  if (braceletAlreadyAssigned) {
    throw new Error("That bracelet ID is already assigned to a patient.");
  }

  // TODO: Replace these demo-only baseline readings and connection status with live bracelet data.
  const vitals = { heartRate: 78, spo2: 98, temperatureC: 36.8 };
  const registeredPatient: Omit<Patient, "urgencyScore" | "urgencyLevel"> = {
    ...newPatientData,
    id: getNextPatientId(currentPatients),
    braceletId: newPatientData.braceletId.trim(),
    displayName: newPatientData.name,
    location: newPatientData.campZone,
    primaryConcern: "New arrival — initial assessment",
    arrivalTime: new Date().toISOString(),
    vitals,
    isConnected: true,
  };

  return scoreAndSortPatients([...currentPatients, registeredPatient]);
}
