import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  HeartPulse,
  LogOut,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Patient, StaffAccount, UrgencyLevel } from "@/types/medical";

interface DashboardHeaderProps {
  patients: Patient[];
  staff: StaffAccount;
  onLogout: () => void;
}

interface MetricCardProps {
  label: string;
  value: number;
  tone: "total" | UrgencyLevel;
  icon: LucideIcon;
}

function MetricCard({ label, value, tone, icon: Icon }: MetricCardProps) {
  return (
    <article className="metric-card">
      <span className={`metric-icon metric-icon--${tone}`}>
        <Icon size={21} strokeWidth={2} aria-hidden="true" />
      </span>
      <span>
        <strong className="metric-value">{value}</strong>
        <span className="metric-label">{label}</span>
      </span>
    </article>
  );
}

export function DashboardHeader({
  patients,
  staff,
  onLogout,
}: DashboardHeaderProps) {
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
          <span className="demo-pill">Phase 2 demo</span>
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
          tone="total"
          value={patients.length}
        />
        <MetricCard
          icon={AlertTriangle}
          label="Critical priority"
          tone="critical"
          value={countByLevel("critical")}
        />
        <MetricCard
          icon={Activity}
          label="Needs attention"
          tone="warning"
          value={countByLevel("warning")}
        />
        <MetricCard
          icon={CheckCircle2}
          label="Stable"
          tone="stable"
          value={countByLevel("stable")}
        />
      </div>
    </header>
  );
}
