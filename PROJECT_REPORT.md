# Project Report Reference — AcademiaPortal (College Attendance & Academic ERP System)

This document summarizes the **System Architecture**, **Software Requirements**, and **COCOMO Cost Estimation** for the **AcademiaPortal** full-stack MERN application.

---

## 1. System Architecture (Technology Used in the Project)

**AcademiaPortal** is built using a **3-Tier Client–Server Architecture** based on the **MERN Stack** (MongoDB, Express.js, React, Node.js):

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│  1. PRESENTATION TIER (Frontend SPA — frontend/)                            │
│     • React 19 + Vite 8 + React Router v7 + Tailwind CSS v4                 │
│     • Recharts (analytics charts) + Lucide React (icons)                    │
│     • Context API (AuthContext, ToastContext) + Axios HTTP Clients          │
│     • Dev Server on Port 3000 (proxies /api → http://localhost:5000)        │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │ REST / JSON over HTTP (/api/v1/*)
┌──────────────────────────────────▼──────────────────────────────────────────┐
│  2. APPLICATION TIER (Backend REST API — backend/src/)                      │
│     • Node.js (ES Modules) + Express.js v5 (MVC + Service Layer)            │
│     • Security Pipeline: Helmet → CORS → Rate Limiter → Body/Cookie Parsers │
│     • Auth & RBAC: JWT Access/Refresh Tokens, bcryptjs, express-validator   │
│     • Controllers → Services → File/Export Engines (Multer, ExcelJS, PDFKit)│
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │ Mongoose v9 ODM
┌──────────────────────────────────▼──────────────────────────────────────────┐
│  3. DATA TIER (Database — MongoDB)                                          │
│     • 13 Mongoose Schemas with Compound Unique Indexes & References         │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 1.1 Presentation Tier (Frontend — `frontend/`)
- **Entry & Routing (`frontend/src/App.jsx`)**: Built with **React 19** (`19.3.1`) and **React Router DOM v7** (`7.18.5`). Implements role-protected routing via `ProtectedRoute` across four roles (`admin`, `hod`, `faculty`, `student`) inside a shared `AppLayout` (Navbar + role-aware Sidebar).
- **Build & Bundling (`frontend/vite.config.js`)**: Uses **Vite v8** (`8.3.6`) with `@vitejs/plugin-react` for Hot Module Replacement (HMR) during development and optimized static bundle generation (`dist/`). The Vite dev server runs on port `3000` and proxies `/api` requests to the backend on port `5000`.
- **Styling & Visualization**: Uses **Tailwind CSS v4** (`4.3.5` via `@tailwindcss/vite`), **Lucide React** for iconography, and **Recharts** for academic and attendance analytics charts.
- **API Communication & State**: `AuthContext` and `ToastContext` manage authentication state and UI feedback, while modular API clients in `frontend/src/api/` (`axiosClient.js`, `authApi.js`, `adminApi.js`, `academicApi.js`, `attendanceApi.js`, `marksApi.js`, `analyticsApi.js`, `notificationApi.js`, `reportApi.js`) use **Axios** with JWT access/refresh token handling.

### 1.2 Application Tier (Backend — `backend/src/`)
- **Startup & Lifecycle (`backend/src/server.js`)**: Loads environment variables (`dotenv`), establishes the MongoDB connection (`backend/src/config/db.js`) before accepting HTTP requests, and handles `SIGTERM`, `unhandledRejection`, and `uncaughtException` events for clean shutdowns.
- **Middleware & Security Pipeline (`backend/src/app.js`)**:
  1. `helmet` — HTTP security headers.
  2. `cors` — Cross-Origin Resource Sharing (`credentials: true` for cookies).
  3. `express-rate-limit` — Request rate limiting on `/api`.
  4. `express.json` & `express.urlencoded` — Payload parsing (`10mb` limit).
  5. `cookie-parser` — Parses HTTP-only refresh token cookies.
  6. Route-level middleware (`backend/src/middleware/`): `authMiddleware.js` (JWT verification), `roleMiddleware.js` (RBAC enforcement), `validateMiddleware.js` (`express-validator`), and `multer` (`.xlsx`/`.xls` upload handling).
  7. `notFoundHandler` & `globalErrorHandler` (`errorMiddleware.js`) — Centralized error handling.
- **API Versioning (`/api/v1/*`)**: Exposes 11 route groups: `health`, `auth`, `admin`, `students`, `faculty`, `academic`, `attendance`, `marks`, `analytics`, `notifications`, and `reports`.
- **MVC + Service Layer Pattern**:
  - **Controllers (`backend/src/controllers/`)**: Handle HTTP request/response orchestration.
  - **Services (`backend/src/services/`)**: Encapsulate business logic across `academicService.js`, `analyticsService.js`, `attendanceService.js`, `marksService.js`, `notificationService.js`, `reportService.js`, and `userService.js`.
  - **Document Processing**: Uses **ExcelJS** for bulk student import validation/exports and **PDFKit** for official student grade cards and attendance roster PDFs.

### 1.3 Data Tier (Database — MongoDB & Mongoose)
- **Database Engine**: MongoDB connected via **Mongoose v9** (`9.12.0`).
- **Schema Registry (`backend/src/models/index.js`)**: 13 collections modeling the academic domain:
  1. `User` (`users`)
  2. `Student` (`students`)
  3. `Faculty` (`faculties`)
  4. `Department` (`departments`)
  5. `AcademicSession` (`academicsessions`)
  6. `Batch` (`batches`)
  7. `Subject` (`subjects`)
  8. `Enrollment` (`enrollments`)
  9. `ClassSession` (`classsessions`)
  10. `Attendance` (`attendances`)
  11. `Examination` (`examinations`)
  12. `Marks` (`marks`)
  13. `Notification` (`notifications`)

---

## 2. Software Requirements (Used in and During the Project)

### 2.1 Runtime & Platform Software
| Software | Version / Specification | Purpose |
|---|---|---|
| **Node.js** | v18.0.0+ required (v24.14.0 used locally) | Server-side JavaScript runtime (ES Modules) |
| **npm** | v11.9.0 | Dependency management and script execution |
| **MongoDB** | Local (`mongodb://localhost:27017`) or MongoDB Atlas | NoSQL document database |
| **Web Browser** | Modern browser (Chrome / Edge / Firefox) | Running the React Single Page Application |
| **Operating System** | Windows (cross-platform MERN stack) | Host development and execution environment |

### 2.2 Frontend Libraries & Build Tools (`frontend/package.json`)
| Software / Package | Version | Purpose |
|---|---|---|
| `react` & `react-dom` | `^19.3.1` | Core UI library and DOM rendering |
| `react-router-dom` | `^7.18.5` | Client-side routing and role-based route guards |
| `vite` | `^8.3.6` | Fast development server and production bundler |
| `@vitejs/plugin-react` | `^6.1.2` | Official React plugin for Vite |
| `tailwindcss` & `@tailwindcss/vite` | `^4.3.5` | Utility-first CSS framework |
| `axios` | `^1.21.1` | Promise-based HTTP client for REST API calls |
| `recharts` | `^3.10.1` | Data visualization and analytics charts |
| `lucide-react` | `^1.73.0` | Icon toolkit for UI components |
| `oxlint` | `^1.90.0` | Static linter configured via `frontend/.oxlintrc.json` |
| `@types/react` & `@types/react-dom` | `^19.3.0` | React type definitions for editor/IDE intelligence |

### 2.3 Backend Libraries & Tools (`backend/package.json`)
| Software / Package | Version | Purpose |
|---|---|---|
| `express` | `^5.3.0` | Backend REST API web framework |
| `mongoose` | `^9.12.0` | MongoDB Object Data Modeling (ODM) |
| `jsonwebtoken` | `^9.0.3` | JWT access & refresh token signing/verification |
| `bcryptjs` | `^3.0.3` | Secure password hashing |
| `express-validator` | `^7.3.2` | Request payload validation and sanitization |
| `helmet` | `^8.3.0` | HTTP security headers middleware |
| `cors` | `^2.8.6` | Cross-Origin Resource Sharing configuration |
| `express-rate-limit` | `^8.7.3` | API rate limiting protection |
| `cookie-parser` | `^1.4.7` | Cookie parsing for refresh token workflows |
| `dotenv` | `^18.0.9` | Loading configuration from `.env` files |
| `multer` | `^2.5.0` | Multipart form-data handling for Excel uploads |
| `exceljs` | `^4.4.0` | Generating Excel templates/reports and parsing uploads |
| `pdfkit` | `^0.20.2` | Generating official PDF grade cards and rosters |
| `nodemon` | `^3.1.14` | Automatic server restart during development |

### 2.4 Development, Testing & Database Utilities
- **Postman**: REST API testing and documentation (`backend/postman_collection.json`).
- **Node.js Integration Test Runner**: Automated test execution via `npm test` (`backend/tests/runAllTests.js`).
- **Database Seeding & Reset Scripts**: CLI utilities in `backend/src/scripts/` (`seedDatabase.js`, `seedAdmin.js`, `resetKeepAdmin.js`).

---

## 3. Cost Estimation (COCOMO Model)

### 3.1 Measured Codebase Size
Counting all project-authored source files across `backend/src`, `backend/tests`, and `frontend/src` (excluding third-party `node_modules` and compiled `dist` output):

| Module / Directory | Files | Physical Lines |
|---|---|---|
| `backend/src` | 60 files | 11,833 lines |
| `backend/tests` | 1 file | 448 lines |
| `frontend/src` | 39 files | 10,059 lines |
| **Total (71 `.js`, 27 `.jsx`, 2 `.css`)** | **100 files** | **22,340 lines** |

- **Non-empty lines**: 20,009 lines
- **Source Lines of Code (SLOC — non-empty, non-comment lines)**: **18,196 lines** = **18.196 KLOC**

### 3.2 COCOMO Mode Selection
In the **Basic COCOMO** model (Barry Boehm), projects are categorized into *Organic*, *Semi-Detached*, or *Embedded* modes. Since this application is under $50\text{ KLOC}$ and built as a standard web-based academic ERP using well-established MERN technologies, **Organic Mode** applies:

$$a_b = 2.4, \quad b_b = 1.05, \quad c_b = 2.5, \quad d_b = 0.38$$

### 3.3 Estimation Calculations (Using $\text{KLOC} = 18.196$)

1. **Effort Estimation ($E$)**
   $$E = a_b \times (\text{KLOC})^{b_b}$$
   $$E = 2.4 \times (18.196)^{1.05} \approx \mathbf{50.49\text{ Person-Months (PM)}}$$

2. **Development Time Estimation ($D$)**
   $$D = c_b \times (E)^{d_b}$$
   $$D = 2.5 \times (50.49)^{0.38} \approx \mathbf{11.10\text{ Months}}$$

3. **Average Number of Persons Required ($P$)**
   $$P = \frac{E}{D}$$
   $$P = \frac{50.49}{11.10} \approx \mathbf{4.55\text{ Persons}} \text{ (approximately 5 developers)}$$

### 3.4 COCOMO Summary Table

| Parameter | Formula (Basic COCOMO — Organic) | Result (SLOC = 18.196 KLOC) | Reference (Physical LOC = 22.340 KLOC) |
|---|---|---|---|
| **Code Size ($\text{KLOC}$)** | Measured project source code | **18.196 KLOC** | 22.340 KLOC |
| **Effort ($E$)** | $2.4 \times (\text{KLOC})^{1.05}$ | **50.49 Person-Months** | 62.63 Person-Months |
| **Development Time ($D$)** | $2.5 \times (E)^{0.38}$ | **11.10 Months** | 12.04 Months |
| **Average Team Size ($P$)** | $E / D$ | **4.55 Persons (~5)** | 5.20 Persons (~5) |

> **Note on Monetary Cost:** Basic COCOMO produces effort in **Person-Months ($E$)**. To calculate total financial development cost for your report, multiply $E = 50.49\text{ PM}$ by the assumed monthly cost/salary per developer ($\text{Total Cost} = E \times \text{Monthly Rate}$).
