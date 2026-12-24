# AI Health Intelligence Platform: web front end

The web front end of a health-report platform built by a team of 4 during a summer internship at the Center for Innovation and Incubation, NIT Warangal (June to July 2026).

![Sign-in screen](docs/login.png)

> A student project, not a medical product. It does not give medical advice.

## What the screens do

| Portal | Screens |
|---|---|
| Patient | Upload a medical report and follow its processing, see and correct extracted values, trends, timeline, appointments, predictions |
| Doctor | Patient list and reports, notes, appointments |
| Admin | Users, doctor approval, patient assignment, exports |

## Built with

React, Vite, Tailwind CSS and Axios.

## Run it

This repository is only the front end. It needs the platform's API server, which is not in this repository.

```bash
npm install
VITE_API_URL=http://localhost:8000 npm run dev
```

PowerShell: `$env:VITE_API_URL = "http://localhost:8000"; npm run dev`

## Current state

- `npm run build` succeeds.
- `npm run lint` reports 26 errors.
- The `verify_*.mjs` and `debug_regression.mjs` scripts are local test scripts that expect a running server.
