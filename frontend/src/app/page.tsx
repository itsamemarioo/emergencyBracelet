"use client";

import { useSyncExternalStore } from "react";
import { DashboardHeader } from "@/components/DashboardHeader";
import { LoginView } from "@/components/LoginView";
import { TriageTable } from "@/components/TriageTable";
import { ADMIN_ACCOUNTS } from "@/data/mockData";
import type { StaffAccount } from "@/types/medical";
import { getPatients } from "@/services/patientServices";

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

  if (!staff) {
    return <LoginView onLogin={handleLogin} notice={notice} />;
  }

  const patients = getPatients();

  return (
    <main className="dashboard-shell">
      <DashboardHeader
        patients={patients}
        staff={staff}
        onLogout={handleLogout}
      />
      <section className="dashboard-content" aria-labelledby="queue-title">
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
            Static sample · 5 records
          </div>
        </div>
        <TriageTable patients={patients} />
      </section>
    </main>
  );
}
