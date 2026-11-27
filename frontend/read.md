# CareFirst phase-one frontend

CareFirst phase one is a static, frontend-only prototype for exploring the
sign-in-to-triage-dashboard data flow. Patient records and the administrator
account are fictional, and the score is not a medical assessment.

## Requirements

- Node.js 20.9 or newer (required by the installed Next.js version)
- npm (included with Node.js)

## Dependencies

The project uses the versions recorded in `package.json` and `package-lock.json`:

- Next.js 16 and React 19 for the app and UI rendering
- TypeScript 5 for static typing
- Tailwind CSS 4 for utility-first styling
- `lucide-react` for interface icons
- ESLint 9 with the Next.js rules for linting

## Run locally

From the repository root, enter the frontend folder and install its locked
dependencies:

```bash
cd frontend
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The temporary demo account
is defined in `src/data/mockData.ts`; the sign-in screen does not display its
credentials. Never use real credentials or patient information in this
frontend-only prototype.

To check the code before sharing:

```bash
npm run lint
npm run build
```

The production server can be started after a successful build:

```bash
npm run start
```

## Push a branch to GitHub

Create an empty repository on GitHub, then replace `<your-repository-url>` with
its HTTPS or SSH URL:

```bash
git add .
git commit -m "Build CareFirst phase-one triage prototype"
git branch -M main
git remote add origin <your-repository-url>
git push -u origin main
```

If `origin` already exists, use `git remote set-url origin
<your-repository-url>` instead of `git remote add origin ...`. Do not commit
secrets or real patient information. This phase-one app has no secure
authentication and is not suitable for real clinical use.

For folder responsibilities, the data flow, and exact prototype thresholds, see
[`design.md`](./design.md).
