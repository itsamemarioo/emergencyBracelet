"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  HeartPulse,
  LogOut,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Patient, StaffAccount, UrgencyLevel } from "@/types/medical";

interface DashboardHeaderProps {
  onSelectPatient: (patientId: string) => void;
  patients: Patient[];
  staff: StaffAccount;
  onLogout: () => void;
}

interface MetricCardProps {
  label: string;
  onClick: () => void;
  value: number;
  tone: "total" | UrgencyLevel;
  icon: LucideIcon;
}

type PatientCategory = "total" | UrgencyLevel;

const categoryTitles: Record<PatientCategory, string> = {
  total: "All Monitored Patients",
  critical: "Critical Priority Patients",
  warning: "Needs Attention Patients",
  stable: "Stable Patients",
};

const priorityLabels: Record<UrgencyLevel, string> = {
  critical: "Critical",
  warning: "Warning",
  stable: "Stable",
};

function MetricCard({
  label,
  onClick,
  value,
  tone,
  icon: Icon,
}: MetricCardProps) {
  return (
    <article
      aria-haspopup="dialog"
      aria-label={`${label}: ${value}. Open patient list`}
      className="metric-card group relative cursor-pointer transition-all duration-200 hover:border-slate-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick();
        }
      }}
      role="button"
      tabIndex={0}
    >
      <span className={`metric-icon metric-icon--${tone}`}>
        <Icon size={21} strokeWidth={2} aria-hidden="true" />
      </span>
      <span>
        <strong className="metric-value">{value}</strong>
        <span className="metric-label">{label}</span>
      </span>
      <ChevronDown
        aria-hidden="true"
        className="absolute right-3 top-3 h-4 w-4 text-slate-400 transition-transform group-hover:translate-y-0.5"
      />
    </article>
  );
}

export function DashboardHeader({
  onSelectPatient,
  patients,
  staff,
  onLogout,
}: DashboardHeaderProps) {
  const [activeCategory, setActiveCategory] =
    useState<PatientCategory | null>(null);

  useEffect(() => {
    if (!activeCategory) {
      return;
    }

    function closeOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setActiveCategory(null);
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [activeCategory]);

  const countByLevel = (level: UrgencyLevel) =>
    patients.filter((patient) => patient.urgencyLevel === level).length;

  return (
    <header>
      <div className="dashboard-topbar">
        <div className="brand-lockup dashboard-brand">
          <span className="brand-icon">
            <HeartPulse size={22} strokeWidth={2.2} aria-hidden="true" />
          </span>
          <span>
            <span className="brand-name">CareFirst</span>
            <span className="brand-caption">Camp health triage</span>
          </span>
        </div>

        <div className="staff-tools">
          <span className="staff-identity">
            {staff.name}
            <span className="staff-role">{staff.role}</span>
          </span>
          <button className="logout-button" onClick={onLogout} type="button">
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>

      <div className="dashboard-intro">
        <p className="eyebrow">Camp health team</p>
        <h1>Good morning, {staff.name.split(" ")[0]}</h1>
        <p>Review the current patient queue and triage priorities.</p>
      </div>

      <div aria-label="Triage summary" className="metric-grid">
        <MetricCard
          icon={Users}
          label="Total monitored"
          onClick={() => setActiveCategory("total")}
          tone="total"
          value={patients.length}
        />
        <MetricCard
          icon={AlertTriangle}
          label="Critical priority"
          onClick={() => setActiveCategory("critical")}
          tone="critical"
          value={countByLevel("critical")}
        />
        <MetricCard
          icon={Activity}
          label="Needs attention"
          onClick={() => setActiveCategory("warning")}
          tone="warning"
          value={countByLevel("warning")}
        />
        <MetricCard
          icon={CheckCircle2}
          label="Stable"
          onClick={() => setActiveCategory("stable")}
          tone="stable"
          value={countByLevel("stable")}
        />
      </div>

      {activeCategory && (
        <PatientCategoryModal
          category={activeCategory}
          onClose={() => setActiveCategory(null)}
          onSelectPatient={onSelectPatient}
          patients={patients}
        />
      )}
    </header>
  );
}

interface PatientCategoryModalProps {
  category: PatientCategory;
  onClose: () => void;
  onSelectPatient: (patientId: string) => void;
  patients: Patient[];
}

function PatientCategoryModal({
  category,
  onClose,
  onSelectPatient,
  patients,
}: PatientCategoryModalProps) {
  const matchingPatients =
    category === "total"
      ? patients
      : patients.filter((patient) => patient.urgencyLevel === category);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        aria-labelledby="patient-category-title"
        aria-modal="true"
        className="my-auto flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        role="dialog"
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <h2
              className="text-lg font-bold text-slate-900"
              id="patient-category-title"
            >
              {categoryTitles[category]} ({matchingPatients.length})
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {matchingPatients.length} matching patient
              {matchingPatients.length === 1 ? "" : "s"}
            </p>
          </div>
          <button
            aria-label="Close patient list"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-2xl leading-none text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-auto">
          {matchingPatients.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-600">
              No patients in this category.
            </p>
          ) : (
            <table className="w-full min-w-[1050px] border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="border-b border-slate-200 px-4 py-3" scope="col">
                    Patient ID
                  </th>
                  <th className="border-b border-slate-200 px-4 py-3" scope="col">
                    Name
                  </th>
                  <th className="border-b border-slate-200 px-4 py-3" scope="col">
                    Location / Camp
                  </th>
                  <th className="border-b border-slate-200 px-4 py-3" scope="col">
                    Bracelet ID
                  </th>
                  <th className="border-b border-slate-200 px-4 py-3" scope="col">
                    Primary concern
                  </th>
                  <th className="border-b border-slate-200 px-4 py-3" scope="col">
                    Vitals
                  </th>
                  <th className="border-b border-slate-200 px-4 py-3" scope="col">
                    Priority
                  </th>
                  <th className="border-b border-slate-200 px-4 py-3" scope="col">
                    Details
                  </th>
                </tr>
              </thead>
              <tbody>
                {matchingPatients.map((patient) => (
                  <tr
                    className="border-b border-slate-100 last:border-b-0"
                    key={patient.id}
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-700">
                      {patient.id}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900">
                      {patient.name}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {patient.campZone}
                      <span className="mt-0.5 block text-xs text-slate-500">
                        Shelter {patient.shelterNumber}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-700">
                      {patient.braceletId}
                    </td>
                    <td className="max-w-56 px-4 py-3 text-slate-700">
                      {patient.primaryConcern}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-700">
                      <span className="block">
                        Heart rate: {patient.vitals.heartRate} BPM
                      </span>
                      <span className="block">
                        SpO₂: {patient.vitals.spo2}%
                      </span>
                      <span className="block">
                        Temp: {patient.vitals.temperatureC.toFixed(1)}°C
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`priority-badge priority-badge--${patient.urgencyLevel}`}
                      >
                        {priorityLabels[patient.urgencyLevel]}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <button
                        className="font-semibold text-teal-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                        onClick={() => {
                          onClose();
                          onSelectPatient(patient.id);
                        }}
                        type="button"
                      >
                        View details →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
