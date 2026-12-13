# Phase 1 Audit — Prepium Repository & Database Inventory

**Date:** 2025-12-12
**Auditor:** opencode agent
**Purpose:** Baseline inventory before redesign rebuild per specification

---

## 1. Repository Structure

```
prepium/
├── app.js                    # Main Express application (9,568 lines)
├── package.json              # Dependencies & scripts
├── vercel.json               # Vercel deployment config
├── start.py                  # Alternative entry point?
├── lib/
│   ├── cgpa.js               # CGPA calculation logic (199 lines)
│   └── xp.js                 # XP ledger & awards (88 lines)
├── migrations/
│   └── 001_approved_additions.sql  # 174 lines, 14 tables
├── scripts/
│   └── migrate.js            # Migration runner
├── views/
│   ├── partials/             # 14 shared partials
│   ├── admin/                # 13 admin templates
│   └── *.ejs                 # 50+ page templates
├── public/
│   ├── css/style.css         # Main stylesheet
│   ├── js/animations.js      # Client-side animations
│   ├── sw.js                 # Service worker
│   ├── manifest.json         # PWA manifest
│   └── images/               # Logos, icons, assets
├── tests/
│   └── run.js                # Basic syntax check
└── .git/                     # Version control
```

---

## 2. Tech Stack Confirmed

| Layer | Current | Spec Target | Gap |
|-------|---------|-------------|-----|
| Runtime | Node.js 18+ (Express 5) | Node.js + Express | ✅ Match |
| Rendering | EJS (server-rendered) | EJS + partials/layouts | ✅ Match |
| Styling | Single `style.css` | Tokens + components + utilities | ⚠️ Refactor needed |
| Client JS | `animations.js` + inline | Vanilla modules per feature | ⚠️ Modularize |
| Database | PostgreSQL (Neon) via `pg` | PostgreSQL + migrations | ✅ Match |
| Auth | express-session + bcrypt | Session rotation, device mgmt | ⚠️ Extend |
| Realtime | Socket.IO 4.8 | Persistent service (not Vercel) | ⚠️ Separate infra |
| AI | Not visible in deps | Provider abstraction (Gemini, Groq, etc.) | ❌ Missing |
| File Upload | Multer (memory → PG) | Secure object storage | ⚠️ Migration needed |
| PWA | manifest.json + sw.js | Full offline + sync | ⚠️ Enhance |
| Deployment | Vercel (vercel.json) | Web on Vercel, realtime elsewhere | ⚠️ Split needed |

---

## 3. Database Schema (from migration 001)

### Core Tables (pre-existing, inferred from code)
- `users` — id, email, password_hash, xp, premium flags, school_id, etc.
- `schools`, `faculties`, `departments` — hierarchy
- `subjects`, `questions` — quiz content
- `daily_challenges`, `challenge_attempts` — gamification

### Added by Migration 001
| Table | Purpose | Key Fields |
|-------|---------|------------|
| `xp_ledger` | Unified XP audit trail | user_id, amount, source_type, source_ref, description |
| `study_plans` | Personal Academic Intelligence | user_id, title, period_type, items (JSONB) |
| `wrapped_shares` | Prepium Wrapped share cards | user_id, share_token, period_type, payload, privacy flags |
| `skill_paths` | Skills Centre paths | slug, title, description, icon, tone |
| `skill_lessons` | Lessons within paths | path_id, title, content, est_minutes |
| `skill_enrollments` | User path enrollment | user_id, path_id, started_at |
| `skill_progress` | Lesson completion | user_id, lesson_id, completed_at |
| `skill_projects` | User project submissions | user_id, path_id, title, status |
| `challenge_defs` | Challenge definitions | slug, cadence, scope, metric, target, xp_reward |
| `challenge_participants` | Challenge enrollment | challenge_id, user_id, progress, completed_at |
| `holiday_mode` | Holiday mode toggle | user_id, is_active, activated_at, source |
| `holiday_goals` | Holiday mode goals | user_id, goal_type, target_value, progress |
| `opportunities` | Opportunities Centre | title, category, closing_date, verification_status |
| `opportunity_saves` | User saved opportunities | user_id, opportunity_id, status |
| `call_history` | Call records | caller_id, callee_id, call_type, status, duration |

**Missing from Spec:** courses, materials, topics, lessons, quizzes, flashcards, planner_events, timetable_entries, reading_sessions, tasks, feed_posts, forums, messages, conversations, notifications, xsp_missions, xsp_ledger, bank_details, connect_links, budgets, expenses, admin_roles, audit_logs, ai_providers, ai_usage_logs, devices, user_sessions, course_memberships, semester tables, grade tables, document_processing_jobs, document_chunks, tutor_conversations, tutor_messages, question_banks, etc.

---

## 4. Route Inventory (from app.js)

### Public / Auth
| Method | Path | Handler | Notes |
|--------|------|---------|-------|
| GET | `/` | Landing | index.ejs |
| GET | `/signup` | Signup form | |
| POST | `/auth/signup` | Create account | Rate limited |
| GET | `/login` | Login form | |
| POST | `/auth/login` | Authenticate | Rate limited |
| GET | `/logout` | Destroy session | |
| GET | `/forgot-password` | Password reset request | |
| GET | `/reset-password` | Password reset form | |
| GET | `/terms` | Terms page | |
| GET | `/privacy` | Privacy page | |
| GET | `/guide` | Guide page | |
| GET | `/install` | PWA install prompt | |
| GET | `/offline` | Offline page | |
| GET | `/robots.txt` | SEO | |
| GET | `/sitemap.xml` | SEO | |

### Student Dashboard & Core
| Method | Path | Handler | Notes |
|--------|------|---------|-------|
| GET | `/dashboard` | Student dashboard | isStudent middleware |
| GET | `/profile` | Profile view/edit | isAuth |
| GET | `/subjects` | Subjects library | isStudent |
| GET | `/study` | Study hub | study.ejs |
| GET | `/study/:course` | Course workspace | study-course.ejs |
| GET | `/study/:course/:subtopic` | Subtopic lesson | study-subtopic.ejs |
| GET | `/study-session` | Study session | study-session.ejs |
| POST | `/api/materials/upload` | Upload material | Multer, isAuth |
| GET | `/api/materials` | List materials | isAuth |
| GET | `/api/materials/:id/view` | View material | isAuth |
| POST | `/api/materials/:id/delete` | Delete material | isAuth |
| GET | `/history` | Quiz history | requirePaid + featureLock |
| GET | `/cgpa` | CGPA tracker | cgpa.ejs (large) |
| GET | `/timetable` | Timetable | timetable.ejs |
| GET | `/reading-timetable` | Reading plan | reading-timetable.ejs |
| GET | `/deadlines` | Tasks/deadlines | deadlines.ejs |
| GET | `/insights` | Academic intelligence | insights.ejs |
| GET | `/library` | Library browse | library.ejs |
| GET | `/opportunities` | Opportunities Centre | opportunities.ejs |

### AI Tutor / Study Features
| Method | Path | Handler | Notes |
|--------|------|---------|-------|
| GET | `/ai-quiz` | AI quiz generator | ai-quiz.ejs |
| POST | `/api/study/quiz/generate` | Generate quiz | requirePaid |
| POST | `/api/study/quiz/attempt` | Submit attempt | requirePaid |
| GET | `/study-quiz` | Quiz taking UI | study-quiz.ejs |
| GET | `/quiz-result` | Quiz results | quiz-result.ejs |
| GET | `/study-flashcards` | Flashcards | study-flashcards.ejs |
| POST | `/api/study/flashcards/generate` | Generate flashcards | requirePaid |

### CGPA (Premium-gated)
| Method | Path | Handler | Notes |
|--------|------|---------|-------|
| GET | `/cgpa` | Tracker UI | cgpa.ejs |
| POST | `/api/cgpa/courses` | Add course | requirePaid |
| POST | `/api/cgpa/courses/:id` | Update course | requirePaid |
| POST | `/api/cgpa/courses/:id/delete` | Delete course | requirePaid |
| POST | `/api/cgpa/semesters` | Add semester | requirePaid |
| POST | `/api/cgpa/forecast` | What-if forecast | requirePaid |
| POST | `/api/cgpa/ai-predict` | AI prediction | requirePaid |
| POST | `/api/cgpa/ai-whatif` | AI what-if | requirePaid |
| POST | `/api/cgpa/ai-chat` | AI chat advisor | requirePaid |
| GET | `/api/cgpa/transcript` | Transcript data | requirePaid |
| GET | `/api/cgpa/transcript/pdf` | PDF export | requirePaid |

### Community (Chat, Feed, Status, Friends)
| Method | Path | Handler | Notes |
|--------|------|---------|-------|
| GET | `/chat` | Chat list | chat.ejs |
| GET | `/chat/:id` | Conversation | chat-thread.ejs |
| GET | `/api/chat/conversations` | List conversations | |
| POST | `/api/chat/conversations` | Create conversation | |
| GET | `/api/chat/conversations/:id/messages` | Get messages | |
| POST | `/api/chat/conversations/:id/send` | Send message | Multer for media |
| POST | `/api/chat/conversations/:id/read` | Mark read | |
| POST | `/api/status` | Post status | Multer |
| GET | `/api/status/feed` | Status feed | |
| POST | `/api/feed` | Post feed item | Multer |
| GET | `/api/feed` | Feed list | |
| POST | `/api/feed/:id/like` | Like feed item | |
| GET | `/status` | Status page | status.ejs |
| GET | `/friends` | Friends list | friends.ejs |
| POST | `/api/friends/request` | Send request | |
| POST | `/api/friends/accept` | Accept request | |
| GET | `/api/friends` | List friends | |
| GET | `/api/friends/requests` | Pending requests | |

### Calls (Socket.IO)
| Method | Path | Handler | Notes |
|--------|------|---------|-------|
| GET | `/socket.io/socket.io.js` | Socket.IO client | Served from Express |
| WS | `/socket.io/` | Real-time signalling | **On Vercel — won't work reliably** |

### Gamification / XSP-equivalent
| Method | Path | Handler | Notes |
|--------|------|---------|-------|
| GET | `/daily-challenge` | Daily challenge | daily-challenge.ejs |
| GET | `/daily-task` | Daily task | daily-task.ejs |
| GET | `/challenges` | Challenges hub | challenges.ejs |
| POST | `/api/challenges/:id/join` | Join challenge | |
| GET | `/games` | Games hub | games.ejs |
| GET | `/games/chess` | Chess | games-chess.ejs |
| GET | `/games/sudoku` | Sudoku | games-sudoku.ejs |
| GET | `/games/crossword` | Crossword | games-crossword.ejs |
| GET | `/games/scramble` | Scramble | games-scramble.ejs |
| GET | `/holiday` | Holiday mode | holiday.ejs |
| POST | `/api/holiday/toggle` | Toggle holiday mode | |
| POST | `/api/holiday/goals` | Manage goals | |
| GET | `/skills` | Skills Centre | skills.ejs |
| GET | `/skills/:slug` | Skill path | skill-path.ejs |
| POST | `/api/skills/:slug/lessons/:lessonId/complete` | Complete lesson | |
| GET | `/wrapped` | Wrapped summary | wrapped.ejs |
| POST | `/api/wrapped/share` | Create share card | |

### Ambassador / Referral (Spec says REMOVE)
| Method | Path | Handler | Notes |
|--------|------|---------|-------|
| GET | `/ambassador/login` | Ambassador login | |
| POST | `/ambassador/login` | Ambassador auth | |
| GET | `/ambassador/dashboard` | Ambassador dashboard | |
| POST | `/ambassador/update-bank` | Bank details | |
| GET | `/refer` | Referral page | refer.ejs |
| GET | `/refer-dashboard` | Referral dashboard | refer-dashboard.ejs |
| GET | `/admin/ambassadors` | Admin ambassador mgmt | |
| POST | `/admin/add-ambassador` | Add ambassador | |

### Premium / Payments (Spec says REMOVE Premium)
| Method | Path | Handler | Notes |
|--------|------|---------|-------|
| GET | `/upgrade` | Upgrade page | upgrade.ejs |
| POST | `/paystack-webhook` | Paystack webhook | Raw body |
| GET | `/verify-payment` | Verify payment | |
| GET | `/migrate-premium` | Migration page | migrate-premium.ejs |
| POST | `/api/premium/migrate/lookup` | Lookup migration | |
| POST | `/api/premium/migrate/activate` | Activate migration | |

### Admin (13 templates)
| Method | Path | Handler | Notes |
|--------|------|---------|-------|
| GET | `/admin/login` | Admin login | |
| POST | `/admin/login` | Admin auth | |
| GET | `/admin/dashboard` | Admin dashboard | |
| GET | `/admin/users` | User management | |
| GET | `/admin/universities` | School mgmt | |
| POST | `/admin/universities/add` | Add school | |
| POST | `/admin/universities/ai-suggest` | AI suggest | |
| POST | `/admin/universities/config/:id` | Config school | |
| GET | `/admin/notifications` | Notification mgmt | |
| POST | `/admin/notifications/send` | Send notification | |
| GET | `/admin/coupons` | Coupon mgmt | |
| POST | `/admin/coupons/add` | Add coupon | |
| POST | `/admin/coupons/toggle/:id` | Toggle coupon | |
| POST | `/admin/coupons/delete/:id` | Delete coupon | |
| GET | `/admin/migrations` | Migration settings | |
| POST | `/admin/migrations/settings` | Migration config | |
| POST | `/admin/migrations/lock` | Lock school | |
| POST | `/admin/migrations/unlock` | Unlock school | |
| GET | `/admin/groups` | Group mgmt | |
| POST | `/admin/groups/create` | Create group | |
| POST | `/admin/groups/delete/:id` | Delete group | |
| POST | `/admin/groups/add-user` | Add to group | |
| POST | `/admin/groups/remove-user/:g/:u` | Remove from group | |
| GET | `/admin/email` | Email composer | |
| POST | `/admin/email/send` | Send email | |
| GET | `/admin/withdrawals` | Withdrawal mgmt | |
| POST | `/admin/withdrawals/update/:id` | Update withdrawal | |
| GET | `/admin/ambassadors` | Ambassador mgmt | |
| POST | `/admin/add-ambassador` | Add ambassador | |
| POST | `/admin/payout-complete/:id` | Complete payout | |
| GET | `/admin/library` | Library mgmt | |
| POST | `/admin/library/verify/:id` | Verify library item | |
| POST | `/admin/library/unverify/:id` | Unverify library item | |
| POST | `/admin/library/delete/:id` | Delete library item | |
| GET | `/admin/quiz-generator` | Quiz generator | |
| GET | `/admin/forms` | Form mgmt | |
| POST | `/admin/form-edit` | Edit form | |
| GET | `/admin/analytics` | Analytics | |
| GET | `/admin/db-manager` | DB manager | |
| GET | `/admin/suggestions` | Suggestions | |
| GET | `/admin/daily-manage` | Daily challenge mgmt | |
| GET | `/admin/renaissance` | Renaissance | |
| GET | `/admin/renaissance-print` | Print renaissance | |

### Notifications
| Method | Path | Handler | Notes |
|--------|------|---------|-------|
| GET | `/notifications` | Notification centre | student-notifications.ejs |
| GET | `/api/notifications/mine` | Get notifications | |
| POST | `/api/notifications/mine/read` | Mark read | |

---

## 5. Middleware & Auth

| Middleware | Purpose | Location |
|------------|---------|----------|
| `helmet()` | Security headers | app.js:554 |
| `express.json/urlencoded` | Body parsing | app.js:547-548 |
| `express.static` | Static files | app.js:549 |
| `session` (PG store) | Session management | app.js:565 |
| `isAuth` | Require login | app.js:~578 |
| `isStudent` | Require student role | app.js:~578 |
| `isAdmin` | Require admin role | app.js:~578 |
| `requirePaid` | Premium gate | app.js:~578 |
| `featureLock(feature)` | Feature flag gate | app.js:~578 |
| `rateLimit(max, window)` | In-memory rate limiting | app.js:46 |
| `asyncRoute` | Async error wrapper | app.js:73 |

**Issues:**
- In-memory rate limiter (not distributed)
- Session secret fallback to random (sessions die on restart)
- `requirePaid` and `featureLock` gate many features — **spec says FREE for students**
- Premium/ambassador/referral code throughout — **spec says REMOVE**

---

## 6. View Templates (50+ EJS files)

### Major Pages (by size)
| Template | Lines | Purpose |
|----------|-------|---------|
| `cgpa.ejs` | 97,176 | CGPA tracker (very large) |
| `chat-thread.ejs` | 49,342 | Conversation view |
| `chat.ejs` | 66,046 | Chat list |
| `timetable.ejs` | 43,493 | Timetable |
| `study-subtopic.ejs` | 48,740 | Lesson view |
| `study-session.ejs` | 37,723 | Study session |
| `ai-quiz.ejs` | 31,371 | AI quiz generator |
| `study-course.ejs` | 29,973 | Course workspace |
| `dashboard.ejs` | 39,146 | Student dashboard |
| `upgrade.ejs` | 47,500 | Upgrade page (premium) |

### Partials (14)
- `head.ejs` — HTML head, meta, CSS links
- `sidebar.ejs` — Desktop sidebar navigation
- `bottom-nav.ejs` — Mobile bottom navigation
- `app-drawer.ejs` — Mobile app drawer/menu
- `app-intro.ejs` — Onboarding intro
- `related-nav.ejs` — Contextual navigation
- `glass-kit.ejs` — Glassmorphism utilities
- `install-banner.ejs` — PWA install prompt
- `theme-toggle.ejs` — Dark/light toggle
- `loader.ejs` — Loading spinner
- `mathjax.ejs` / `tikzjax.ejs` — Math rendering
- `drawer-trigger.ejs` — Hamburger menu button

---

## 7. Client-Side Assets

| File | Size | Purpose |
|------|------|---------|
| `public/css/style.css` | ~64KB | All styles (monolithic) |
| `public/js/animations.js` | ~34KB | Animations, transitions |
| `public/sw.js` | ~8KB | Service worker (basic) |
| `public/manifest.json` | ~1KB | PWA manifest |

---

## 8. Gaps vs. Specification

### Critical Missing (Must Build)
| Spec Section | Feature | Current State |
|--------------|---------|---------------|
| 5.1-5.13 | AI Tutor full workspace | Partial (study, quiz, flashcards exist) |
| 5.3-5.4 | Document upload + AI extraction | Upload exists, **no AI extraction** |
| 5.5-5.6 | Lessons with teaching modes | **Missing** |
| 5.7-5.8 | Unified quiz/CBT engine | Partial (quiz exists, no CBT mode) |
| 5.9 | Quiz history linked to course/topic | Partial |
| 5.10 | Flashcards with spaced repetition | Basic flashcards only |
| 5.11 | AI Question Paper Scanner | **Missing** |
| 5.12 | Personal Academic Library | Library exists, not cross-course |
| 6.1-6.2 | Academic Intelligence + Exam Prep | Insights page exists, basic |
| 7 | CGPA Tracker (free, multi-scale) | Exists but **premium-gated** |
| 8.1-8.4 | Planner (timetable, reading, tasks, cal) | Separate pages, not unified |
| 9.1-9.4 | Community (feed, status, forums, msg) | Feed, status, chat exist; **forums missing** |
| 9.5 | **Real-time calls with video** | **Socket.IO on Vercel — broken** |
| 10 | XSP (missions, ledger, withdrawal) | XP ledger exists; **missions/withdrawal missing** |
| 11 | Smart Notifications + Device mgmt | Basic notifications only |
| 12 | Opportunities (WordPress API) | Basic opportunities, no API sync |
| 13 | Connect directory | **Missing** |
| 14.1 | Offline study mode | Basic SW only |
| 14.2 | Budget/Expense tracker | **Missing** |
| 15 | Student/Career Profile | Basic profile only |
| 16 | Admin Dashboard (10 areas) | Partial (13 templates, not unified) |
| 17 | UI/UX Redesign | Current UI inconsistent |
| 18 | Global Search | **Missing** |
| 19 | Technical Architecture | Monolithic app.js, no service layer |
| 20 | Security/Privacy | Partial |
| 21 | Performance/Accessibility | Not audited |
| 22 | **Remove Premium/Referral/Ambassador** | **Present throughout** |
| 23 | Data Migration | Migration script exists |
| 24 | Testing | Syntax check only |
| 25 | Delivery Strategy | Not started |
| 26 | Definition of Done | Not defined |
| 27 | Decisions Log | Not started |

### To Remove (Per Spec)
- Premium gating (`requirePaid`, `featureLock`)
- Paystack integration
- Ambassador system
- Referral system
- Coupon system
- All premium-specific routes and UI

### To Refactor
- Monolithic `app.js` (9,568 lines) → layered architecture
- Single `style.css` → token/component/utility structure
- Inline client JS → ES modules per feature
- Socket.IO on Vercel → separate persistent service
- File storage in PG → object storage (S3-compatible)
- In-memory rate limiter → Redis or distributed

---

## 9. Risk Assessment

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| Vercel + Socket.IO incompatibility | High | Certain | Move realtime to dedicated service |
| Premium code entangled everywhere | High | Certain | Systematic removal + tests |
| Missing AI provider abstraction | High | Certain | Build abstraction layer first |
| Monolithic app.js unmaintainable | High | Certain | Incremental extraction to services |
| Database schema incomplete | High | Certain | Design full schema before Phase 4 |
| File storage in PG not scalable | Medium | High | Migrate to S3-compatible storage |
| No test coverage | Medium | High | Add integration tests early |
| Single CSS file unmaintainable | Medium | High | Adopt token/component structure |

---

## 10. Recommended Phase 1 Outputs

1. **Route Map** — Complete CSV of all routes with middleware, handler, template
2. **Schema Diagram** — ERD of current vs. target schema
3. **Component Inventory** — Reusable EJS partials, CSS patterns, JS modules
4. **Migration Plan** — Table-by-table migration strategy with rollback
5. **Risk Register** — Prioritized technical debt with effort estimates
6. **Architecture Decision Log** — Key decisions (AI provider, realtime infra, storage)
7. **Test Baseline** — Current behavior snapshots for regression testing

---

## 11. Next Steps (Phase 2 Prep)

1. **Finalize navigation & page hierarchy** per Spec §4
2. **Create CSS design tokens** (colors, spacing, typography, radii, shadows)
3. **Build responsive application shell** (layouts: app, auth, admin)
4. **Implement theme + accessibility foundations** (dark/light, reduced-motion, focus-visible)
5. **Set up component library** (buttons, cards, forms, modals, navigation)
6. **Configure build tooling** (PostCSS, CSS nesting, minification)

---

*End of Phase 1 Audit*