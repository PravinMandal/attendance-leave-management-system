# Attendly — Attendance & Leave Management System

A full-stack attendance and leave management app for small teams. Employees punch in and out, track their working hours, check their attendance percentage and apply for leave. Admins review leave requests, manage employees and pull monthly attendance reports with date-wise filters.

Built with **React, Node.js, Express and MySQL**.

## Screenshots

| | |
|---|---|
| ![Login](screenshots/01-login.png) | ![Employee dashboard](screenshots/02-employee-dashboard.png) |
| Login | Employee dashboard |
| ![Checked in](screenshots/03-employee-checked-in.png) | ![Apply for leave](screenshots/06-apply-leave-modal.png) |
| Live timer while checked in | Applying for leave |
| ![Admin dashboard](screenshots/07-admin-dashboard.png) | ![Leave requests](screenshots/10-review-leave-modal.png) |
| Admin dashboard | Reviewing a leave request |
| ![Monthly report](screenshots/12-monthly-reports.png) | ![Attendance log](screenshots/11-attendance-log.png) |
| Monthly attendance report | Date-wise attendance log |

More in [`screenshots/`](screenshots): my attendance, my leaves, employee directory, admin leave requests and the mobile dashboard.

## Features

**Employee**
- Email + password login (JWT)
- One-click check-in / check-out with a live shift timer
- Working hours calculated automatically; under 4 hours is marked as a half day
- Monthly attendance view with present / half day / leave / absent summary and attendance percentage
- Apply for leave (casual, sick, earned, unpaid), see request status and cancel pending requests

**Admin**
- Dashboard with today's snapshot, pending approvals, last 7 days trend and department headcount
- Approve or reject leave requests with an optional comment
- Add, edit, deactivate and reactivate employees
- Attendance log filterable by date range, employee and status, with pagination
- Monthly attendance report per employee / department with CSV export

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, Vite, React Router, Axios, Recharts, Lucide icons |
| Backend | Node.js, Express 5, mysql2, JWT, bcryptjs, helmet, express-rate-limit |
| Database | MySQL 8 (mysql2 connection pool, transactions) |
| Tests | Node test runner + supertest (API), Playwright (browser E2E) |

## Project structure

```
.
├── backend/
│   ├── scripts/seed.js          # resets the database and inserts demo data
│   ├── src/
│   │   ├── config/              # env + MySQL pool
│   │   ├── controllers/         # request/response handling
│   │   ├── services/            # business logic and queries
│   │   ├── routes/              # Express route definitions
│   │   ├── middleware/          # auth, error handling
│   │   └── utils/               # date helpers, serializers, attendance summary
│   ├── tests/api.test.js        # 20 API integration tests
│   └── .env.example
├── frontend/
│   └── src/
│       ├── pages/employee/      # dashboard, my attendance, my leaves
│       ├── pages/admin/         # dashboard, employees, leave requests, logs, reports
│       ├── components/          # layout, modal, charts, pills, etc.
│       ├── context/             # auth + toast
│       └── api/                 # axios client
├── database/
│   ├── schema.sql               # database + tables
│   └── test-db.sql              # test database used by the API tests
├── e2e/
│   ├── tests/app.spec.js        # Playwright flows
│   └── screenshots.mjs          # captures the README screenshots
├── screenshots/
├── docker-compose.yml
└── README.md
```

## Getting started

### Prerequisites

- Node.js 20+
- MySQL 8 (or Docker)

### 1. Start MySQL

With Docker:

```bash
docker compose up -d
```

This starts MySQL on `localhost:3306` with the `attendance_db` database, an `attendance` user and the schema applied. The `attendance_test` database used by the tests is created too.

Using an existing MySQL server instead:

```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/test-db.sql
```

Make sure the `attendance` user exists with access to both databases, or adjust `DB_USER` / `DB_PASSWORD` in `backend/.env`.

### 2. Backend

```bash
cd backend
cp .env.example .env        # then set JWT_SECRET
npm install
npm run seed                # creates demo users, attendance and leave data
npm run dev                 # http://localhost:5000
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

Open `http://localhost:5173`. The Vite dev server proxies `/api` to `http://127.0.0.1:5000`.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@attendly.com` | `Admin@123` |
| Employee | `aarav@attendly.com` | `Employee@123` |
| Employee | `priya@attendly.com` | `Employee@123` |
| Employee | `rohan@attendly.com` | `Employee@123` |
| Employee | `sneha@attendly.com` | `Employee@123` |
| Employee | `kabir@attendly.com` | `Employee@123` |

The login page has **Admin demo** and **Employee demo** buttons that fill these credentials. Running `npm run seed` again resets the data to a fresh demo state.

## How it works

- **Check-in / check-out**: an employee can have one open session at a time, and one attendance record per day. Checking out computes the worked minutes and marks the day `present` (4 hours or more) or `half_day` (under 4 hours).
- **Leave**: dates must be today or later and the range must include at least one weekday. Leave days count weekdays (Mon–Fri) only. A request cannot overlap another pending or approved request for the same employee. Only pending requests can be cancelled.
- **Approval**: when an admin approves a request, each weekday in the range is inserted into the attendance table as `on_leave`. Existing attendance rows (for example a day the employee already worked) are left untouched. Check-in is disabled on an `on_leave` day.
- **Attendance percentage**: `(present + 0.5 × half_days) / working_days × 100`, where working days are Mon–Fri between `max(month start, join date)` and `min(month end, today)`. Weekend check-ins count toward total hours but not toward the percentage.
- **Absent days**: working days not covered by present, half day or approved leave.
- All dates and times use the server's local timezone.
- The login session is stored per browser tab (`sessionStorage`), so you can be signed in as an employee in one tab and as an admin in another.

## API overview

All endpoints are under `/api`. Protected routes expect `Authorization: Bearer <token>`.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/health` | Public | Health check |
| POST | `/auth/login` | Public | Login, returns JWT + user |
| GET | `/auth/me` | Any | Current user |
| GET | `/attendance/today` | Employee | Today's record and status |
| POST | `/attendance/check-in` | Employee | Start the day |
| POST | `/attendance/check-out` | Employee | End the day |
| GET | `/attendance/me?month=YYYY-MM` | Employee | Monthly records + summary |
| GET | `/attendance?from&to&employee_id&status&page&limit` | Admin | Attendance log with date-wise filters |
| POST | `/leaves` | Employee | Apply for leave |
| GET | `/leaves/me` | Employee | Own leave requests + counts |
| PATCH | `/leaves/:id/cancel` | Employee | Cancel a pending request |
| GET | `/leaves?status&leave_type&employee_id&from&to` | Admin | List leave requests |
| PATCH | `/leaves/:id/status` | Admin | Approve or reject |
| GET | `/admin/dashboard` | Admin | Dashboard counters, pending queue, trends |
| GET / POST | `/admin/employees` | Admin | List / create employees |
| PATCH | `/admin/employees/:id` | Admin | Update employee or toggle active |
| GET | `/admin/reports/monthly?month&employee_id&department` | Admin | Monthly attendance report |
| GET | `/admin/reports/monthly/export?month&employee_id&department` | Admin | Download report as CSV |

## Database

Three tables in `database/schema.sql`:

- `users` — employees and admins (`role`), profile fields, `is_active`, unique `email` and `employee_code`
- `attendance` — one row per employee per day, unique `(user_id, work_date)`, status `present | half_day | on_leave`
- `leave_requests` — date range, `total_days`, reason, status `pending | approved | rejected | cancelled`, reviewer info

## Tests

**API tests** (20 integration tests against the `attendance_test` database):

```bash
cd backend
npm test
```

**Browser end-to-end tests** (Playwright):

```bash
cd e2e
npm install
npx playwright install chromium      # skip if Chromium is already installed
npm test
```

The Playwright config starts the backend and a production build of the frontend automatically, and reseeds the demo data before each run. Tested flows: employee check-in → live timer → check-out, applying for leave and duplicate validation, admin approval, CSV report download, attendance log filters, employee add/edit/deactivate and mobile navigation.

**Screenshots**:

```bash
cd frontend && npm run build
cd ../e2e && npm run screenshots
```
