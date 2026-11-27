"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, HeartPulse, LockKeyhole, Mail } from "lucide-react";
import { ADMIN_ACCOUNTS } from "@/data/mockData";
import type { StaffAccount } from "@/types/medical";

interface LoginViewProps {
  onLogin: (account: StaffAccount) => void;
  notice: string;
}

export function LoginView({ onLogin, notice }: LoginViewProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    // TODO(backend): Validate credentials with the authentication API.
    const account = ADMIN_ACCOUNTS.find(
      (candidate) =>
        candidate.email.toLowerCase() === email.trim().toLowerCase() &&
        candidate.password === password,
    );

    if (!account) {
      setError("Email or password is not correct. Please try again.");
      return;
    }

    onLogin(account);
  }

  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="login-card">
          <div className="brand-lockup login-brand">
            <span className="brand-icon">
              <HeartPulse size={23} strokeWidth={2.2} aria-hidden="true" />
            </span>
            <span>
              <span className="brand-name">CareFirst</span>
              <span className="brand-caption">Camp health triage</span>
            </span>
          </div>

          <p className="eyebrow">Staff access</p>
          <h2>Welcome to CareFirst</h2>
          <p className="login-intro">
            Enter your staff email and password to continue.
          </p>

          {notice && (
            <p className="storage-notice" role="status">
              {notice}
            </p>
          )}

          <form onSubmit={handleSubmit}>
            <label className="field-label" htmlFor="staff-email">
              Staff email
            </label>
            <div className="input-wrap">
              <Mail size={17} aria-hidden="true" />
              <input
                autoComplete="username"
                className="form-input"
                id="staff-email"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@carefirst.org"
                required
                type="email"
                value={email}
              />
            </div>

            <label className="field-label" htmlFor="staff-password">
              Password
            </label>
            <div className="input-wrap">
              <LockKeyhole size={17} aria-hidden="true" />
              <input
                autoComplete="current-password"
                className="form-input"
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
              <p className="form-error" id="login-error" role="alert">
                {error}
              </p>
            )}

            <button className="login-submit" type="submit">
              Sign in
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
