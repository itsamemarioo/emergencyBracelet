"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Plus, UserRoundPlus } from "lucide-react";
import { DashboardHeader } from "@/components/DashboardHeader";
import { LoginView } from "@/components/LoginView";
import { PatientDetailView } from "@/components/PatientDetailView";
import { RegisterPatientView } from "@/components/RegisterPatientView";
import { TriageTable } from "@/components/TriageTable";
import { ADMIN_ACCOUNTS } from "@/data/mockData";
import type { NewPatientData, Patient, StaffAccount } from "@/types/medical";
import { getPatients, registerPatient } from "@/services/patientServices";

const SESSION_STORAGE_KEY = "carefirst-demo-staff";

// TODO(backend): Replace this browser-only demo session with server-managed auth.
interface DemoSessionSnapshot {
  staff: StaffAccount | null;
  notice: string;
}

const SERVER_SESSION: DemoSessionSnapshot = { staff: null, notice: "" };
let sessionSnapshot: DemoSessionSnapshot | null = null;
const sessionListeners = new Set<() => void>();

function findStoredAccount(value: unknown): StaffAccount | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("email" in value) ||
    typeof value.email !== "string"
  ) {
    return null;
  }

  return ADMIN_ACCOUNTS.find((account) => account.email === value.email) ?? null;
}

function getSessionSnapshot(): DemoSessionSnapshot {
  if (sessionSnapshot) {
    return sessionSnapshot;
  }

  try {
    const savedSession = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!savedSession) {
      sessionSnapshot = SERVER_SESSION;
      return sessionSnapshot;
    }

    const account = findStoredAccount(JSON.parse(savedSession) as unknown);
    sessionSnapshot = account
      ? { staff: account, notice: "" }
      : {
          staff: null,
          notice: "The saved demo session is invalid. Please sign in again.",
        };
  } catch {
    sessionSnapshot = {
      staff: null,
      notice:
        "This browser could not read the saved demo session. Check browser storage and sign in again.",
    };
  }

  return sessionSnapshot;
}

function subscribeToSession(listener: () => void): () => void {
  sessionListeners.add(listener);

  function handleStorageChange(event: StorageEvent) {
    if (event.key === null || event.key === SESSION_STORAGE_KEY) {
      sessionSnapshot = null;
      sessionListeners.forEach((notify) => notify());
    }
  }

  window.addEventListener("storage", handleStorageChange);
  return () => {
    sessionListeners.delete(listener);
    window.removeEventListener("storage", handleStorageChange);
  };
}

function publishSession(snapshot: DemoSessionSnapshot): void {
  sessionSnapshot = snapshot;
  sessionListeners.forEach((listener) => listener());
}

export default function Home() {
  const { staff, notice } = useSyncExternalStore(
    subscribeToSession,
    getSessionSnapshot,
    () => SERVER_SESSION,
  );
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loadError, setLoadError] = useState("");
  const [currentView, setCurrentView] = useState<"dashboard" | "register">(
    "dashboard",
  );
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(
    null,
  );
  const [registrationNotice, setRegistrationNotice] = useState("");

  const refreshPatients = useCallback(async () => {
    try {
      setPatients(await getPatients());
      setLoadError("");
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load patients.");
    }
  }, []);

  // Bracelets send a reading about every 5 seconds, so we ask the backend just as often.
  useEffect(() => {
    if (!staff) {
      return;
    }
    const firstLoad = window.setTimeout(refreshPatients, 0);
    const timerId = window.setInterval(refreshPatients, 5000);
    return () => {
      window.clearTimeout(firstLoad);
      window.clearInterval(timerId);
    };
  }, [staff, refreshPatients]);

  useEffect(() => {
    if (!registrationNotice) {
      return;
    }

    const timerId = window.setTimeout(
      () => setRegistrationNotice(""),
      5000,
    );
    return () => window.clearTimeout(timerId);
  }, [registrationNotice]);

  function handleLogin(account: StaffAccount) {
    try {
      window.localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({ email: account.email }),
      );
      publishSession({ staff: account, notice: "" });
    } catch {
      publishSession({
        staff: null,
        notice:
          "This browser could not save the demo session. Enable browser storage and try again.",
      });
    }
  }

  function handleLogout() {
    setCurrentView("dashboard");
    setSelectedPatientId(null);
    setRegistrationNotice("");

    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      publishSession(SERVER_SESSION);
    } catch {
      publishSession({
        staff: null,
        notice:
          "You are signed out for this page, but the browser could not clear the saved demo session.",
      });
    }
  }

  // Errors are thrown on to RegisterPatientView, which shows them in the form.
  async function handleRegisterPatient(newPatientData: NewPatientData) {
    await registerPatient(newPatientData);
    await refreshPatients();
    setRegistrationNotice(
      `${newPatientData.name.trim()} was registered. Vitals appear as soon as the bracelet sends readings.`,
    );
    setCurrentView("dashboard");
  }

  if (!staff) {
    return <LoginView onLogin={handleLogin} notice={notice} />;
  }

  if (currentView === "register") {
    return (
      <RegisterPatientView
        onBack={() => setCurrentView("dashboard")}
        onRegister={handleRegisterPatient}
      />
    );
  }

  const selectedPatient = patients.find(
    (patient) => patient.id === selectedPatientId,
  );
  if (selectedPatient) {
    return (
      <PatientDetailView
        onBack={() => setSelectedPatientId(null)}
        patient={selectedPatient}
      />
    );
  }

  return (
    <main className="dashboard-shell">
      <DashboardHeader
        onSelectPatient={setSelectedPatientId}
        patients={patients}
        staff={staff}
        onLogout={handleLogout}
      />
      <section className="dashboard-content" aria-labelledby="queue-title">
        {loadError && (
          <p
            className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900"
            role="alert"
          >
            {loadError}
          </p>
        )}
        {registrationNotice && (
          <p
            className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900"
            role="status"
          >
            {registrationNotice}
          </p>
        )}
        <div className="section-heading">
          <div>
            <p className="eyebrow">Care queue</p>
            <h2 id="queue-title">Triage overview</h2>
            <p className="section-description">
              Patients are ordered by urgency, highest first.
            </p>
          </div>
          <div className="queue-note">
            <span className="queue-note-dot" aria-hidden="true" />
            Monitored patients · {patients.length} patients
          </div>
        </div>
        <TriageTable
          onSelectPatient={setSelectedPatientId}
          patients={patients}
        />
        <section
          aria-label="Patient registration"
          className="mt-6 flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <h3 className="font-semibold text-slate-900">New patient arrival?</h3>
            <p className="mt-1 text-sm text-slate-600">
              Register their camp details and assign a wearable bracelet.
            </p>
          </div>
          <button
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            onClick={() => setCurrentView("register")}
            type="button"
          >
            <Plus size={18} aria-hidden="true" />
            <UserRoundPlus size={17} aria-hidden="true" />
            Register New Patient
          </button>
        </section>
      </section>
    </main>
  );
}
