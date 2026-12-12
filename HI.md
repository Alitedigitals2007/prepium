# HI.md — Prepium Project Specification

Prepium is a Smart Exam Mastery platform — an academic CBT practice app for Nigerian university students. It provides AI-powered study tools, quizzes, CGPA tracking, and personalized learning.

## Core Modules

- **Dashboard** — welcome back view, quick actions, XSP missions, today's schedule
- **Study** — course library, topics, subtopics, AI tutor, flashcards, quizzes
- **CGPA Tracker** — CGPA calculation, grade breakdown, trend charts, transcript, AI course advisor, what-if builder
- **Library** — university courses, departments, materials
- **Profile** — user profile, settings, academic record
- **Chat / Community** — community feed, squad streaks, live arena
- **Admin** — user management, forms, quiz generator, analytics, universities, withdrawals, notifications, email, coupons, daily arena, migrations, db manager, suggestions

## Tech Stack

- Express.js (Node.js)
- EJS templating
- PostgreSQL (Neon)
- Socket.IO
- Chart.js, Font Awesome, Plus Jakarta Sans
- Stripe/Paystack payments

## Design System

- `public/css/tokens.css` — design tokens (colors, spacing, radii, shadows)
- `public/css/layout.css` — app shell, header, sidebar, bottom nav, drawer
- `public/css/components.css` — buttons, cards, badges, inputs, tables
- `public/css/style.css` — legacy shared styles
- `public/css/base.css` — reset, typography, utilities
- `public/css/pages.css` — page-specific overrides

## Architecture

- `app.js` — main Express application, all routes
- `views/` — EJS templates (student + admin + partials)
- `public/` — static assets (CSS, JS, images)
- `lib/` — utility libraries (cgpa.js, xp.js, etc.)
- `scripts/` — migration scripts

## Key Routes

- `GET /` — landing/home
- `GET /dashboard` — student dashboard
- `GET /study` — study hub
- `GET /cgpa` — CGPA tracker
- `GET /cgpa-tracker` — CGPA tracker (alternate)
- `GET /library` — course library
- `GET /profile` — user profile
- `GET /chat` — community chat
- `GET /admin/*` — admin routes (admin panel)
- `GET /history` — academic history
- `GET /verify-payment` — payment verification

## Environment

- `DATABASE_URL` — PostgreSQL connection string
- `SESSION_SECRET` — session signing secret
- `PORT` — server port (default 3000)
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — admin credentials

## Testing

- `npm test` — runs `node --check app.js` and `node tests/run.js`
- `npm run check` — syntax check app.js
