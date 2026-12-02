import express from "express";
import multer from "multer";
import {
  createStudent,
  downloadStudentExcelTemplate,
  bulkUploadStudentsExcel,
  createFaculty,
  getAllUsers,
  getAllStudents,
  getAllFaculty,
  toggleUserStatus,
  getUserById,
  updateUserByAdmin,
  deleteUserByAdmin,
  updateStudentProfile,
  getAllDepartments,
  createDepartment,
  getAllSessions,
  createSession,
  toggleSessionActive,
  setSessionCurrent,
} from "../controllers/adminController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorize } from "../middleware/roleMiddleware.js";
import {
  createStudentValidation,
  createFacultyValidation,
  createDepartmentValidation,
  createSessionValidation,
  validate,
} from "../middleware/validateMiddleware.js";
import ApiError from "../utils/ApiError.js";

const router = express.Router();

// Configure multer in memory for Excel student uploads (max 5 MB)
const excelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const name = (file.originalname || "").toLowerCase();
    if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
      cb(null, true);
    } else {
      cb(new ApiError(400, "Unsupported file format. Only .xlsx and .xls Excel files are allowed."));
    }
  },
});

router.use(protect, authorize("admin"));

// ── USER MANAGEMENT ──────────────────────────────────────────────────────────
router.get("/users", getAllUsers);
router.get("/users/:userId", getUserById);
router.patch("/users/:userId", updateUserByAdmin);
router.delete("/users/:userId", deleteUserByAdmin);
router.patch("/users/:userId/toggle-status", toggleUserStatus);

// ── STUDENT MANAGEMENT ───────────────────────────────────────────────────────
// Specific Excel routes must appear before /students/:studentId
router.get("/students/excel-template", downloadStudentExcelTemplate);
router.post("/students/bulk-upload", excelUpload.single("file"), bulkUploadStudentsExcel);
router.post("/students", createStudentValidation, validate, createStudent);
router.get("/students", getAllStudents);
router.patch("/students/:studentId", updateStudentProfile);

// ── FACULTY MANAGEMENT ───────────────────────────────────────────────────────
router.post("/faculty", createFacultyValidation, validate, createFaculty);
router.get("/faculty", getAllFaculty);

// ── DEPARTMENT MANAGEMENT ─────────────────────────────────────────────────────
router.get("/departments", getAllDepartments);
router.post("/departments", createDepartmentValidation, validate, createDepartment);

// ── ACADEMIC SESSION MANAGEMENT (Scoped to Department) ───────────────────────
router.get("/sessions", getAllSessions);
router.post("/sessions", createSessionValidation, validate, createSession);
router.patch("/sessions/:sessionId/toggle-active", toggleSessionActive);
router.patch("/sessions/:sessionId/set-current", setSessionCurrent);

export default router;
