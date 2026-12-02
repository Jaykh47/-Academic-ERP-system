import { Subject, Student } from "../models/index.js";
import ApiResponse from "../utils/ApiResponse.js";
import ApiError from "../utils/ApiError.js";
import { getPaginationParams, buildPaginationMeta } from "../utils/pagination.js";
import {
  getBatchesService,
  createBatchService,
  deleteBatchService,
  createSubjectService,
  assignFacultyToSubjectService,
  enrollStudentService,
  batchEnrollSemesterService,
  getEnrolledStudentsForSubjectService,
  getEnrolledSubjectsForStudentService,
  getMyAssignedSubjectsService,
} from "../services/academicService.js";

/**
 * ACADEMIC CONTROLLER
 *
 * Manages Batches, Subjects, Faculty Assignment, and Student Enrollment views.
 */

// ── BATCHES ──────────────────────────────────────────────────────────────────

export const getAllBatches = async (req, res, next) => {
  try {
    const { departmentId, academicSessionId } = req.query;
    const batches = await getBatchesService({ departmentId, academicSessionId });
    res.status(200).json(new ApiResponse(200, "Batches fetched successfully.", { batches }));
  } catch (error) {
    next(error);
  }
};

export const createBatch = async (req, res, next) => {
  try {
    const result = await createBatchService(req.body);
    res.status(201).json(
      new ApiResponse(
        201,
        `Semester ${result.batch.semester} batch created successfully. ${result.updatedStudentsCount} student(s) updated to Semester ${result.batch.semester}.`,
        result
      )
    );
  } catch (error) {
    next(error);
  }
};

export const deleteBatch = async (req, res, next) => {
  try {
    const { batchId } = req.params;
    const result = await deleteBatchService(batchId);
    res.status(200).json(
      new ApiResponse(
        200,
        `Semester ${result.semester} batch and its ${result.deletedSubjectsCount} subject(s) deleted successfully.`,
        result
      )
    );
  } catch (error) {
    next(error);
  }
};

// ── SUBJECTS ─────────────────────────────────────────────────────────────────

export const createSubject = async (req, res, next) => {
  try {
    const result = await createSubjectService(req.body);
    res.status(201).json(
      new ApiResponse(
        201,
        `Subject created and ${result.enrolledStudentsCount} session student(s) enrolled automatically.`,
        result
      )
    );
  } catch (error) {
    next(error);
  }
};

export const getAllSubjects = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaginationParams(req.query);
    const { departmentId, academicSessionId, batchId, semester, search, subjectType } = req.query;

    const filter = { isActive: true };
    if (departmentId) filter.departmentId = departmentId;
    if (academicSessionId) filter.academicSessionId = academicSessionId;
    if (batchId) filter.batchId = batchId;
    if (semester) filter.semester = parseInt(semester, 10);
    if (subjectType) filter.subjectType = subjectType;
    if (search && search.trim()) {
      filter.$or = [
        { name: { $regex: search.trim(), $options: "i" } },
        { code: { $regex: search.trim(), $options: "i" } },
      ];
    }

    const [subjects, total] = await Promise.all([
      Subject.find(filter)
        .populate("departmentId", "name code")
        .populate("academicSessionId", "label")
        .populate("batchId", "semester")
        .populate({
          path: "assignedFaculty",
          select: "employeeId designation userId",
          populate: { path: "userId", select: "name email" },
        })
        .sort({ semester: 1, name: 1 })
        .skip(skip)
        .limit(limit),
      Subject.countDocuments(filter),
    ]);

    res.status(200).json(
      new ApiResponse(200, "Subjects fetched successfully.", {
        subjects,
        pagination: buildPaginationMeta(page, limit, total),
      })
    );
  } catch (error) {
    next(error);
  }
};

export const getSubjectById = async (req, res, next) => {
  try {
    const { subjectId } = req.params;
    const subject = await Subject.findById(subjectId)
      .populate("departmentId", "name code")
      .populate("academicSessionId", "label")
      .populate("batchId", "semester")
      .populate({
        path: "assignedFaculty",
        select: "employeeId designation userId",
        populate: { path: "userId", select: "name email" },
      });

    if (!subject) throw new ApiError(404, "Subject not found.");

    res.status(200).json(new ApiResponse(200, "Subject fetched successfully.", { subject }));
  } catch (error) {
    next(error);
  }
};

export const updateSubject = async (req, res, next) => {
  try {
    const { subjectId } = req.params;
    const allowed = ["name", "credits", "subjectType", "description", "isActive"];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    const subject = await Subject.findByIdAndUpdate(subjectId, updates, {
      new: true,
      runValidators: true,
    })
      .populate("departmentId", "name code")
      .populate("academicSessionId", "label")
      .populate("batchId", "semester")
      .populate({
        path: "assignedFaculty",
        select: "employeeId designation userId",
        populate: { path: "userId", select: "name email" },
      });

    if (!subject) throw new ApiError(404, "Subject not found.");

    res.status(200).json(new ApiResponse(200, "Subject updated successfully.", { subject }));
  } catch (error) {
    next(error);
  }
};

export const assignFaculty = async (req, res, next) => {
  try {
    const { subjectId } = req.params;
    const { facultyId } = req.body;

    const subject = await assignFacultyToSubjectService(subjectId, facultyId, req.user);

    res.status(200).json(
      new ApiResponse(200, "Faculty assigned to subject successfully.", { subject })
    );
  } catch (error) {
    next(error);
  }
};

// ── ENROLLMENT (READ + ADMIN BATCH ENROLLMENT) ───────────────────────────────

export const enrollSingleStudent = async (req, res, next) => {
  try {
    const enrollment = await enrollStudentService(req.body);
    res.status(201).json(new ApiResponse(201, "Student enrolled successfully.", { enrollment }));
  } catch (error) {
    next(error);
  }
};

export const batchEnrollSemester = async (req, res, next) => {
  try {
    const result = await batchEnrollSemesterService(req.body);
    res.status(200).json(new ApiResponse(200, "Batch enrollment completed successfully.", result));
  } catch (error) {
    next(error);
  }
};

export const getEnrolledStudents = async (req, res, next) => {
  try {
    const { subjectId } = req.params;
    const { academicSessionId } = req.query;

    const enrollments = await getEnrolledStudentsForSubjectService(subjectId, academicSessionId);

    res.status(200).json(
      new ApiResponse(200, "Enrolled students fetched successfully.", {
        total: enrollments.length,
        enrollments,
      })
    );
  } catch (error) {
    next(error);
  }
};

export const getMyEnrolledSubjects = async (req, res, next) => {
  try {
    const student = await Student.findOne({ userId: req.user._id });
    if (!student) throw new ApiError(404, "Student profile not found.");

    const { academicSessionId } = req.query;
    const enrollments = await getEnrolledSubjectsForStudentService(
      student._id,
      academicSessionId || student.admissionSessionId
    );

    res.status(200).json(
      new ApiResponse(200, "Enrolled subjects fetched successfully.", {
        total: enrollments.length,
        enrollments,
      })
    );
  } catch (error) {
    next(error);
  }
};

export const getStudentEnrolledSubjects = async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const { academicSessionId } = req.query;

    const enrollments = await getEnrolledSubjectsForStudentService(studentId, academicSessionId);

    res.status(200).json(
      new ApiResponse(200, "Student's enrolled subjects fetched successfully.", {
        total: enrollments.length,
        enrollments,
      })
    );
  } catch (error) {
    next(error);
  }
};

export const getMyAssignedSubjects = async (req, res, next) => {
  try {
    const subjects = await getMyAssignedSubjectsService(req.user);
    res.status(200).json(new ApiResponse(200, "Assigned subjects retrieved successfully.", { subjects }));
  } catch (error) {
    next(error);
  }
};
