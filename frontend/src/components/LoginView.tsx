"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowRight,
  Bell,
  ChevronRight,
  HeartPulse,
  ListOrdered,
  Lock,
  Mail,
  Plus,
} from "lucide-react";
import { ADMIN_ACCOUNTS } from "@/data/mockData";
import type { StaffAccount } from "@/types/medical";

const DEMO_LOGIN_EMAIL = "admin@carefirst.org";
const DEMO_LOGIN_PASSWORDS = ["Rila2026", "Rilla2026"] as const;

const features = [
  {
    title: "Live Bracelet Vitals",
    description: "Wearable readings at a glance",
    icon: Activity,
  },
  {
    title: "Auto Priority Queue",
    description: "Triage priorities in one view",
    icon: ListOrdered,
  },
  {
    title: "Instant Critical Alerts",
    description: "Highlight urgent changes quickly",
    icon: Bell,
  },
];

interface LoginViewProps {
  onLogin: (account: StaffAccount) => void;
  notice: string;
}

export function LoginView({ onLogin, notice }: LoginViewProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const emailInputRef = useRef<HTMLInputElement>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    // TODO(backend): Validate credentials with the authentication API.
    const account = ADMIN_ACCOUNTS.find((candidate) => {
      const candidateEmail = candidate.email.toLowerCase();
      const emailMatches = candidateEmail === email.trim().toLowerCase();
      const passwordMatches =
        candidate.password === password ||
        (candidateEmail === DEMO_LOGIN_EMAIL &&
          DEMO_LOGIN_PASSWORDS.some(
            (demoPassword) => demoPassword === password,
          ));

      return emailMatches && passwordMatches;
    });

    if (!account) {
      setError("Email or password is not correct. Please try again.");
      return;
    }

    onLogin(account);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4 md:p-8">
      <div className="grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg lg:grid-cols-2">
        <section className="flex flex-col justify-between border-b border-slate-100 bg-slate-50/50 p-8 md:p-12 lg:border-b-0 lg:border-r">
          <div>
            <div className="mb-8 flex items-center gap-4">
              <span className="relative grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-teal-500 to-teal-800 text-white shadow-lg shadow-teal-800/20 ring-1 ring-teal-600/20">
                <HeartPulse size={30} strokeWidth={2} aria-hidden="true" />
                <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border-2 border-slate-50 bg-white text-teal-700 shadow-sm">
                  <Plus size={14} strokeWidth={3} aria-hidden="true" />
                </span>
              </span>
              <div>
                <h1 className="text-3xl font-bold tracking-tight text-slate-900">
                  CareFirst
                </h1>
                <p className="mt-1 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Camp health triage
                </p>
              </div>
            </div>

            <p className="my-6 text-sm leading-relaxed text-slate-600 md:text-base">
              Continuous wearable health tracking and automated{" "}
              <span className="inline-flex rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-800">
                Red
              </span>{" "}
              /{" "}
              <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                Yellow
              </span>{" "}
              /{" "}
              <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                Green
              </span>{" "}
              triage—helping medical teams spot deteriorating patients in real
              time.
            </p>
          </div>

          <div aria-label="CareFirst features">
            {features.map(({ title, description, icon: Icon }) => (
              <button
                className="group mb-3 flex w-full cursor-pointer items-center gap-4 rounded-xl border border-slate-100 bg-white p-4 text-left transition-all duration-200 hover:border-teal-200 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
                key={title}
                onClick={() => emailInputRef.current?.focus()}
                type="button"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-600 transition-colors group-hover:bg-teal-600 group-hover:text-white">
                  <Icon size={20} strokeWidth={2} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-800">
                    {title}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    {description}
                  </span>
                </span>
                <ChevronRight
                  className="ml-auto shrink-0 text-slate-500 opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100 group-focus-visible:opacity-100"
                  size={18}
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        </section>

        <section className="flex flex-col justify-center p-8 md:p-12">
          <div className="mb-8">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-teal-700">
              Staff access
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              Sign in to your account
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Enter your staff email and password to continue.
            </p>
          </div>

          {notice && (
            <p
              className="mb-5 rounded-lg bg-red-50 p-3 text-sm leading-relaxed text-red-800"
              role="status"
            >
              {notice}
            </p>
          )}

          <form onSubmit={handleSubmit}>
            <label
              className="mb-2 block text-sm font-semibold text-slate-700"
              htmlFor="staff-email"
            >
              Staff email
            </label>
            <div className="relative">
              <Mail
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                size={18}
                aria-hidden="true"
              />
              <input
                autoComplete="username"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-11 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                id="staff-email"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@carefirst.org"
                ref={emailInputRef}
                required
                type="email"
                value={email}
              />
            </div>

            <label
              className="mb-2 mt-5 block text-sm font-semibold text-slate-700"
              htmlFor="staff-password"
            >
              Password
            </label>
            <div className="relative">
              <Lock
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                size={18}
                aria-hidden="true"
              />
              <input
                autoComplete="current-password"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-11 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                id="staff-password"
                name="password"
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                required
                type="password"
                value={password}
              />
            </div>

            {error && (
              <p
                className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800"
                id="login-error"
                role="alert"
              >
                {error}
              </p>
            )}

            <button
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-teal-800 px-4 py-2.5 font-semibold text-white transition-colors hover:bg-teal-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              type="submit"
            >
              Sign in
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
