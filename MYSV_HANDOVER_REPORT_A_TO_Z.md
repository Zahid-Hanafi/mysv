# MySV — Workforce Operations Management System
## Complete Technical Handover & Architecture Report (A to Z)

**Last Updated:** 30 December 2026  
**Project Status:** Production / Final Submission Ready (Verified `tsc --noEmit` 0 errors, all 19 UI pages & 15 API routes live `200 OK`)  
**Tech Stack:** Next.js `16.4.6` (App Router, Turbopack) • React `19.3.0` • TypeScript 5 • Tailwind CSS v4 • Leaflet `1.9.4` • Supabase (Auth, PostgreSQL with RLS, RPCs, Private Storage) • Lucide React  
**Timezone Standard:** `Asia/Kuala_Lumpur` (MYT / UTC+8)  
**Target Audience:** Project Evaluators / Lecturers, Technical Leads, Developers, and AI Models taking over or extending MySV.

---

## 1. Project Overview & Business Domain

**MySV** is a full-stack, mobile-first Workforce Operations & Retail Branch Management web application engineered for multi-outlet shift-based businesses operating in Malaysia (`UTC+8`).

The platform enforces strict role separation between two portals:
1. **Supervisor Portal (`/sv/*`)**: Executive oversight and branch management — KPI dashboard, staff provisioning & profile editing, outlet geofence configuration, scalable branch rosters (100+ staff ready), outlet-filtered Morning/Evening shift rostering, branch-wide & individual task delegation, live GPS + selfie attendance auditing with monthly worked-hours reporting, daily outlet sales & target management with Daily/Weekly/Monthly/Yearly visual reports, leave approval (with automatic overlapping shift cancellation) & structured rejection reasons, PDF payslip distribution, and pinned company notices.
2. **Worker Portal (`/worker/*`)**: Daily operational self-service — live MYT shift dashboard, tamper-resistant 4-step verified Clock-In/Clock-Out (5-second live GPS map, auto-detected street address, remark box, live timestamped workplace selfie), personal shift roster & monthly attendance report downloads, operational tasklist execution, Today/Yesterday outlet daily sales settlement & MTD tracking, leave applications with visibility into supervisor rejection reasons, encrypted PDF payslip downloads, and team announcements.

---

## 2. Visual Identity & Design System

MySV implements a unified, modern corporate aesthetic inspired by refined retail hospitality branding across both desktop and mobile viewports (`src/app/globals.css`, `src/app/layout.tsx`, `src/components/ui/MySVLogo.tsx`, `src/app/icon.svg`):

### 2.1 Brand Color Palette (`:root` CSS Variables)
| Token | Hex | Usage |
|---|---|---|
| `--primary-burgundy` | `#721C24` | Primary brand headers, sidebar, primary CTAs, active highlights |
| `--primary-burgundy-hover` | `#58151C` | Button hover states & gradient depth |
| `--primary-burgundy-light` | `#FDF2F4` | Soft tinted badges, morning shift cards, active surface accents |
| `--secondary-gold` | `#D4AF37` | Brand shield accents, borders, active indicators, progress bars |
| `--secondary-gold-dark` | `#856404` | High-contrast gold typography on light backgrounds |
| `--secondary-gold-light` | `#FEF9E7` | Evening shift cards, warning/remark boxes, report totals |
| `--black` | `#000000` | Primary body text & clock-out CTA |
| `--white` | `#ffffff` | Card surfaces & form inputs |
| `--background` | `#F7F4EF` | Warm cream application canvas |
| `--border` | `#E8E1D6` | Clean subtle card & table borders |

### 2.2 Typography & Layout Standards
- **Headings**: `Playfair Display` (`--font-heading`) loaded via `next/font/google`.
- **Body & UI Controls**: `Inter` (`--font-inter`) with `tabular-nums` on financial/hour KPIs.
- **Brand Favicon & Mark**: Custom vector MySV shield emblem in `src/app/icon.svg` and `src/components/ui/MySVLogo.tsx`.
- **Responsive Navigation**:
  - **Supervisor**: Collapsible fixed desktop sidebar + mobile slide-out drawer controlled by the header burger button (`src/components/sv/SVShell.tsx`, `src/components/sv/SVSidebar.tsx`).
  - **Worker**: Sticky burgundy top bar on desktop (`WorkerTopBar.tsx`) and fixed 7-tab bottom navigation bar on mobile (`WorkerBottomNav.tsx`) with safe-area padding (`.pb-safe`).
- **Tailwind CSS v4 Cascade Protection**: Default `input, textarea, select` styling is wrapped inside `@layer base` in `src/app/globals.css` so Tailwind utility classes (`pl-*`, `pr-*`, `p-*`) always override cleanly without text/icon collisions.

---

## 3. System Architecture & Dependencies

```
┌──────────────────────────────────────────────────────────────────────┐
│              Frontend (Next.js 16.4.6 App Router / React 19.3)       │
│  - Tailwind CSS v4 (@tailwindcss/turbopack) + Brand Theme Tokens     │
│  - Leaflet 1.9.4 interactive live GPS maps (client dynamic, ssr:false)│
│  - Vector SVG Report Charts (shared between live UI & PDF printing)  │
│  - Route Protection & Role Isolation via src/proxy.ts (Middleware)   │
└───────────────────────────────┬──────────────────────────────────────┘
                                │
             ┌──────────────────┴──────────────────┐
             ▼                                     ▼
┌─────────────────────────────────┐   ┌─────────────────────────────────┐
│  15 Next.js Server API Routes   │   │  Supabase Browser / SSR Clients │
│  (src/app/api/*)                │   │  - Cookie-authenticated sessions│
│  - Authenticated via SSR cookie │   │  - Scoped Row Level Security    │
│  - Privileged writes via        │   │  - Postgres RPC calls           │
│    SUPABASE_SERVICE_ROLE_KEY    │   │                                 │
└───────────────┬─────────────────┘   └────────────────┬────────────────┘
                │                                      │
                └──────────────────┬───────────────────┘
                                   ▼
        ┌──────────────────────────────────────────────────────┐
        │             Supabase Cloud Backend                   │
        │  - Supabase Auth (Email/Password + Recovery)         │
        │  - 10 PostgreSQL Tables (all RLS enabled)            │
        │  - Triggers (column protection, timestamps)          │
        │  - Stored Procedures / RPCs (leave cancellation etc.)│
        │  - 3 Private Storage Buckets:                        │
        │    1. 'payslips' (PDF statements)                    │
        │    2. 'attendance-evidence' (Selfie photos)          │
        │    3. 'sales-ledger' (Cloud JSON backup ledger)      │
        └──────────────────────────────────────────────────────┘
```

### 3.1 Core Dependencies (`package.json`)
| Package | Version | Purpose |
|---|---|---|
| `next` | `16.4.6` | App Router framework, Turbopack, Route Handlers (`experimental.agentUpgrade: "security"`) |
| `react` / `react-dom` | `19.3.0` | UI rendering engine |
| `@supabase/ssr` | `^0.12.7` | Next.js Server & Browser cookie-based auth clients |
| `@supabase/supabase-js` | `^2.118.0` | Database queries, Storage signed URLs, Admin auth API |
| `leaflet` / `@types/leaflet` | `^1.9.4` / `^1.9.23` | Real-time interactive GPS geofence map (Carto Voyager tiles) |
| `lucide-react` | `^1.61.0` | Consistent vector icon system |
| `date-fns` | `^4.4.0` | Date helpers |
| `react-hook-form` / `zod` | `^7.90.0` / `^4.6.7` | Validation & form utilities |
| `tailwindcss` / `@tailwindcss/turbopack` | `^4` | Utility CSS styling engine |

---

## 4. Complete Database Schema & Storage Architecture

SQL migrations are maintained chronologically in `supabase/migrations/`:
1. `001_init_mysv.sql` — Core tables (`branches`, `users`, `shifts`, `attendance_logs`, `leave_requests`, `payslips`, `announcements`), triggers, RLS policies, and RPCs.
2. `002_tasks_module.sql` — Operational `tasks` table, RLS, and `updated_at` trigger.
3. `003_attendance_verification.sql` — Extended columns on `attendance_logs` + `attendance-evidence` storage bucket.
4. `004_leave_rejection_reason.sql` — `rejection_reason` column on `leave_requests`.
5. `005_sales_settlement_module.sql` — `branch_sales_targets` and `daily_sales_settlements` tables with indexes & constraints.
6. `apply_003_004_005_combined.sql` — Combined migration applied to the live Supabase database with RLS enabled.

### 4.1 PostgreSQL Extensions
- `pgcrypto` — UUID primary keys (`gen_random_uuid()`).
- `btree_gist` — GiST exclusion constraint preventing overlapping active shifts per worker.

### 4.2 All 10 Live PostgreSQL Tables

#### 1. `public.branches`
Stores retail outlet metadata and circular geofence definitions.
- Columns: `id (UUID PK)`, `sv_id (FK -> users)`, `name`, `latitude`, `longitude`, `geofence_radius_meters (20..5000, default 100)`, `created_at`.

#### 2. `public.users`
1:1 profile linked to `auth.users(id)`.
- Columns: `id (UUID PK)`, `name`, `email (UNIQUE)`, `phone`, `role ('sv' | 'worker')`, `sv_id (FK -> users)`, `branch_id (FK -> branches)`, `is_active`, `created_at`.
- Constraint: `chk_worker_must_have_sv` enforces every worker has a valid `sv_id` and supervisors have `sv_id IS NULL`.
- Trigger: `trg_protect_user_columns` blocks client-side tampering with `role`, `sv_id`, `email`, and worker self-updates to `is_active` / `branch_id`.

#### 3. `public.shifts`
Scheduled work shifts per worker & outlet.
- Columns: `id (UUID PK)`, `worker_id`, `sv_id`, `branch_id`, `start_at (TIMESTAMPTZ)`, `end_at (TIMESTAMPTZ)`, `status ('scheduled' | 'completed' | 'cancelled')`, `created_at`.
- Constraints: `chk_shift_duration (end_at > start_at)` and `excl_no_overlapping_worker_shifts` (PostgreSQL `23P01` overlap protection where `status = 'scheduled'`).

#### 4. `public.attendance_logs` *(Upgraded in Migration 003)*
Full GPS, street address, selfie evidence, punctuality, and supervisor review audit trail.
- Core Columns: `id`, `shift_id (UNIQUE)`, `worker_id`, `clock_in_time`, `clock_in_lat`, `clock_in_lng`, `clock_in_accuracy_m`, `clock_in_distance_m`, `clock_in_within_radius`, `clock_out_time`, `clock_out_lat`, `clock_out_lng`, `clock_out_accuracy_m`, `clock_out_distance_m`, `clock_out_within_radius`, `flagged_for_review`, `correction_reason`, `correction_status ('none' | 'pending' | 'approved' | 'rejected')`, `created_at`.
- Extended Columns (Migration `003`):
  - `clock_in_address (TEXT)`, `clock_out_address (TEXT)`
  - `clock_in_photo_url (TEXT)`, `clock_out_photo_url (TEXT)` *(Storage path inside `attendance-evidence`)*
  - `clock_in_remark (TEXT)`, `clock_out_remark (TEXT)`
  - `is_late (BOOLEAN)`, `late_minutes (INTEGER)`
  - `is_early_out (BOOLEAN)`, `early_out_minutes (INTEGER)`
  - `sv_review_note (TEXT)`, `reviewed_at (TIMESTAMPTZ)`

#### 5. `public.leave_requests` *(Upgraded in Migration 004)*
Staff leave applications and supervisor decisions.
- Columns: `id`, `worker_id`, `sv_id`, `start_date (DATE)`, `end_date (DATE >= start_date)`, `reason`, **`rejection_reason (TEXT)`**, `status ('pending' | 'approved' | 'rejected')`, `created_at`, `reviewed_at`.

#### 6. `public.payslips`
Metadata for encrypted monthly salary PDFs.
- Columns: `id`, `worker_id`, `uploaded_by`, `pay_period (YYYY-MM)`, `file_url`, `uploaded_at`.
- Constraint: `UNIQUE (worker_id, pay_period)`.

#### 7. `public.announcements`
Supervisor operational bulletins.
- Columns: `id`, `sv_id`, `title`, `content`, `pinned (BOOLEAN)`, `created_at`.

#### 8. `public.tasks` *(Migration 002)*
Outlet-wide (`assigned_to IS NULL`) or worker-specific operational task tracking.
- Columns: `id`, `sv_id`, `branch_id`, `assigned_to`, `title`, `description`, `category ('stock_take' | 'transfer_out' | 'restock' | 'cleaning' | 'maintenance' | 'inspection' | 'general')`, `priority ('low' | 'medium' | 'high' | 'urgent')`, `status ('pending' | 'in_progress' | 'completed' | 'cancelled')`, `due_date`, `completed_at`, `completed_by`, `notes`, `created_at`, `updated_at`.

#### 9. `public.branch_sales_targets` *(New in Migration 005)*
Monthly outlet sales targets controlled exclusively by Supervisors.
- Columns: `id`, `sv_id`, `branch_id`, `target_month (VARCHAR(7) YYYY-MM)`, `target_amount (NUMERIC(12,2) >= 0)`, `updated_by`, `updated_by_name`, `created_at`, `updated_at`.
- Constraint: `UNIQUE (branch_id, target_month)`.

#### 10. `public.daily_sales_settlements` *(New in Migration 005)*
Daily outlet closing metrics with staff closing attribution.
- Columns: `id`, `sv_id`, `branch_id`, `settlement_date (DATE)`, `traffic (INTEGER >= 0)`, `transaction_count (INTEGER >= 0)`, `sales_amount (NUMERIC(12,2) >= 0)`, `notes`, `submitted_by`, `submitted_by_name`, `updated_by`, `updated_by_name`, `created_at`, `updated_at`.
- Constraint: `UNIQUE (branch_id, settlement_date)`.

### 4.3 Private Supabase Storage Buckets
| Bucket | Visibility | Contents | Access Pattern |
|---|---|---|---|
| `payslips` | Private | `{worker_id}/{YYYY-MM}.pdf` | Server-validated upload (`%PDF-`, ≤ 5MB); 60-second signed URLs via `/api/payslips/[id]/signed-url` |
| `attendance-evidence` | Private | `{worker_id}/{shift_id}/{action}_{ts}.jpg` | Timestamp/GPS-stamped selfies uploaded via `/api/worker/attendance/punch`; 10-minute signed URLs via `/api/attendance/[id]/photo` |
| `sales-ledger` | Private | `{sv_id}/targets.json`, `{sv_id}/settlements_{year}.json` | Automatic cloud fallback/backup layer managed by `src/lib/sales-store.ts` (automatically uses PostgreSQL tables once `005` is applied) |

### 4.4 Stored Procedures / RPCs
- `review_leave_request_rpc(p_leave_id, p_decision)`: Atomically updates leave status and, on approval, automatically cancels overlapping scheduled shifts in `Asia/Kuala_Lumpur`, returning `cancelled_shifts_count`.
- `is_my_worker(target_worker_id)`: RLS ownership check helper.
- *(Legacy RPCs `clock_in_out_rpc`, `submit_attendance_correction_rpc`, `review_attendance_correction_rpc` remain in Postgres for backward compatibility while active attendance traffic is mediated by the richer Next.js Server API routes below.)*

---

## 5. Complete API Endpoints Reference (15 Route Handlers)

All routes reside under `src/app/api/`, authenticate the caller via `createServerSupabase()`, enforce strict role & ownership checks, and use `SUPABASE_SERVICE_ROLE_KEY` for privileged writes or private storage access.

| Endpoint | Method | Role | Purpose & Key Business Rules |
|---|---|---|---|
| `/api/geocode/reverse` | `GET` | Authenticated | Reverse-geocodes live GPS `(lat, lng)` to human-readable Malaysian street addresses via OpenStreetMap Nominatim (primary) + BigDataCloud (secondary fallback) with an in-memory ~11m grid cache. |
| `/api/worker/attendance/punch` | `POST` | Worker | Multipart (`FormData`) Clock-In / Clock-Out endpoint. Validates live GPS, uploads workplace selfie to `attendance-evidence`, computes Haversine distance, enforces remark when outside geofence, applies **minute-exact Late (`>= 1m`) & Early Punch-Out (`>= 1m`)** and suspicious GPS (`> 500m` accuracy) flagging, and marks shift `completed` on clock-out. |
| `/api/attendance/[id]/photo` | `GET` | Owner Worker or Assigned SV | Generates a 10-minute signed URL for `type=clock_in` or `type=clock_out` selfie photo evidence. |
| `/api/sv/attendance/review` | `POST` | Supervisor (`sv`) | Reviews flagged or remarked attendance logs (`approved` clears active flag; `rejected` keeps violation flagged) and stores optional `sv_review_note` + `reviewed_at`. |
| `/api/sv/attendance/report` | `GET` | Supervisor (`sv`) | Generates full monthly worker attendance statement (`worker_id`, `month=YYYY-MM`) with exact worked hours (e.g., `93 hours and 42 minutes`), decimal payroll hours, scheduled vs actual hours, overtime/undertime, punctuality score, and approved leave days. |
| `/api/worker/attendance/report` | `GET` | Worker | Generates personal monthly attendance & worked hours statement (`month=YYYY-MM`), strictly locked to the logged-in worker's own `user.id`. |
| `/api/sv/leave/review` | `POST` | Supervisor (`sv`) | Calls `review_leave_request_rpc` for atomic shift cancellation on approval; enforces mandatory `rejection_reason` on rejection and persists cleanly to `leave_requests.rejection_reason`. |
| `/api/sales/overview` | `GET` | SV or Worker | Returns accessible branches, per-outlet MTD summaries (`mtd_sales`, `month_target`, `mtd_percentage`, `conversion_rate`, `avg_transaction_value`, `today_settlement`, `yesterday_settlement`), and daily settlement logs (including UI staff attribution). |
| `/api/sales/settlement` | `POST` | SV or Worker | Creates or edits a daily outlet settlement. **Strictly enforces Today & Yesterday ONLY (MYT)** — rejects dates older than yesterday or future dates. Workers are restricted to their assigned branch. |
| `/api/sales/targets` | `POST` | Supervisor (`sv`) ONLY | Sets or updates `branch_sales_targets` for any outlet and month (`YYYY-MM`) at any time. Returns `403 Forbidden` for workers. |
| `/api/sales/report` | `GET` | SV or Worker | Generates **Daily, Weekly, Monthly, or Yearly** sales report payloads with explicit titles + year (e.g., `Daily Report — 2026`, `Yearly Report — 2026`), MTD %, KPIs, chart series, and outlet breakdowns. **Strictly strips all staff names** from every report field. |
| `/api/sv/workers/create` | `POST` | Supervisor (`sv`) | Creates Supabase Auth user + `public.users` row assigned to caller's `sv_id` and validated branch. |
| `/api/sv/workers/update` | `POST` | Supervisor (`sv`) | Updates Auth credentials (email, optional password reset) and protected `public.users` fields via service role. |
| `/api/sv/payslips/upload` | `POST` | Supervisor (`sv`) | Validates `YYYY-MM`, ≤ 5MB, `application/pdf` MIME, and `%PDF-` magic bytes; uploads to private `payslips` bucket and upserts metadata. |
| `/api/payslips/[id]/signed-url` | `GET` | Owner Worker or Assigned SV | Generates a 60-second signed URL to view/download a confidential PDF payslip. |

---

## 6. Supervisor Portal (`/sv/*`) — All 11 Modules

1. **Dashboard (`/sv/dashboard`)**:
   - 4 top KPI cards (`Total Workers`, `Today's Shifts`, `Pending Leave`, `Flagged Attendance`).
   - Today's Shifts operational feed, Flagged Attendance Incidents box (showing accurate Late / Early Out / Outside Radius / Remark badges), Pending Leave preview, Team Notices, and Direct Reports grid.
2. **My Workers (`/sv/workers`)**:
   - Searchable & filterable (`All`, `Active`, `Inactive`) staff cards.
   - **Add Worker** modal, **Edit Worker** modal (name, email, phone, branch assignment, optional password reset, active toggle), and Deactivate/Reactivate confirmation dialogs.
3. **Branches (`/sv/branches`)**:
   - Create, edit, and delete outlets with latitude/longitude, live browser GPS capture, Google Maps link, and configurable geofence radius (`20m – 5000m`).
   - **Scalable Branch Staff Directory Modal** (designed for 100+ staff per outlet) with real-time search, `All / Active / Inactive` tabs, scrollable viewport, and clickable phone/email actions.
4. **Shifts (`/sv/shifts`)** *(Upgraded with Outlet & Session Monitoring)*:
   - **Scalable Outlet Selector Dropdown**: Auto-defaults to Main/HQ outlet (`Shah Alam Main Outlet`), with instant switching to any branch or `All Outlets (Combined Overview)`.
   - **Morning (`< 12:00 PM`) & Evening (`>= 12:00 PM`) Session Filter**: Quick session filter pills, daily Morning (`☀️`) and Evening (`🌙`) headcount badges in the weekly grid header, color-coded cards, hover `+ Morning` / `+ Evening` quick add buttons, and 1-click shift templates inside the Create Shift modal.
   - **Outlet-Aware Copy Last Week**: Clones non-cancelled shifts from the previous week for the selected outlet while safely skipping `23P01` overlaps.
   - *(Note: `/sv/schedule` redirects to `/sv/shifts`.)*
5. **Tasks (`/sv/tasks`)**:
   - Create, edit, filter, and monitor operational duties (`Stock Take`, `Transfer Out`, `Restock`, `Cleaning`, `Maintenance`, `Inspection`, `General`) with priority tags (`Low`, `Medium`, `High`, `Urgent`).
   - Supports **Branch-Wide** (`assigned_to = NULL`) or **Specific Worker** targeting and overdue highlighting.
6. **Attendance (`/sv/attendance`)** *(Major Overhaul)*:
   - Filterable by **Month (`Jan–Dec 2026` / All)**, **Worker**, and **Quick Status Chips** (`All`, `Needs Review`, `Flagged`, `Late`, `Early Out`, `Outside Radius`, `Has Remark`).
   - Displays both Clock-In and Clock-Out timestamps, geofence compliance & distance, GPS accuracy, **detected street addresses** with Google Maps links, **Worked Duration** (`⏱ 8h 30m worked`), and **View Punch-In Photo / View Punch-Out Photo** lightbox buttons (`AttendancePhotoModal.tsx`).
   - **Remark Preview & Full Remark Modal**: Displays a `Remark` badge and inline preview; truncates long remarks (> 110 chars) cleanly with a **View Full Remark** dialog.
   - **Supervisor Review Modal**: Inspect detected flags, worker remarks, and selfie photos; record an optional supervisor note; click **Approve & Clear Flag** or **Reject / Keep Flagged**.
   - **Download Monthly Report Button** (`MonthlyAttendanceReportModal.tsx`): Preview any worker's full monthly attendance & worked hours (e.g., `93 hours and 42 minutes` + decimal payroll hours, overtime/undertime, punctuality score, leave days) and export via **PDF / Print** (hidden iframe, popup-blocker safe) or **Excel CSV**.
7. **Sales & Settlement (`/sv/sales`)** *(New Module)*:
   - Consolidated & per-outlet MTD KPI cards (**MTD Total Sales**, **Month Target & MTD %**, **Transactions & ATV**, **Traffic & Conversion Rate**).
   - Per-outlet cards with **1-click Edit Month Target** (exclusive to SV, editable anytime), Today/Yesterday closing status pills, and live Daily Sales Bar Chart.
   - **Daily Settlement Log** showing closing metrics and staff closing attribution (`Settled by Zahid Hanafi`) with Edit button enabled strictly for Today & Yesterday (older dates locked).
   - **Generate Sales Report Modal** (`SalesReportModal.tsx`): Generate **Daily**, **Weekly**, **Monthly**, or **Yearly** reports for any outlet or All Outlets Consolidated, complete with explicit report title + year, timestamp, clean vector SVG bar charts (no cluttered target line), KPIs, breakdown tables (**zero staff names inside reports**), **PDF / Print**, and **CSV** download.
8. **Leave Requests (`/sv/leave`)** *(Upgraded with Rejection Reasons)*:
   - Filter tabs (`Pending`, `Approved`, `Rejected`, `All Requests`).
   - **Approve** triggers atomic overlapping shift cancellation.
   - **Reject** opens the **Reject Leave Request Modal** with a **6-template Rejection Reason Dropdown** plus **`Other (Write custom reason...)`** which reveals an auto-focused custom text box before submitting.
   - Displays both **Staff Leave Reason** and **Rejection Reason** clearly on rejected cards.
9. **Payslips (`/sv/payslips`)**:
   - Filterable by **Worker** and **Pay Period (`YYYY-MM`)**.
   - Upload verified PDF salary statements (max 5MB) and preview/download via temporary signed links.
10. **Announcements (`/sv/announcements`)**:
    - Create, pin/unpin, and delete company notices broadcast to all assigned workers.
11. **Profile (`/sv/profile`)**:
    - Supervisor profile overview, operational statistics, and password reset request trigger.

---

## 7. Worker Portal (`/worker/*`) — All 8 Modules

1. **Dashboard (`/worker/dashboard`)** *(Major Attendance Overhaul)*:
   - Live ticking `Asia/Kuala_Lumpur` clock, Today's Shift card, Quick Actions (`Daily Settlement`, `My Tasks`, `My Shifts`, `Apply Leave`), Assigned Supervisor contact card (`Call SV` / `Email SV`), and Announcements preview.
   - **4-Step Verified Clock-In / Clock-Out Modal** (`AttendancePunchModal.tsx` + `LiveAttendanceMap.tsx`):
     1. **Live Real-Time Map (Auto-Refreshes Every 5s)**: Leaflet map displaying the branch geofence boundary and the worker's live GPS position (`maximumAge: 0, enableHighAccuracy: true`) updating every **5 seconds** to prevent spoofing/stale-location clock-ins, with a **Relocate My Location** button, **View Branch & Me**, and Google Maps link. Live status strip warns in real time if **Late** (on Clock-In), **Early Punch-Out** (on Clock-Out), or **Outside Branch Radius**.
     2. **Auto-Detected Street Address**: Read-only address box populated automatically via `/api/geocode/reverse`.
     3. **Remark / Location Note**: Required when outside branch geofence radius; recommended when late or punching out early; optional otherwise.
     4. **Live Workplace Selfie Evidence**: Opens live camera (`getUserMedia` with front/rear camera toggle + native mobile `capture="user"` fallback for HTTP LAN testing), stamps captured JPEG with live MYT date/time & GPS verification bar, previews with Retake option, and uploads with the punch.
   - After punching, workers see their punch-in/out times, punctuality/early-out badges, detected addresses, total worked duration today, supervisor review notes, and can inspect their own selfies.
2. **My Shifts (`/worker/shifts`)** *(Upgraded with Report Generator)*:
   - Filter by `Upcoming`, `Past`, or `All` + Month selector (`Jan–Dec 2026`).
   - Displays `Morning Shift` / `Evening Shift` badges, actual Punch-In/Out times, and daily worked hours on completed shifts.
   - **Download Attendance Report** button opens `MonthlyAttendanceReportModal` in `worker` mode so staff can review and download their own monthly attendance & worked hours (**PDF / Print** or **CSV**).
   - *(Note: `/worker/schedule` redirects to `/worker/shifts`.)*
3. **Tasks (`/worker/tasks`)**:
   - View personal and branch-wide duties (`Active`, `Completed`, `All`), start tasks (`pending → in_progress`), and complete tasks with resolution notes.
4. **Daily Settlement (`/worker/sales`)** *(New Module)*:
   - Displays the worker's assigned outlet **Month Target (Read-Only — Set by Supervisor)** and live auto-calculated **MTD Sales & MTD %** progress bar + MTD Traffic, Transactions, Conversion %, and ATV.
   - **Today's Closing** and **Yesterday's Closing** cards allowing submission or typo correction strictly for **Today & Yesterday ONLY**.
   - **Outlet Closing History** showing who settled each day (`Settled by ...`) with older dates locked.
   - **Generate Sales Report** button for Daily/Weekly/Monthly/Yearly reports scoped to the worker's assigned outlet (no worker names in reports).
5. **Leave (`/worker/leave`)** *(Upgraded)*:
   - Submit new leave requests (start date, end date, reason) and track status.
   - Rejected leave cards prominently display the **Supervisor Rejection Reason**.
6. **Payslips (`/worker/payslips`)**:
   - View all monthly salary statements and download securely via 60-second signed PDF links.
7. **Announcements (`/worker/announcements`)**:
   - Full list of pinned and recent supervisor notices.
8. **Profile (`/worker/profile`)**:
   - Personal profile, assigned outlet details, supervisor contact links, and password reset trigger.

---

## 8. Key Business Logic & Mathematical Rules

| Rule | Implementation File | Exact Formula / Behavior |
|---|---|---|
| **Late Arrival Rule** | `src/lib/attendance-v2.ts` (`calculateLateMinutes`) | Minute-floor comparison: `Math.max(0, Math.floor(clockInMs / 60000) - Math.floor(shiftStartMs / 60000))`. Shift `10:00`: punch at `10:00:00–10:00:59` = `0m` (**On Time**); punch at `10:01:00+` = `>= 1m` (**Late & Flagged**). |
| **Early Punch-Out Rule** | `src/lib/attendance-v2.ts` (`calculateEarlyLeaveMinutes`) | Minute-floor comparison: `Math.max(0, Math.floor(shiftEndMs / 60000) - Math.floor(clockOutMs / 60000))`. Shift ends `5:00 PM`: punch out at `5:00 PM+` = `0m` (**Full Shift**); punch out at `4:59 PM` or earlier = `>= 1m` (**Early Out & Flagged**). |
| **Worked Duration Math** | `src/lib/attendance-v2.ts` (`calculateWorkedMinutes`) | `Math.max(0, Math.floor(clockOutMs / 60000) - Math.floor(clockInMs / 60000))` so displayed `HH:MM` punch times always sum identically to the report total (e.g., `93 hours and 42 minutes`). |
| **Geofence & Suspicious GPS** | `src/lib/attendance-v2.ts` (`calculateHaversineMeters`) | Haversine great-circle distance in meters. Flagged if `distance > branch.geofence_radius_meters` OR `accuracy_m > 500m`. |
| **Sales MTD %** | `src/app/api/sales/overview`, `report` | `(Cumulative Month Sales / Outlet Month Target) × 100`. |
| **Conversion Rate (%)** | `src/lib/sales-types.ts`, `sales/report` | `(Transactions / Traffic) × 100`. Measures % of visitors who made a purchase. |
| **Average Basket (ATV)** | `src/lib/sales-types.ts`, `sales/report` | `Total Sales (RM) / Number of Transactions`. Average spend per customer receipt. |
| **Settlement Edit Window** | `src/lib/sales-store.ts` (`isDateEditableMYT`) | Strictly allows `settlement_date === todayMYT \|\| settlement_date === yesterdayMYT`. All other dates return `400 Bad Request`. |
| **Report Privacy Isolation** | `src/app/api/sales/report/route.ts` | Staff closing names (`submitted_by_name`, `updated_by_name`) are displayed in the web UI audit log ONLY and strictly omitted from all Daily/Weekly/Monthly/Yearly report payloads, PDFs, and CSVs. |

---

## 9. Complete Codebase File Map

### 9.1 Core Shared Libraries (`src/lib/`)
- `src/lib/attendance-v2.ts` — Haversine math, late/early-out rules, worked-hours formatters, unified attendance metadata parser.
- `src/lib/monthly-report-builder.ts` — Server aggregator powering both SV & Worker monthly attendance reports.
- `src/lib/leave-reason.ts` — Preset leave rejection templates and `parseLeaveReason` helper.
- `src/lib/sales-types.ts` — Sales & Settlement TypeScript models and MYR/number formatters (`formatRM`, `formatRMCompact`).
- `src/lib/sales-store.ts` — Dual-mode cloud repository (uses PostgreSQL `branch_sales_targets` & `daily_sales_settlements` tables natively, with automatic `sales-ledger` Storage fallback) + MYT Today/Yesterday date guard.
- `src/lib/sales-charts.ts` — Pure vector SVG bar chart & daily MTD/conversion funnel generators shared between live React UI and Print/PDF exports.
- `src/lib/types.ts` — Shared TypeScript interfaces (`User`, `Branch`, `Shift`, `AttendanceLog`, `LeaveRequest`, `Payslip`, `Announcement`, `Task`).
- `src/lib/utils.ts` — MYT (`Asia/Kuala_Lumpur`) date/time formatting and status badge utilities.
- `src/lib/supabase/client.ts` & `src/lib/supabase/server.ts` — Browser & Server SSR Supabase clients.
- `src/proxy.ts` — Next.js 16 session refresh, role route guard (`/sv/*` vs `/worker/*`), and deactivated worker lockout.

### 9.2 Shared Reusable Components (`src/components/`)
- `src/components/attendance/AttendancePhotoModal.tsx` — Authenticated selfie photo lightbox modal.
- `src/components/worker/LiveAttendanceMap.tsx` — Dynamically loaded Leaflet real-time GPS & geofence map.
- `src/components/worker/AttendancePunchModal.tsx` — 4-step worker clock-in/out verification modal.
- `src/components/sv/MonthlyAttendanceReportModal.tsx` — Unified SV/Worker monthly attendance report preview + iframe PDF/Print & CSV exporter.
- `src/components/sales/DailySettlementModal.tsx` — Today/Yesterday outlet closing form with live MTD/ATV/Conversion preview.
- `src/components/sales/SalesReportModal.tsx` — Daily/Weekly/Monthly/Yearly sales report modal with SVG charts + PDF/Print & CSV exporter.
- `src/components/sv/SVShell.tsx` & `src/components/sv/SVSidebar.tsx` — Responsive Supervisor shell & navigation.
- `src/components/worker/WorkerTopBar.tsx` & `src/components/worker/WorkerBottomNav.tsx` — Desktop & Mobile Worker navigation.
- `src/components/ui/MySVLogo.tsx`, `ConfirmDialog.tsx`, `Skeleton.tsx` — Brand shield logo, confirmation dialogs, and loading skeletons.

---

## 10. Live 2026 Seeded Dataset & Demo Accounts

The live Supabase project contains a clean, consistent full-year **January – December 2026** operational dataset (seeded via `scripts/seed_full_year_2026.mjs` and `scripts/seed_sales_2026.mjs`):

| Table | Live Row Count | Coverage |
|---|---|---|
| `users` | **10** | 1 Supervisor + 9 Workers (8 active, 1 inactive for testing deactivation enforcement) |
| `branches` | **3** | *Shah Alam Main Outlet* (30m), *Subang Jaya Express Hub* (30m), *Petaling Jaya Retail Centre* (20m) |
| `shifts` | **1,242** | Jan – Dec 2026 across all outlets, including active shifts today (`30 Dec 2026`) |
| `attendance_logs` | **1,179** | Verified logs normalized into native columns (on-time, late, early-out, outside-radius, reviewed & pending) |
| `tasks` | **25** | Jan – Dec 2026 (`completed`, `in_progress`, `pending`, `cancelled`; branch-wide & individual) |
| `leave_requests` | **28** | Jan 2026 – Jan 2027 (`approved`, `rejected` with native `rejection_reason`, `pending`) |
| `payslips` | **93** | Jan – Dec 2026 actual valid `%PDF-1.4` files stored in private `payslips` bucket |
| `announcements` | **11** | Jan – Dec 2026 pinned & operational notices |
| `branch_sales_targets` | **36** | 3 outlets × 12 months (`2026-01` – `2026-12`) |
| `daily_sales_settlements` | **1,090** | `2026-01-01` through `2026-12-30` across all 3 outlets |

### Primary Demo Credentials
- **Supervisor (`sv`)**: `sv@mysv.demo` (**Dato Hanafi**)
- **Active Workers (`worker`)**: `zahid@mysv.demo` (**Zahid Hanafi** — Shah Alam Main Outlet), `worker1@mysv.demo` (**Nurul Aina**), `worker2@mysv.demo` (**Amirul Hakim**), `worker3@mysv.demo` (**Siti Sarah** — Subang Jaya), `worker4@mysv.demo` (**Muhammad Danish**), `worker5@mysv.demo` (**Tan Wei Loon** — Petaling Jaya), `kamal@mysv.demo` (**Kamal Jamal**)
- **Deactivated Worker (Security Test)**: `worker6@mysv.demo` (**Priya a/p Ramesh** — blocked on login with deactivation notice)

---

## 11. Local Development, Network Access & Deployment Guide

### 11.1 Environment Variables (`.env.local`)
```ini
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
```

### 11.2 Running Locally (No Laragon/Apache Required)
Because MySV uses Next.js's built-in Node.js server + Cloud Supabase (unlike legacy PHP/CakePHP apps requiring Laragon/Apache/MySQL), start it directly from the project folder:
```powershell
npm install
npm run dev
# Desktop: http://localhost:3000
# Stop server: Ctrl + C
```
- **Mobile Testing on Same Wi-Fi**: Access `http://<laptop-lan-ip>:3000` (note: mobile browsers restrict WebRTC `getUserMedia` on non-HTTPS LAN IPs, so the selfie modal automatically provides a native `capture="user"` camera fallback button).

### 11.3 Production Cloud Deployment (Recommended: Vercel + Supabase)
- Unlike static GitHub Pages (which cannot execute Next.js Server API routes), deploy directly to **Vercel** (free Hobby tier):
  1. Push the repository to GitHub (`.env.local` is gitignored).
  2. Import the repository on [vercel.com](https://vercel.com), add the 3 environment variables from `.env.local`, and deploy.
  3. Vercel automatically provides HTTPS (enabling full mobile GPS + live WebRTC camera on any smartphone anywhere in the world).

---

## 12. Engineering Notes & Checklist for Future Developers

1. **Next.js 16 Conventions**: Dynamic Route Handler `params` are async (`const { id } = await context.params`), and route middleware lives in `src/proxy.ts`. Consult `node_modules/next/dist/docs/` before modifying framework internals.
2. **Explicit Foreign Key Hints**: Always join `users` and `branches` with `!users_branch_id_fkey` to avoid PostgREST `PGRST201` ambiguity.
3. **Never Run `next build` While `next dev` Is Running**: Running production builds directly onto `.next/` while Turbopack `next dev` is live can invalidate dev server chunks; use `npx next typegen` + `npx tsc --noEmit` during active dev sessions, or stop `next dev` before running `npm run build`.
4. **Timezone Consistency**: Always compute dates, shift windows, punctuality minutes, and settlement Today/Yesterday rules in `Asia/Kuala_Lumpur` (`UTC+8`).
5. **Security Boundaries**: Keep all admin writes (`users` edits, `attendance_logs`, `branch_sales_targets`, `daily_sales_settlements`, signed storage URLs) inside Next.js Server API routes after verifying `userSupabase.auth.getUser()` and role/ownership checks.
