# MySV — Workforce Operations Management System

![Next.js](https://img.shields.io/badge/Next.js-16.4-000000?style=flat-square&logo=nextdotjs)
![React](https://img.shields.io/badge/React-19.3-20232A?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_%26_Auth-3ECF8E?style=flat-square&logo=supabase)
![Leaflet](https://img.shields.io/badge/Leaflet-Live_GPS_Map-199900?style=flat-square&logo=leaflet)

**MySV** is a full-stack, mobile-first web application for managing multi-outlet shift-based workforce operations, including live GPS & selfie attendance verification, outlet shift rostering, operational task delegation, daily outlet sales & settlement reporting, leave approval workflows, and confidential payslip distribution. Built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Supabase**.

---

## Table of Contents

- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Database Setup](#database-setup)
- [Test Accounts](#test-accounts)
- [Usage Guide](#usage-guide)
- [Project Structure](#project-structure)
- [Running the Application](#running-the-application)
- [Troubleshooting](#troubleshooting)
- [Documentation](#documentation)
- [License](#license)
- [Author](#author)
- [Acknowledgments](#acknowledgments)

---

## Features

### Role-Based Access & Security
- **Strict Portal Isolation** — Separate **Supervisor (`/sv/*`)** and **Worker (`/worker/*`)** portals enforced by Next.js middleware (`src/proxy.ts`), Supabase Auth, and PostgreSQL Row Level Security (RLS).
- **Deactivated Staff Lockout** — Deactivated workers are immediately blocked from signing in and redirected with a clear status notice.
- **Private Signed Storage** — Confidential PDF payslips and timestamped workplace selfie photos are stored in private Supabase buckets and served exclusively via short-lived signed URLs.

### Supervisor Portal (`/sv/*`)
- **Executive Dashboard** — Real-time KPI summary of active workers, today's shifts, pending leave approvals, flagged attendance incidents, and team notices.
- **Staff & Branch Management** — Provision and edit worker profiles, configure outlet GPS coordinates and geofence radii (`20m–5000m`), and inspect scalable branch staff directories built for 100+ staff per outlet.
- **Shift Schedule Timetable** — Weekly grid & list views filterable by **Outlet** (defaulting to Main Outlet) and **Morning / Evening** sessions, with PostgreSQL overlap conflict prevention (`23P01`), 1-click shift templates, and outlet-aware **Copy Last Week**.
- **Task Management** — Assign branch-wide or individual worker duties (`Stock Take`, `Transfer Out`, `Restock`, `Cleaning`, `Maintenance`, `Inspection`, `General`) with priorities, due dates, and completion notes.
- **Attendance Verification & Reporting** — Inspect live GPS punch-in/out records, detected street addresses, workplace selfies, worker remarks, and automatic flags for **Late Arrival** (≥ 1 min), **Early Punch-Out** (≥ 1 min), **Outside Radius**, or suspicious GPS. Export **Monthly Worker Attendance & Worked Hours Reports (PDF / Print & CSV)**.
- **Sales & Settlement Analytics** — Set or update monthly outlet sales targets anytime, track live MTD %, Conversion Rate, and Average Basket (ATV), monitor staff closing attribution in the UI, and export **Daily, Weekly, Monthly, & Yearly Sales Reports** with clean vector bar charts (**PDF / Print & CSV**, excluding staff names from reports).
- **Leave Requests** — Approve applications (with atomic cancellation of overlapping scheduled shifts) or reject using structured reason templates or a custom written reason.
- **Payslips & Announcements** — Upload verified monthly PDF salary statements and broadcast pinned operational notices.

### Worker Portal (`/worker/*`)
- **Live Attendance Verification (4-Step Clock-In / Clock-Out)** — Real-time Leaflet map that auto-refreshes GPS every **5 seconds** with a **Relocate My Location** button, auto-detected street address, remark box (mandatory outside branch radius), and live camera workplace selfie stamped with MYT date/time & GPS.
- **My Shifts & Personal Attendance Reports** — View upcoming and past shifts (`Morning` / `Evening` badges, actual punch times, daily worked hours) and download personal **Monthly Attendance & Worked Hours Reports (PDF / CSV)**.
- **Daily Settlement** — Submit or correct **Today's and Yesterday's** outlet closing figures (Traffic, Transactions, Sales RM), view Supervisor-set monthly targets (read-only) and live MTD progress, and generate outlet sales reports.
- **Tasks, Leave, Payslips & Notices** — Update task progress, apply for leave and view Supervisor rejection reasons, download confidential monthly PDF payslips, and read company announcements.

---

## Requirements

- **Node.js** 20.x or higher (includes `npm`)
- **Supabase Project** (Free tier or higher — provides PostgreSQL database, Auth, and private Storage)
- **Modern Web Browser** (Chrome, Edge, Safari, or Firefox — with Location/GPS & Camera permissions enabled for attendance testing)
- *(No Laragon, Apache, PHP, or local MySQL installation is required)*

---

## Installation

### Step 1: Clone the Repository

```bash
git clone https://github.com/Zahid-Hanafi/mysv.git
cd mysv
```

### Step 2: Install Dependencies

```bash
npm install
```

### Step 3: Configure Environment Variables

1. Copy the example environment file:
   ```bash
   cp .env.example .env.local
   ```

2. Edit `.env.local` and fill in your Supabase project credentials (found in **Supabase Dashboard → Project Settings → API**):

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
```

> **Note:** Keep `.env.local` private and never commit `SUPABASE_SERVICE_ROLE_KEY` to public repositories (`.env*` is already ignored by `.gitignore`).

---

## Database Setup

MySV uses **Supabase (PostgreSQL)** with **10 tables**, triggers, stored procedures (RPCs), Row Level Security (RLS), and **3 private storage buckets** (`payslips`, `attendance-evidence`, `sales-ledger`).

### Step 1: Run SQL Migrations

Open **Supabase Dashboard → SQL Editor → New query** and execute the migration files in order:

1. `supabase/migrations/001_init_mysv.sql` — Core schema (`branches`, `users`, `shifts`, `attendance_logs`, `leave_requests`, `payslips`, `announcements`), RLS, triggers, and RPCs
2. `supabase/migrations/002_tasks_module.sql` — Operational `tasks` table and RLS policies
3. `supabase/migrations/apply_003_004_005_combined.sql` — Attendance verification columns + `attendance-evidence` bucket, `leave_requests.rejection_reason`, and `branch_sales_targets` + `daily_sales_settlements` tables *(choose **Run and enable RLS** if prompted by Supabase)*

*(Individual migration files `003_attendance_verification.sql`, `004_leave_rejection_reason.sql`, and `005_sales_settlement_module.sql` are also included separately for granular deployments.)*

### Step 2: Seed Sample Data (Optional)

To populate a realistic full-year **January – December 2026** operational dataset (branches, staff, 1,200+ shifts, verified attendance logs, tasks, leave requests, real PDF payslips, announcements, and daily outlet sales settlements):

```bash
node scripts/seed.mjs
node scripts/seed_full_year_2026.mjs
node scripts/seed_sales_2026.mjs
```

---

## Test Accounts

### Supervisor Account

Use this account to access the **Supervisor Portal (`/sv/dashboard`)** and manage workers, outlets, shifts, tasks, attendance audits, monthly reports, sales targets, leave approvals, and payslips.

| Field    | Value           |
|----------|-----------------|
| Name     | Dato Hanafi     |
| Email    | `sv@mysv.demo`  |
| Password | `Password123!`  |

*(Note: Adjust credentials if you modified the password in Supabase Auth)*

---

### Worker Testing Account (Recommended)

This is a **pre-configured active staff account** for exploring all Worker Portal features (`/worker/dashboard`):
- Perform 4-step live GPS & selfie Clock-In / Clock-Out
- Submit or edit Today's / Yesterday's Daily Sales Settlement
- Complete assigned operational tasks and view shifts
- Download personal monthly attendance reports and PDF payslips

| Field    | Value                  |
|----------|------------------------|
| Name     | Nurul Aina             |
| Email    | `worker1@mysv.demo`    |
| Branch   | Shah Alam Main Outlet  |
| Password | `Password123!`         |

> **Tip:** Sign in as a **Worker** first to test live GPS + selfie Clock-In, submit a leave request, or record Today's daily sales settlement. Then sign in as the **Supervisor** (`sv@mysv.demo`) to review the selfie & GPS map, approve/reject the leave request with a reason, and generate PDF reports.

---

### Pre-configured Demo Accounts

The database is seeded across **3 retail outlets** (*Shah Alam Main Outlet*, *Subang Jaya Express Hub*, and *Petaling Jaya Retail Centre*) with full-year **2026** records:

| Role | Email | Status | Standard Password |
|---|---|---|---|
| Supervisor | `sv@mysv.demo` | Active | `Password123!` |
| Worker | `worker1@mysv.demo` – `worker5@mysv.demo` | Active | `Password123!` |
| Worker | `worker6@mysv.demo` *(Priya a/p Ramesh)* | **Deactivated** | `Password123!` *(Tests login lockout)* |

---

## Usage Guide

### Getting Started

1. Start the development server with `npm run dev`
2. Open the application at `http://localhost:3000`
3. Log in — the system automatically routes you to `/sv/dashboard` (Supervisor) or `/worker/dashboard` (Worker)

### For Supervisors (`/sv/*`)

1. **Dashboard** — Monitor daily KPIs, today's roster, and flagged attendance alerts
2. **My Workers & Branches** — Add/edit staff profiles, set outlet geofences, and search branch rosters
3. **Shifts** — Filter by outlet and Morning/Evening sessions, add shifts using quick templates, or copy last week's timetable
4. **Tasks** — Delegate branch-wide or worker-specific tasks and review completion notes
5. **Attendance** — Filter flagged, late, early-out, outside-radius, or remarked logs; inspect selfies & street addresses; approve/reject flags; and export monthly worked-hours reports
6. **Sales & Settlement** — Update monthly outlet targets, monitor daily closings & MTD %, and export Daily/Weekly/Monthly/Yearly reports with charts
7. **Leave Requests, Payslips & Announcements** — Review leave applications, upload PDF payslips, and post pinned notices

### For Workers (`/worker/*`)

1. **Dashboard** — Clock in/out using the live 5-second refreshing GPS map, auto-detected street address, remark box, and selfie verification
2. **My Shifts** — Review scheduled Morning/Evening shifts and download your personal monthly attendance report
3. **Daily Settlement** — Submit or correct Today's/Yesterday's outlet Traffic, Transactions, and Sales (RM), track MTD progress, and download outlet sales reports
4. **Tasks, Leave, Payslips & Notices** — Update task status, apply for leave (with visibility into supervisor rejection reasons), download PDF payslips, and read notices

### Workflow Examples

#### 1. Verified Attendance Punch & Monthly Report

1. Login as **Worker** (`worker1@mysv.demo`) and click **Clock In / Punch In** on `/worker/dashboard`
2. Confirm your live GPS pin on the map (auto-refreshes every 5s; click **Relocate** if needed), verify the detected street address, add a remark if outside the branch radius, capture your live selfie, and submit
3. Login as **Supervisor** (`sv@mysv.demo`) and open **Attendance (`/sv/attendance`)**
4. Click **View Photo** to inspect the timestamped selfie, click **Review** to approve/reject any flag, and click **Download Monthly Report** to preview and save the worker's total monthly worked hours as **PDF** or **CSV**

#### 2. Rejecting a Leave Request with Reason

1. Login as **Supervisor** and open **Leave Requests (`/sv/leave`)**
2. Locate a `Pending` request and click **Reject**
3. Select a preset reason template (or choose **Other** to type a custom reason) and confirm
4. When the worker views **Leave (`/worker/leave`)**, the rejected card clearly displays the supervisor's rejection reason

#### 3. Daily Outlet Sales Settlement & Report Export

1. Login as **Worker** and open **Daily Settlement (`/worker/sales`)**
2. Click **Submit / Edit Today's Closing**, enter **Traffic**, **Transactions**, and **Sales (RM)**, and save *(Today & Yesterday only; older dates are locked)*
3. Login as **Supervisor** and open **Sales & Settlement (`/sv/sales`)** to view the closing attribution (`Settled by ...`), live MTD %, Conversion Rate, ATV, and Daily Sales Bar Chart
4. Click **Generate Report**, select **Daily / Weekly / Monthly / Yearly**, and export as **PDF / Print** or **CSV** *(staff names are automatically excluded from exported reports)*

---

## Project Structure

```text
mysv/
├── public/                        # Static assets
├── scripts/                       # Idempotent Supabase database seed scripts
│   ├── seed.mjs                   # Base accounts, outlets, and initial records
│   ├── seed_full_year_2026.mjs    # Full Jan–Dec 2026 shifts, attendance, leave, tasks, payslips
│   └── seed_sales_2026.mjs        # Full Jan–Dec 2026 outlet sales targets & daily settlements
├── supabase/
│   └── migrations/                # Chronological PostgreSQL schema & RLS migrations (001–005)
├── src/
│   ├── proxy.ts                   # Auth session refresh, portal role guard & lockout enforcement
│   ├── app/
│   │   ├── globals.css            # Burgundy/Gold/Black/White theme tokens & Tailwind v4 base layer
│   │   ├── icon.svg               # Custom MySV vector shield favicon
│   │   ├── layout.tsx             # Root layout (Playfair Display & Inter fonts)
│   │   ├── login/                 # Authentication & password reset page
│   │   ├── sv/                    # Supervisor Portal (11 modules: dashboard, workers, branches, shifts, tasks, attendance, sales, leave, payslips, announcements, profile)
│   │   ├── worker/                # Worker Portal (8 modules: dashboard, shifts, tasks, sales, leave, payslips, announcements, profile)
│   │   └── api/                   # 15 Next.js Server Route Handlers (attendance, geocode, sales, leave, workers, payslips)
│   ├── components/
│   │   ├── attendance/            # Authenticated selfie photo lightbox modal
│   │   ├── sales/                 # Daily settlement form modal & multi-period sales report modal
│   │   ├── sv/                    # Supervisor shell, collapsible sidebar & monthly attendance report modal
│   │   ├── worker/                # Top bar, mobile bottom nav, live Leaflet GPS map & 4-step punch modal
│   │   └── ui/                    # MySVLogo, ConfirmDialog & Skeleton loaders
│   └── lib/
│       ├── supabase/              # Browser & SSR Server Supabase clients
│       ├── attendance-v2.ts       # Haversine geofence, late/early-out math & worked-hours formatters
│       ├── monthly-report-builder.ts # Monthly attendance & hours report aggregator
│       ├── leave-reason.ts        # Structured leave rejection templates & parser
│       ├── sales-store.ts         # Cloud PostgreSQL sales repository & MYT Today/Yesterday guard
│       ├── sales-charts.ts        # Vector SVG bar chart & funnel generators (UI + PDF print)
│       ├── sales-types.ts         # Sales KPI types & MYR formatters
│       ├── types.ts               # Core TypeScript domain models
│       └── utils.ts               # Malaysia timezone (Asia/Kuala_Lumpur) date/time helpers
├── .env.example                   # Environment variable template (copy to .env.local)
├── MYSV_HANDOVER_REPORT_A_TO_Z.md # Complete A-to-Z technical architecture & handover report
├── next.config.ts                 # Next.js configuration
├── package.json                   # Project dependencies and npm scripts
└── tsconfig.json                  # TypeScript configuration
```

---

## Running the Application

### Local Development (Recommended)

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. Press `Ctrl + C` in the terminal to stop the server.

### Testing on Mobile Phone (Same Wi-Fi Network)

1. Run `npm run dev` on your laptop
2. Find your laptop's local IPv4 address (`ipconfig` on Windows, e.g. `192.168.x.x`)
3. Open `http://<your-laptop-ip>:3000` on your phone browser

### Production Build (Local Preview)

```bash
npm run build
npm run start
```

### Cloud Deployment (Vercel + Supabase)

1. Push the repository to GitHub (`.env.local` is ignored automatically)
2. Import the repository at [vercel.com](https://vercel.com)
3. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` under **Project Settings → Environment Variables**
4. Deploy — Vercel provides automatic HTTPS so live mobile GPS and WebRTC selfie camera work seamlessly on any smartphone anywhere

---

## Troubleshooting

1. **Missing Supabase Environment Variables / Auth Error**
   - Verify `.env.local` exists in the root directory with valid `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`
   - Restart `npm run dev` after editing `.env.local`

2. **Live Camera or GPS Blocked on Mobile LAN IP**
   - Mobile browsers restrict live WebRTC (`getUserMedia`) on non-HTTPS local IPs (`http://192.168.x.x:3000`). Use the built-in **Take Selfie / Camera Capture** fallback button inside the attendance modal, or deploy to Vercel for HTTPS.

3. **Port 3000 Already in Use**
   - Close any existing `npm run dev` terminal (`Ctrl + C`), or start on another port:
     ```bash
     npx next dev -p 3001
     ```

4. **Database Tables Not Showing in Supabase**
   - Make sure all SQL scripts in `supabase/migrations/` (`001`, `002`, and `apply_003_004_005_combined.sql`) have been executed in **Supabase Dashboard → SQL Editor** with Row Level Security enabled.

---

## Documentation

For an exhaustive deep-dive into every PostgreSQL column, RLS policy, API endpoint, mathematical formula, and seeded dataset metric, see [MYSV_HANDOVER_REPORT_A_TO_Z.md](./MYSV_HANDOVER_REPORT_A_TO_Z.md).

---

## License

This project is developed for educational purposes as part of a university assignment.

---

## Author

**Muhammad Zahid Hanafi**
- Email: zahidhanafi52@gmail.com
- GitHub: [Zahid-Hanafi](https://github.com/Zahid-Hanafi)

---

## Acknowledgments

- [Next.js Framework](https://nextjs.org/)
- [Supabase](https://supabase.com/)
- [Tailwind CSS](https://tailwindcss.com/)
- [Leaflet Maps](https://leafletjs.com/)
- [Lucide Icons](https://lucide.dev/)
