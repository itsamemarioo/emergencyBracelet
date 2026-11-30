"use client";

import type { ReactNode } from "react";
import { getVitalUrgency } from "@/utils/triageEngine";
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
              <th scope="col">Location / Camp</th>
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
                  <span className="font-semibold text-slate-800">
                    {patient.campZone}
                  </span>
                  <span className="mt-1 block text-xs font-normal text-slate-600">
                    Shelter {patient.shelterNumber}
                  </span>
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
