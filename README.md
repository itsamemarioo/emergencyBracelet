# CareFirst

CareFirst is a humanitarian displaced-camp health triage project. The current
phase is a frontend-only prototype with mocked l sample patients and
illustrative triage scores.

## Project structure

```text
carefirst/
├── frontend/       Next.js, TypeScript, and Tailwind CSS application
│   ├── src/        App routes, UI components, sample data, and triage logic
│   └── package.json
├── backend/        Reserved for the future API and authentication service
├── sensor/         Reserved for future sensor/edge-device code
├── .gitignore      Shared ignore rules for generated files and dependencies
└── README.md       Project overview and setup
```

`backend/` and `sensor/` are placeholders; neither has runnable code or
dependencies yet.

## Requirements for frontend

- Node.js 20.9 or newer
- npm, included with Node.js

## Run the frontend

From the repository root:

```bash
cd frontend
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). From the `frontend/`
directory, run checks or start the production build:

```bash
npm run lint
npm run build
npm run start
```

### Frontend dependencies

The versions are defined by `frontend/package.json` and locked in
`frontend/package-lock.json`:

- **Next.js 16**, **React 19**, and **React DOM 19** for the application.
- **TypeScript 5** for static type checking.
- **Tailwind CSS 4** and `@tailwindcss/turbopack` for styling.
- **lucide-react** for interface icons.
- **ESLint 9** and the Next.js ESLint configuration for linting.

## Backend (planned)

The backend has not been implemented yet, so there is currently no backend
command or backend dependency list to install. When a backend is added, its
folder should contain its own manifest, lockfile, and run instructions. Install
and run it from `backend/` using the commands documented for that chosen
framework; do not run `npm install` in the repository root.

## Sensor (planned)

The `sensor/` folder is reserved for future device or edge code. Its language,
toolchain, and dependencies have not yet been selected.

## More details
To be added here
