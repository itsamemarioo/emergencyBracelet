"use client";

import type { ReactNode } from "react";
import type { Patient, UrgencyLevel } from "@/types/medical";

interface TriageTableProps {
  onSelectPatient: (patientId: string) => void;
  patients: Patient[];
}

const priorityLabels: Record<UrgencyLevel, string> = {
  critical: "Critical",
  warning: "Warning",
  stable: "Stable",
};

export function TriageTable({
  onSelectPatient,
  patients,
}: TriageTableProps) {
  return (
    <div className="table-frame">
      <div className="table-scroll overflow-x-auto">
        <table className="triage-table">
          <caption className="sr-only">
            Patients ordered by urgency from highest to lowest
          </caption>
          <thead>
            <tr>
              <th scope="col">Patient</th>
              <th scope="col">Location</th>
              <th scope="col">Bracelet</th>
              <th scope="col">Primary concern</th>
              <th scope="col">Heart rate</th>
              <th scope="col">SpO₂</th>
              <th scope="col">Temp °C</th>
              <th scope="col">Priority</th>
            </tr>
          </thead>
          <tbody>
            {patients.map((patient) => (
              <tr
                className="hover:bg-teal-50/40 transition-colors"
                key={patient.id}
              >
                <td className="min-w-[110px] whitespace-nowrap">
                  <button
                    className="group text-left cursor-pointer focus:outline-none"
                    onClick={() => onSelectPatient(patient.id)}
                    type="button"
                  >
                    <span className="block font-semibold text-slate-900 group-hover:text-teal-700 transition-colors">
                      {patient.name}
                    </span>
                    <span className="mt-0.5 block">
                      <span className="text-xs font-mono text-slate-500">
                        {patient.id}
                      </span>
                      <span className="text-xs font-medium text-teal-700 group-hover:underline">
                        {" "}• View details →
                      </span>
                    </span>
                  </button>
                </td>
                <td className="min-w-[140px] whitespace-nowrap">
                  <span className="font-semibold text-slate-800">{patient.location}</span>
                </td>
                <td className="min-w-[140px]">
                  <span className="mb-2 block font-semibold text-slate-800">
                    {patient.braceletId}
                  </span>
                  <BraceletStatus connected={patient.isConnected} />
                </td>
                <td className="concern-cell" title={patient.primaryConcern}>
                  {patient.primaryConcern}
                </td>
                <td>
                  <VitalReading label="beats per minute" value={patient.vitals.heartRate}>
                    {formatValue(patient.vitals.heartRate)}
                  </VitalReading>
                </td>
                <td>
                  <VitalReading label="percent oxygen saturation" value={patient.vitals.spo2}>
                    {formatValue(patient.vitals.spo2, "%")}
                  </VitalReading>
                </td>
                <td>
                  <VitalReading label="degrees Celsius (skin)" value={patient.vitals.temperatureC}>
                    {formatValue(patient.vitals.temperatureC, "°", 1)}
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

function BraceletStatus({ connected }: { connected: boolean }) {
  const status = connected ? "Connected" : "Disconnected";

  return (
    <span
      aria-label={`Bracelet ${status.toLowerCase()}`}
      className={`bracelet-badge bracelet-badge--${connected ? "connected" : "disconnected"}`}
    >
      <span className="bracelet-status-dot" aria-hidden="true" />
      {status}
    </span>
  );
}

function formatValue(value: number | null, unit = "", decimals = 0): string {
  return value === null ? "—" : `${value.toFixed(decimals)}${unit}`;
}

interface VitalReadingProps {
  children: ReactNode;
  label: string;
  value: number | null;
}

// Only shows the value. Whether it is dangerous is decided by the backend (the priority column).
function VitalReading({ children, label, value }: VitalReadingProps) {
  const fullLabel = value === null ? `No ${label} reading` : `${value} ${label}`;

  return (
    <span aria-label={fullLabel} className="vital-reading" title={fullLabel}>
      {children}
    </span>
  );
}
