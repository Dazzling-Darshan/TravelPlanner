# Travel Around 🌍 — AI Travel Planner

**Live URL:** [https://travel-around-frontend.onrender.com/](https://travel-around-frontend.onrender.com/)

> An AI-assisted collaborative travel planning and group booking platform where **Travelers** generate personal **Itineraries**, ask pre-approval questions, sign in with email or Google, and join public **Trips** published and managed by **Organisers**, with platform-wide governance by **Administrators**.

---

## Run Locally (5 Commands)

**Prerequisites:** Node.js (v18+) and MongoDB running locally on `mongodb://localhost:27017` (or set `MONGO_URI` in `server/.env`).

```bash
git clone https://github.com/Dazzling-Darshan/TravelPlanner.git
npm --prefix TravelPlanner/server install
npm --prefix TravelPlanner/client install
npm --prefix TravelPlanner/server start
npm --prefix TravelPlanner/client run dev
```

*(Run command 4 and command 5 in separate terminals. Server starts on `http://localhost:5000`; client starts on `http://localhost:5173`. Configure `server/.env` (`MONGO_URI`, `SESSION_SECRET`, `EMAIL_USER`/`EMAIL_PASS`, `CLIENT_URL`, optional `ADMIN_EMAIL`/`ADMIN_PASSWORD`) and `client/.env` (`VITE_GOOGLE_GEMINI_AI_API_KEY`, `VITE_GOOGLE_CLIENT_ID`, and `VITE_BACKEND_URL` for split Render deployments).)*

---

## Run Automated Tests

```bash
npm test --prefix tests
```

---

## Documentation Index

- [UBIQUITOUS_LANGUAGE.md](./UBIQUITOUS_LANGUAGE.md) — Domain vocabulary, code locations, and flagged ambiguities
- [DESIGN.md](./DESIGN.md) — Enforced product rules, design decisions, external boundary, and AI use
- [TESTING.md](./TESTING.md) — Rule-to-test traceability matrix and coverage assessment

---

## Tech Stack

- **Frontend (`client/`):** React 18, Vite, Tailwind CSS v4, Radix UI, Zod, Axios (`withCredentials: true`), Socket.IO Client, Google Identity Services, Google Gemini (`@google/generative-ai`), OpenStreetMap Nominatim & Overpass APIs
- **Backend (`server/`):** Node.js (ESM), Express, MongoDB & Mongoose, `express-session` + `connect-mongo` (`httpOnly` session cookies), Socket.IO, `bcryptjs`, `nodemailer`, Google OAuth2 token verification
- **Tests (`tests/`):** Node.js built-in `node:test` runner (`node:assert/strict`), Postman Collection v2.1 (`tests/postman/`)

---

## Repository Layout

```text
TravelPlanner/
├── client/                  # React + Vite frontend
├── server/                  # Express + Socket.IO + Mongoose API
├── tests/                   # Isolated unit, route, and Postman E2E tests
├── README.md                # Live URL & <= 5 command local setup
├── UBIQUITOUS_LANGUAGE.md   # Domain terms & flagged ambiguities
├── DESIGN.md                # 6 rules, 3 decisions, 1 boundary, AI use
└── TESTING.md               # Rule-level test traceability & gaps
```
