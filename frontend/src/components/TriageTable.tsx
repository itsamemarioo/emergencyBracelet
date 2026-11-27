import type { ReactNode } from "react";
import { getVitalUrgency } from "@/utils/triageEngine";
import type { Patient, UrgencyLevel } from "@/types/medical";

interface TriageTableProps {
  patients: Patient[];
}

const priorityLabels: Record<UrgencyLevel, string> = {
  critical: "Critical",
  warning: "Warning",
  stable: "Stable",
};

export function TriageTable({ patients }: TriageTableProps) {
  return (
    <div className="table-frame">
      <div className="table-scroll">
        <table className="triage-table">
          <caption className="sr-only">
            Sample patients ordered by urgency from highest to lowest
          </caption>
          <thead>
            <tr>
              <th scope="col">Patient ID</th>
              <th scope="col">Location</th>
              <th scope="col">Primary concern</th>
              <th scope="col">Heart rate</th>
              <th scope="col">SpO₂</th>
              <th scope="col">Temp °C</th>
              <th scope="col">Priority</th>
            </tr>
          </thead>
          <tbody>
            {patients.map((patient) => (
              <tr key={patient.id}>
                <td className="patient-cell">
                  <span className="patient-id">{patient.id}</span>
                </td>
                <td>{patient.location}</td>
                <td className="concern-cell" title={patient.primaryConcern}>
                  {patient.primaryConcern}
                </td>
                <td>
                  <VitalReading
                    label={`${patient.vitals.heartRate} beats per minute`}
                    name="heartRate"
                    value={patient.vitals.heartRate}
                  >
                    {patient.vitals.heartRate}
                  </VitalReading>
                </td>
                <td>
                  <VitalReading
                    label={`${patient.vitals.spo2} percent oxygen saturation`}
                    name="spo2"
                    value={patient.vitals.spo2}
                  >
                    {patient.vitals.spo2}%
                  </VitalReading>
                </td>
                <td>
                  <VitalReading
                    label={`${patient.vitals.temperatureC.toFixed(1)} degrees Celsius`}
                    name="temperatureC"
                    value={patient.vitals.temperatureC}
                  >
                    {patient.vitals.temperatureC.toFixed(1)}°
                  </VitalReading>
                </td>
                <td>
                  <span
                    className={`priority-badge priority-badge--${patient.urgencyLevel}`}
                  >
                    {priorityLabels[patient.urgencyLevel]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface VitalReadingProps {
  children: ReactNode;
  label: string;
  name: "heartRate" | "spo2" | "temperatureC";
  value: number;
}

function VitalReading({ children, label, name, value }: VitalReadingProps) {
  const level = getVitalUrgency(name, value);

  return (
    <span
      aria-label={label}
      className={`vital-reading vital-reading--${level}`}
      title={`${label} — ${priorityLabels[level]} range`}
    >
      {children}
    </span>
  );
}
