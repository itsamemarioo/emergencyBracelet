# CareFirst phase-one design

Phase one is a frontend-only learning prototype. It shows how fictional sample
records move through a small, explicit pipeline: mock data → urgency engine →
patient service → dashboard. The sign-in gate is a visual/demo gate, not security.
Do not use the example thresholds or records to make real care decisions.

## Folder map

```text
src/
├── app/
│   ├── global.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── DashboardHeader.tsx
│   ├── LoginView.tsx
│   └── TriageTable.tsx
├── data/
│   └── mockData.ts
├── services/
│   └── patientServices.ts
├── types/
│   └── medical.ts
└── utils/
    └── triageEngine.ts
```

### What each folder does

- `app/` contains the Next.js route, shared HTML layout, and Tailwind/global
  styling. `page.tsx` restores a demo sign-in from browser storage, then chooses
  between the login form and the dashboard.
- `components/` contains the sign-in form, dashboard summary/header, and sorted
  triage table. Components display data and handle small UI interactions.
- `data/mockData.ts` contains five fictional patients and one demo administrator.
  Replace these values with API responses and real authentication before a
  production release.
- `services/patientServices.ts` is the dashboard's data boundary. It reads the
  mock records, attaches calculated triage results, and sorts highest score first.
  Replace its in-memory source with a typed backend API request.
- `types/medical.ts` holds shared patient, vital-sign, urgency, and staff types.
- `utils/triageEngine.ts` contains the pure vital classification and score
  functions. It does not read browser state or call a service.

## Data flow

1. `page.tsx` displays `LoginView` unless a valid demo staff email is found in
   local storage.
2. `LoginView` compares submitted values against the single account in
   `mockData.ts`; the page stores only the demo email after a successful match.
3. After sign-in, the page calls `getPatients()`.
4. `getPatients()` calls `calculateUrgencyScore()` for each patient's vitals,
   attaches the results, and sorts by descending score.
5. `DashboardHeader` counts patients in each urgency level. `TriageTable` shows
   the sorted records and highlights each vital using the same thresholds as the
   scoring engine.

## Phase-one adult reference thresholds

These are illustrative cutoffs for the demo only, not a validated clinical
triage protocol. They are age-independent and must not be used for patient care.
Production thresholds require review and approval by qualified clinicians for
the intended population, context, and local guidance.

| Vital | Critical | Warning | Stable in this demo |
| --- | --- | --- | --- |
| Heart rate (beats/min) | `< 40` or `> 130` | `< 50` or `> 110` when not critical | `50–110` |
| SpO₂ (%) | `< 90` | `< 94` when not critical | `94–100` |
| Temperature (°C) | `< 35` or `≥ 40` | `< 36` or `≥ 38` when not critical | `36–<38` |

Boundaries are evaluated as written in the table: for example, a heart rate of
40 is not critical and falls into warning; a temperature of 40°C is critical.
Input validation rejects non-finite readings and values outside the supported
demo ranges (heart rate 0–300, SpO₂ 0–100, temperature 25–45°C).

### Prototype score points

- Heart rate: 40 critical / 20 warning / 0 stable.
- SpO₂: 50 critical / 30 warning / 0 stable.
- Temperature: 40 critical / 20 warning / 0 stable.
- The points are added and capped at 100. Any critical vital makes the overall
  level `critical`; otherwise any warning vital makes it `warning`; all stable
  vitals yield `stable`. This simple score is for demonstrating data flow only.

## Frontend now, backend later

The sample patient records, account credentials, browser-storage session, and
local patient service are all temporary frontend code and have `TODO(backend)`
markers next to their source. When integrating the backend:

1. Replace demo credential checks with server-side authentication and an
   appropriately protected session.
2. Replace `MOCK_PATIENTS` and the in-memory `getPatients()` implementation with
   a typed API client.
3. Confirm who owns triage policy and have the approved clinical protocol
   implemented and tested before production use.
4. Remove public demo credentials and fictional records from the deployed app.

Keep UI components and `medical.ts` if they remain useful after integration;
remove or move the marked mock-data and service logic according to the final API
architecture. Never send real patient data to browser local storage.
