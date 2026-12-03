# AcademiaPortal — College Attendance & Academic ERP System
### Full-Stack MERN Application (`React 19 + Vite + Tailwind CSS v4` & `Node.js + Express 5 + MongoDB`)

A role-based academic ERP system for higher-education institutions covering department-scoped academic setup, semester batch management, all-or-nothing Excel student intake, schedule-gated attendance with a 48-hour edit window, CBCS grading/SGPA gating with a 48-hour lock window, analytics, in-app notifications, and official PDF/Excel exports.

---

## 🏗️ System Architecture

```
AcademiaPortal
├── frontend/                  # React 19 + Vite 8 + Tailwind CSS v4 SPA
│   ├── src/api/               # Axios clients (auth, admin, academic, attendance, marks, reports, notifications)
│   ├── src/context/           # AuthContext (JWT + silent refresh) & ToastContext
│   ├── src/layouts/           # AppLayout with Navbar & role-aware Sidebar
│   └── src/pages/
│       ├── admin/             # AdminDashboard, AcademicSetupPage (3-level drill-down), UserManagementPage
│       ├── faculty/           # FacultyDashboard (live synced), ClassAttendancePage, MarksEntryPage
│       ├── student/           # StudentDashboard, StudentAttendance (Grid/Table), StudentPerformance, Notifications
│       └── profile/           # Universal Profile & Password Security
│
└── backend/                   # Express 5 REST API (MVC + Service Layer)
    └── src/
        ├── controllers/       # Route orchestration & response formatting
        ├── services/          # Business logic, bulk validation, transactions, PDF/Excel streams
        ├── models/            # 13 Mongoose schemas with compound unique indexes
        ├── middleware/        # JWT protect, RBAC authorize, express-validator, multer, error handling
        ├── utils/             # ApiResponse, ApiError, gradeCalculator, studentValidator
        └── scripts/           # seedDatabase.js, seedAdmin.js, resetKeepAdmin.js
```

---

## 🛠️ Technology Stack

### Frontend
| Technology | Purpose |
|---|---|
| **React 19** & **React Router v7** | Component UI and role-protected routing |
| **Vite 8** | Fast HMR dev server and production bundler |
| **Tailwind CSS v4** | Obsidian/teal/indigo/amber responsive design system |
| **Axios** | HTTP client with JWT interceptor & refresh token handling |
| **Recharts** & **Lucide React** | Academic analytics charts and UI iconography |

### Backend
| Technology | Purpose |
|---|---|
| **Node.js (v18+)** & **Express.js v5** | ES Module API server |
| **MongoDB** & **Mongoose v9** | Document database, compound indexes, aggregation pipelines |
| **JWT (`jsonwebtoken`)** & **bcryptjs** | Access/refresh token rotation & cost-12 password hashing |
| **Multer** & **ExcelJS** | `.xlsx`/`.xls` upload parsing, template generation, and exports |
| **PDFKit** | Official Student Grade Card & Attendance Roster PDFs |
| **express-validator**, **Helmet**, **CORS**, **express-rate-limit** | Validation, security headers, CORS, and rate limiting |

---

## ✨ Key Workflows & Business Rules

### 1. Hierarchical Admin Academic Setup
`Department` $\to$ `Academic Session` $\to$ `Batch & Students`
* **Department-Scoped Sessions**: Academic sessions (e.g. `2026-2027`) belong to a specific department (`{ departmentId, label }` unique index), allowing each department to manage its own sessions and `isCurrent` term independently.
* **Student Intake (1st Semester)**:
  * **Manual Entry** & **All-or-Nothing Bulk Excel Upload** (supporting drag-and-drop `.xlsx`/`.xls` and a downloadable `.xlsx` template).
  * Both manual creation and Excel bulk upload share the exact same 8-field validator (`Full Name`, `Email`, `Password`, `Roll Number`, `Enrollment Number`, `Admission Year`, optional `Phone Number`, optional `Guardian Name`) and automatically assign the selected Department, Academic Session, and **1st Semester**.
  * **Strict All-or-Nothing Import**: Every row is validated for types, formats, in-file duplicates, and database duplicates before any write occurs. If any row fails, **0 records** are saved and a detailed summary (`totalRecords`, `importedCount`, `failedCount`, `duplicateCount`, and row-by-row errors) is returned.
* **Single-Batch-Per-Session Rule**:
  * Each Academic Session under a Department can have **only one active Batch** (`1–8` semester) at a time (`{ departmentId, academicSessionId }` unique index).
  * To create a new semester batch in that session, the Admin deletes the existing batch first (which cleans up that batch's subjects/enrollments while keeping all students in the session).
  * Creating a batch automatically updates `currentSemester` for all active students in that session and enrolls them in every subject added inline inside the Batch Setup modal. Faculty assignment is performed per batch subject.

### 2. User Directory & Access Control
* Department-wise filter dropdown alongside **Faculty & Staff**, **Students**, and **Administrators** tabs, semester filter, and active/inactive status filter.
* Admin can **create Faculty/HOD accounts**, **toggle login access**, **edit any Student or Faculty/HOD details**, and **delete Student or Faculty/HOD accounts** (with automatic cleanup of linked records; Admin accounts are protected).

### 3. Faculty Portal & 48-Hour Edit Windows
* **Live Faculty Dashboard**: Syncs assigned courses, class sessions (`total` & `submitted`), and distinct enrolled students directly from MongoDB via `GET /api/v1/faculty/dashboard`.
* **Schedule-Gated Class Attendance**:
  * Faculty cannot mark attendance until a **Class Session** is scheduled for the course.
  * Submitting attendance immediately **closes the class schedule** (`status: "completed"`, `isAttendanceSubmitted: true`, `attendanceSubmittedAt`) and opens a **48-hour edit window** (with live countdown in UI and strict backend `403` enforcement after 48h).
* **Examinations & CBCS Marks**:
  * Faculty can schedule assessments, upload marks, and lock examinations with a **48-hour grace period** for edits before permanent freeze.

### 4. Student Portal & SGPA / Report Card Gating
* **Automated Batch Enrollment**: Students are enrolled automatically by Admin batch setup (self-enrollment routes and registration windows have been removed).
* **Subject-Wise Attendance Board**: Compact responsive **Grid** and **Table** patterns featuring analytical progress bars, 75% eligibility markers, and course filters.
* **Strict SGPA & Report Card PDF Gating**: Un-evaluated subjects show as `PENDING` instead of defaulting to `0 / F`. Semester **SGPA** and **Download Report Card PDF** remain locked until every enrolled subject in that semester has received marks.

---

## 👥 Role-Based Access Control (RBAC) Matrix

| Domain / Resource | ADMIN | HOD | FACULTY | STUDENT |
|---|:---:|:---:|:---:|:---:|
| **Directory Read / Edit / Delete / Toggle** | ✅ Full | ❌ Blocked | ❌ Blocked | ❌ Blocked |
| **Departments & Dept-Scoped Sessions** | ✅ Full | ❌ Blocked | ❌ Blocked | ❌ Blocked |
| **Student Manual Intake & Excel Import** | ✅ Full | ❌ Blocked | ❌ Blocked | ❌ Blocked |
| **Batch & Batch-Subject Management** | ✅ Full | ❌ Blocked | ❌ Blocked | ❌ Blocked |
| **Faculty Assignment to Subjects** | ✅ Full | ✅ Dept Only | ❌ Blocked | ❌ Blocked |
| **Faculty Live Dashboard** | ✅ View | ✅ Own | ✅ Own | ❌ Blocked |
| **Class Schedule & Attendance Submit** | ✅ Full | ✅ Dept Only | ✅ Assigned Only | ❌ Blocked |
| **Closed Attendance Edit (48h Window)** | ✅ Full | ✅ Dept Only | ✅ Assigned Only | ❌ Blocked |
| **Exam Scheduling, Marks & Lock (48h)** | ✅ Full | ✅ Dept Only | ✅ Assigned Only | ❌ Blocked |
| **Attendance, Grades/SGPA & PDF Transcript** | ✅ All | ✅ All | ✅ All | ✅ Own Only (IDOR Protected) |

---

## 🗄️ Database Collections (13 Collections)

1. **`users`**: Authentication credentials (`name`, `email`, `password`, `role`, `avatar`, `isActive`, `refreshToken`).
2. **`students`**: Student profile (`userId`, `rollNumber`, `enrollmentNumber`, `departmentId`, `admissionSessionId`, `admissionYear`, `currentSemester`, `phone`, `guardianName`, `status`).
3. **`faculties`**: Faculty profile (`userId`, `employeeId`, `departmentId`, `designation`, `subjects`, `phone`, `qualification`).
4. **`departments`**: Academic departments (`name`, `code`, `description`, `hod`, `isActive`).
5. **`academicsessions`**: Department-scoped academic years (`departmentId`, `label`, `startDate`, `endDate`, `isCurrent`, `isActive`; unique `{ departmentId, label }`).
6. **`batches`**: Active semester cohort per session (`departmentId`, `academicSessionId`, `semester`, `subjects`, `isActive`; unique `{ departmentId, academicSessionId }`).
7. **`subjects`**: Batch-scoped subjects (`name`, `code`, `departmentId`, `academicSessionId`, `batchId`, `semester`, `credits`, `subjectType`, `assignedFaculty`; unique `{ code, batchId }`).
8. **`enrollments`**: Student-subject-session enrollments (`studentId`, `subjectId`, `academicSessionId`, `semester`, `status`).
9. **`classsessions`**: Scheduled lectures (`subjectId`, `facultyId`, `academicSessionId`, `date`, `startTime`, `endTime`, `topic`, `room`, `status`, `isAttendanceSubmitted`, `attendanceSubmittedAt`, `lastAttendanceEditedAt`).
10. **`attendances`**: Roll-call records (`studentId`, `classSessionId`, `subjectId`, `status`, `isCorrected`, `correctedBy`, `correctedAt`).
11. **`examinations`**: Assessments (`name`, `examType`, `subjectId`, `academicSessionId`, `semester`, `maximumMarks`, `passMarks`, `weightage`, `isLocked`, `lockedAt`, `lockedBy`).
12. **`marks`**: Examination scores (`studentId`, `examinationId`, `subjectId`, `obtainedMarks`, `isAbsent`, `remarks`, `enteredBy`, `lastModifiedBy`).
13. **`notifications`**: In-app alerts (`recipientId`, `title`, `message`, `type`, `isRead`, `relatedEntity`).

---

## 🚀 Quick Start Guide

### 1. Prerequisites
* **Node.js** v18.0.0+
* **MongoDB** running locally (`mongodb://localhost:27017/college_attendance_tracker`) or MongoDB Atlas

### 2. Backend Setup
```bash
cd backend
npm install
```

Create `backend/.env`:
```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://localhost:27017/college_attendance_tracker

JWT_ACCESS_SECRET=your_super_secret_access_key_min_64_chars
JWT_REFRESH_SECRET=your_super_secret_refresh_key_min_64_chars
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

CORS_ORIGIN=http://localhost:3000
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=10000
```

Database seeding scripts (run inside `backend/`):
```bash
# Option A: Start with a clean database containing ONLY the Admin account (admin@college.com / Admin@1234)
npm run seed:reset

# Option B: Create default admin only if missing (non-destructive)
npm run seed:admin

# Option C: Populate sample demo departments, sessions, batches, faculty, and students
npm run seed
```

Start backend dev server (Port `5000`):
```bash
npm run dev
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev       # Starts Vite dev server at http://localhost:3000
```

Production frontend build check:
```bash
npm --prefix frontend run build
```

---

## 📖 API Endpoints Reference (`/api/v1`)

### Authentication (`/auth`)
* `POST /check-email`, `POST /login`, `POST /refresh-token`, `POST /logout`
* `GET /me`, `PATCH /profile`, `POST / PATCH /change-password`
* `POST /forgot-password`, `PATCH /reset-password/:token`

### Administrator (`/admin`)
* **Departments**: `GET /departments`, `POST /departments`
* **Sessions**: `GET /sessions`, `POST /sessions`, `PATCH /sessions/:sessionId/toggle-active`, `PATCH /sessions/:sessionId/set-current`
* **Students**: `GET /students`, `POST /students`, `PATCH /students/:studentId`, `GET /students/excel-template`, `POST /students/bulk-upload`
* **Faculty**: `GET /faculty`, `POST /faculty`
* **Directory Users**: `GET /users`, `GET /users/:userId`, `PATCH /users/:userId`, `DELETE /users/:userId`, `PATCH /users/:userId/toggle-status`

### Faculty (`/faculty`)
* `GET /dashboard` — Live synced courses, class sessions, and enrolled student counts
* `GET /profile`, `PATCH /profile`, `GET /:facultyId`

### Academic, Batches & Subjects (`/academic`)
* `GET /batches`, `POST /batches`, `DELETE /batches/:batchId`
* `POST /subjects`, `GET /subjects`, `GET /subjects/:subjectId`, `PATCH /subjects/:subjectId`, `POST /subjects/:subjectId/assign-faculty`
* `GET /sessions`, `GET /my-assigned-subjects`
* `POST /enrollments`, `POST /enrollments/batch`, `GET /enrollments/subject/:subjectId`, `GET /enrollments/my-subjects`, `GET /enrollments/student/:studentId`

### Attendance (`/attendance`)
* `POST /sessions`, `GET /sessions`, `GET /sessions/:sessionId`
* `POST /submit` — Submit attendance & close schedule
* `PATCH /sessions/:sessionId/records` — Bulk edit closed-session attendance within **48 hours**
* `PATCH /:attendanceId/correct` — Single-record audit correction within **48 hours**
* `GET /subject/:subjectId/summary`, `GET /my-attendance`, `GET /my-summary`, `GET /my-recovery`, `GET /student/:studentId/summary`, `GET /student/:studentId/predictive-recovery`, `GET /student/:studentId`, `GET /shortage`

### Marks & Examinations (`/marks`)
* `POST /examinations`, `GET /examinations`, `GET /examinations/:examId`, `GET /examinations/:examId/results`, `PATCH /examinations/:examId/lock`
* `POST /submit`, `PATCH /:marksId` (enforces 48-hour grace window after exam lock)
* `GET /my-performance`, `GET /student/:studentId/performance`, `GET /report/my-report`, `GET /report/student/:studentId`

### Analytics, Notifications & Exports (`/analytics`, `/notifications`, `/reports`)
* `GET /analytics/department/:departmentId`, `GET /analytics/subject/:subjectId`, `GET /analytics/cohort`, `GET /analytics/risk-detection`
* `GET /notifications`, `PATCH /notifications/:notificationId/read`, `PATCH /notifications/read-all`, `DELETE /notifications/:notificationId`
* `GET /reports/pdf/my-report-card`, `GET /reports/pdf/student/:studentId`, `GET /reports/pdf/subject/:subjectId/attendance`, `GET /reports/excel/subject/:subjectId/attendance`, `GET /reports/excel/examination/:examId/results`
* `GET /health` — Server & MongoDB health check
