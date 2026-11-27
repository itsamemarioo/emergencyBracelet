import { MOCK_PATIENTS } from "@/data/mockData";
import type { Patient } from "@/types/medical";
import { calculateUrgencyScore } from "@/utils/triageEngine";

// TODO(backend): Replace the in-memory data source with a typed API request.
export function getPatients(): Patient[] {
  return MOCK_PATIENTS.map((patient) => ({
    ...patient,
    ...calculateUrgencyScore(patient.vitals),
  })).sort(
    (first, second) =>
      second.urgencyScore - first.urgencyScore ||
      first.id.localeCompare(second.id),
  );
}
