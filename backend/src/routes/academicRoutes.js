import express from "express";
import {
  getAllBatches,
  createBatch,
  deleteBatch,
  createSubject,
  getAllSubjects,
  getSubjectById,
  updateSubject,
  assignFaculty,
  enrollSingleStudent,
  batchEnrollSemester,
  getEnrolledStudents,
  getMyEnrolledSubjects,
  getStudentEnrolledSubjects,
  getMyAssignedSubjects,
} from "../controllers/academicController.js";
import { getAllSessions } from "../controllers/adminController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorize } from "../middleware/roleMiddleware.js";
import {
  createBatchValidation,
  createSubjectValidation,
  assignFacultyValidation,
  enrollStudentValidation,
  batchEnrollValidation,
  validate,
} from "../middleware/validateMiddleware.js";

const router = express.Router();

router.use(protect);

// ── BATCHES ──────────────────────────────────────────────────────────────────
router.get(
  "/batches",
  authorize("admin", "hod", "faculty"),
  getAllBatches
);

router.post(
  "/batches",
  authorize("admin"),
  createBatchValidation,
  validate,
  createBatch
);

router.delete(
  "/batches/:batchId",
  authorize("admin"),
  deleteBatch
);

// ── SUBJECTS ─────────────────────────────────────────────────────────────────
router.post(
  "/subjects",
  authorize("admin"),
  createSubjectValidation,
  validate,
  createSubject
);

router.get(
  "/subjects",
  authorize("admin", "hod", "faculty", "student"),
  getAllSubjects
);

router.get(
  "/subjects/:subjectId",
  authorize("admin", "hod", "faculty", "student"),
  getSubjectById
);

router.patch(
  "/subjects/:subjectId",
  authorize("admin"),
  updateSubject
);

router.post(
  "/subjects/:subjectId/assign-faculty",
  authorize("admin", "hod"),
  assignFacultyValidation,
  validate,
  assignFaculty
);

// ── ENROLLMENT (Read & Admin Batch Sync) ─────────────────────────────────────
router.post(
  "/enrollments",
  authorize("admin"),
  enrollStudentValidation,
  validate,
  enrollSingleStudent
);

router.post(
  "/enrollments/batch",
  authorize("admin"),
  batchEnrollValidation,
  validate,
  batchEnrollSemester
);

router.get(
  "/enrollments/subject/:subjectId",
  authorize("admin", "hod", "faculty"),
  getEnrolledStudents
);

router.get(
  "/enrollments/my-subjects",
  authorize("student"),
  getMyEnrolledSubjects
);

router.get(
  "/enrollments/student/:studentId",
  authorize("admin", "hod", "faculty"),
  getStudentEnrolledSubjects
);

// ── SESSIONS & FACULTY SUBJECT ISOLATION ─────────────────────────────────────
router.get(
  "/sessions",
  authorize("admin", "hod", "faculty", "student"),
  getAllSessions
);

router.get(
  "/my-assigned-subjects",
  authorize("admin", "hod", "faculty"),
  getMyAssignedSubjects
);

export default router;
