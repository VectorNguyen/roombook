<div align="center">

# 📚 RoomBook

### Find a free study room and book it without double bookings.

**A full-stack web app for students to check when group study rooms are free and book a slot, with the database itself guaranteeing that two bookings can never overlap. Admins can see every booking and revoke one with a reason.**

[![React](https://img.shields.io/badge/React-19-149ECA?style=for-the-badge&logo=react&logoColor=white)](https://react.dev)
[![Hono](https://img.shields.io/badge/Hono-4-E36002?style=for-the-badge&logo=hono&logoColor=white)](https://hono.dev)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)

[Features](#-what-it-does) · [How it was built](#-how-it-was-built) · [How it works](#-how-it-works) · [Testing](#-testing) · [Run it locally](#-getting-started)

[Project brief](docs/01-project-brief.md) · [Design spec](docs/superpowers/specs/2026-12-02-roombook-mvp-design.md) · [Plan](docs/superpowers/plans/2026-12-02-roombook-mvp.md) · [Acceptance evidence](docs/evidence/mvp-v1-verification.md)

</div>

> **Live demo is offline.** The hosted database was removed after the course ended, so the Vercel link no longer works. You can run the whole app locally in a few minutes (see [Getting started](#-getting-started)).

---

## 💡 The problem

Students need group study rooms, but finding a free one means asking around or walking from room to room, and two groups can easily end up "booking" the same slot. This project started from a course starter app that only had a React UI with hard-coded data: no users, no API, no database. The goal was to turn it into a real app where:

- everyone sees the same, up-to-date schedule,
- a slot can only be taken once, even if two people click at the same moment,
- only the owner (or an admin, with a reason) can cancel a booking.

---

## ✨ What it does

### For students
1. **Sign up and sign in** with email; the session lives in an `HttpOnly` cookie and is revoked on sign-out.
2. **See the schedule** of each room from 07:00 to 21:00 in 30-minute steps (Vietnam time), filtered by day and room.
3. **Book a slot** with a title and purpose. Overlaps are refused instantly; back-to-back slots (09:00–10:00 and 10:00–11:00) are allowed. Each student can hold at most **3 upcoming bookings**.
4. **Manage "My bookings"**: upcoming and past bookings, and cancel your own before it starts. A cancelled slot is free again immediately.

### For admins
5. **See every booking**, filtered by day, room and status (`active`, `cancelled`, `revoked`).
6. **Revoke a booking** with a required reason (5–300 characters). The student sees who revoked it, when and why.

---

## 🛠️ How it was built

Built spec-first with AI during the *AI Thực Chiến* course: the spec had to be approved before the MVP, and every acceptance criterion needed evidence.

| Step | What happened | Output |
|---|---|---|
| **1. Brief** | Started from the course starter and listed the questions to settle: sign-in, opening hours and time zone, who can book, cancel vs delete, and what happens with two requests at once. | [Project brief](docs/01-project-brief.md) |
| **2. Spec** | Wrote the design spec: rules (half-open `[start, end)` slots, owner-only cancel, rejected actions change nothing), UI, API and data model, decisions, and acceptance criteria. | [Design spec](docs/superpowers/specs/2026-12-02-roombook-mvp-design.md) |
| **3. Plan** | Broke the MVP into small, test-first tasks. | [Implementation plan](docs/superpowers/plans/2026-12-02-roombook-mvp.md) |
| **4. Build** | Built the Hono API, the PostgreSQL schema with its constraints, and connected the React UI to the real API. | [`server/`](server/), [`supabase/migrations/`](supabase/migrations/) |
| **5. Verify** | Integration tests on a real PostgreSQL database and a 14-step smoke test on production, mapped to AC-01 … AC-18. | [Acceptance evidence](docs/evidence/mvp-v1-verification.md) |

> I later turned this way of working into a reusable template for building apps with AI: [spec-first-template](https://github.com/VectorNguyen/spec-first-template).

---

## 🧠 How it works

```mermaid
flowchart LR
  Browser["React 19 + Vite<br/>(GSAP animations)"] -->|"/api/* with HttpOnly cookie"| API["Hono 4 API<br/>(Vercel function)"]
  API -->|"pg pool + advisory locks"| DB[("PostgreSQL 17<br/>exclusion constraint + RLS")]
```

| Problem | How it is solved |
|---|---|
| Two people book the same slot at the same moment | A PostgreSQL exclusion constraint on `(room, time range)` for active bookings, so the database refuses the overlap even if both requests pass the app checks |
| A student fires several bookings in parallel to beat the limit of 3 | A per-user advisory lock inside the transaction |
| Stolen or stale sessions | Session tokens stored only as hashes, `HttpOnly; SameSite=Lax; Secure` cookies, revoked on sign-out |
| Users touching data that is not theirs | Row-level security on all four tables, separate `student` and `admin` roles, ownership checked on cancel, `role` cannot be set at sign-up |

<details>
<summary><b>API reference</b></summary>

| Group | Method | Endpoint | Access | What it does |
|---|---|---|---|---|
| Auth | `POST` | `/api/auth/register` | Public | Create a student account |
| Auth | `POST` | `/api/auth/login` | Public | Sign in and set the session cookie |
| Auth | `POST` | `/api/auth/logout` | Signed in | Revoke the session and clear the cookie |
| Auth | `GET` | `/api/auth/me` | Signed in | Current user |
| Rooms | `GET` | `/api/rooms` | Public | Active rooms |
| Bookings | `GET` | `/api/bookings?date=YYYY-MM-DD&roomId=…` | Public | Schedule for a day and room |
| Bookings | `GET` | `/api/bookings/me` | Signed in | My upcoming and past bookings |
| Bookings | `POST` | `/api/bookings` | Signed in | Book a slot (overlap and limit checks) |
| Bookings | `POST` | `/api/bookings/:id/cancel` | Owner | Cancel before the start time |
| Bookings | `POST` | `/api/bookings/:id/revoke` | Admin | Revoke with a reason |
| Admin | `GET` | `/api/admin/bookings` | Admin | All bookings, filtered by date, room and status |

</details>

---

## 🧰 Tech stack

| Area | Tools |
|---|---|
| Front end | React 19, Vite 8, TypeScript, GSAP ScrollTrigger |
| Back end | Hono 4 (Vercel function in production, Node server locally) |
| Database | PostgreSQL 17 (hosted on Supabase during the course) |
| Quality | Vitest, Oxlint |

---

## ✅ Testing

| Check | What it covers | Result |
|---|---|---|
| `npm test` (Vitest) | 27 integration and unit tests on a **real PostgreSQL**, each run in a throw-away schema `test_run_<uuid>`; no mocked database | 7/7 files, 27/27 tests passed |
| `npm run lint` (Oxlint) | Code quality | 0 errors |
| `npm run build` | Type checks for front and back end, production build | Passed |
| Production smoke test | Two students and an admin through every main flow | 14/14 steps passed (before the database was removed) |

---

## 🚀 Getting started

**Prerequisites:** Node.js 20+ and a PostgreSQL 16/17 database (local or Supabase).

```bash
git clone https://github.com/VectorNguyen/roombook.git
cd roombook
npm install
cp .env.example .env      # set DATABASE_URL and AUTH_SECRET (32+ characters)
npm run db:migrate
npm run db:seed           # 3 rooms, 2 students and 1 admin
npm run dev:api           # API on http://localhost:3001
npm run dev               # app on http://localhost:5173 (second terminal)
```

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `AUTH_SECRET` | Yes | Server secret for sessions, at least 32 characters |
| `TEST_DATABASE_URL` | For tests | Database used by Vitest |
| `APP_TIMEZONE` | No | Defaults to `Asia/Ho_Chi_Minh` |
| `SEED_STUDENT_PASSWORD`, `SEED_ADMIN_PASSWORD` | No | Passwords for the seeded accounts |

Seeded accounts: `sv1@roombook.edu.vn`, `sv2@roombook.edu.vn` (students) and `admin@roombook.edu.vn`.

---

## 🧭 Known limits & next steps

- **No live demo** since the course database was removed; run it locally instead.
- **MVP scope on purpose:** no payments, recurring bookings, email or SMS reminders, or multi-step approval.
- **One time zone** (Vietnam) for the whole app.

---

## 👤 Author

**Vector Nguyen** · [@VectorNguyen](https://github.com/VectorNguyen). Built during the *AI Thực Chiến* course.
