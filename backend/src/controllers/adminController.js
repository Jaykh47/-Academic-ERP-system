import User from "../models/User.js";
import Student from "../models/Student.js";
import Faculty from "../models/Faculty.js";
import Department from "../models/Department.js";
import AcademicSession from "../models/AcademicSession.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import {
  createStudentUser,
  createFacultyUser,
  generateStudentExcelTemplateBuffer,
  bulkImportStudentsFromExcelService,
  updateUserByAdminService,
  deleteUserByAdminService,
} from "../services/userService.js";
import { getPaginationParams, buildPaginationMeta } from "../utils/pagination.js";

/**
 * ADMIN CONTROLLER
 *
 * Restricted to "admin" role.
 */

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/v1/admin/students
// Create a single student account + profile manually
// ─────────────────────────────────────────────────────────────────────────────
export const createStudent = async (req, res, next) => {
  try {
    const student = await createStudentUser(req.body);

    res.status(201).json(
      new ApiResponse(201, "Student account created successfully.", { student })
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/students/excel-template
// Download Excel template matching the Add Student form columns
// ─────────────────────────────────────────────────────────────────────────────
export const downloadStudentExcelTemplate = async (req, res, next) => {
  try {
    const { departmentId, academicSessionId } = req.query;

    const [department, session] = await Promise.all([
      departmentId ? Department.findById(departmentId).select("name code") : null,
      academicSessionId ? AcademicSession.findById(academicSessionId).select("label") : null,
    ]);

    const buffer = await generateStudentExcelTemplateBuffer({ department, session });

    const filenameParts = ["Student_Import_Template"];
    if (department?.code) filenameParts.push(department.code);
    if (session?.label) filenameParts.push(session.label);
    const filename = `${filenameParts.join("_")}.xlsx`;

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/v1/admin/students/bulk-upload
// Strict All-or-Nothing Excel import for Semester 1 intake under (Dept, Session)
// ─────────────────────────────────────────────────────────────────────────────
export const bulkUploadStudentsExcel = async (req, res, next) => {
  try {
    if (!req.file) {
      return next(new ApiError(400, "Please upload an Excel file (.xlsx or .xls)."));
    }

    const { departmentId, admissionSessionId, academicSessionId } = req.body;
    const sessionId = admissionSessionId || academicSessionId;

    if (!departmentId || !sessionId) {
      return next(new ApiError(400, "Department ID and Academic Session ID are required."));
    }

    const summary = await bulkImportStudentsFromExcelService({
      fileBuffer: req.file.buffer,
      originalName: req.file.originalname,
      departmentId,
      admissionSessionId: sessionId,
    });

    if (!summary.imported) {
      return res.status(422).json({
        success: false,
        message: `Bulk import aborted (all-or-nothing): ${summary.failedCount} of ${summary.totalRecords} record(s) contain errors or duplicates. No students were imported.`,
        data: summary,
      });
    }

    res.status(201).json(
      new ApiResponse(
        201,
        `Successfully imported ${summary.importedCount} student(s) into Semester 1.`,
        summary
      )
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/v1/admin/faculty
// ─────────────────────────────────────────────────────────────────────────────
export const createFaculty = async (req, res, next) => {
  try {
    const faculty = await createFacultyUser(req.body);

    res.status(201).json(
      new ApiResponse(201, "Faculty account created successfully.", { faculty })
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/users
// ─────────────────────────────────────────────────────────────────────────────
export const getAllUsers = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaginationParams(req.query);
    const { search, role, isActive } = req.query;

    const filter = {};
    if (role && ["admin", "hod", "faculty", "student"].includes(role)) {
      filter.role = role;
    }
    if (isActive !== undefined) {
      filter.isActive = isActive === "true";
    }
    if (search && search.trim()) {
      filter.$or = [
        { name: { $regex: search.trim(), $options: "i" } },
        { email: { $regex: search.trim(), $options: "i" } },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select("-password -refreshToken -passwordResetToken -passwordResetExpires -passwordChangedAt")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(filter),
    ]);

    res.status(200).json(
      new ApiResponse(200, "Users fetched successfully.", {
        users,
        pagination: buildPaginationMeta(page, limit, total),
      })
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/students
// Query params: ?page=1&limit=10&search=ravi&departmentId=xxx&academicSessionId=yyy&semester=1&status=active
// ─────────────────────────────────────────────────────────────────────────────
export const getAllStudents = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaginationParams(req.query);
    const { search, departmentId, academicSessionId, admissionSessionId, semester, status } = req.query;

    const filter = {};
    if (departmentId) filter.departmentId = departmentId;
    if (academicSessionId || admissionSessionId) {
      filter.admissionSessionId = academicSessionId || admissionSessionId;
    }
    if (semester) filter.currentSemester = parseInt(semester, 10);
    if (status) filter.status = status;

    let userIdFilter;
    if (search && search.trim()) {
      const matchingUsers = await User.find({
        $or: [
          { name: { $regex: search.trim(), $options: "i" } },
          { email: { $regex: search.trim(), $options: "i" } },
        ],
        role: "student",
      }).select("_id");
      userIdFilter = matchingUsers.map((u) => u._id);

      filter.$or = [
        { rollNumber: { $regex: search.trim(), $options: "i" } },
        { enrollmentNumber: { $regex: search.trim(), $options: "i" } },
        ...(userIdFilter.length ? [{ userId: { $in: userIdFilter } }] : []),
      ];
    }

    const [students, total] = await Promise.all([
      Student.find(filter)
        .populate("userId", "name email isActive createdAt")
        .populate("departmentId", "name code")
        .populate("admissionSessionId", "label")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Student.countDocuments(filter),
    ]);

    res.status(200).json(
      new ApiResponse(200, "Students fetched successfully.", {
        students,
        pagination: buildPaginationMeta(page, limit, total),
      })
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/faculty
// ─────────────────────────────────────────────────────────────────────────────
export const getAllFaculty = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaginationParams(req.query);
    const { search, departmentId, designation } = req.query;

    const filter = {};
    if (departmentId) filter.departmentId = departmentId;
    if (designation) filter.designation = designation;

    if (search && search.trim()) {
      const matchingUsers = await User.find({
        $or: [
          { name: { $regex: search.trim(), $options: "i" } },
          { email: { $regex: search.trim(), $options: "i" } },
        ],
        role: { $in: ["faculty", "hod"] },
      }).select("_id");

      filter.$or = [
        { employeeId: { $regex: search.trim(), $options: "i" } },
        { userId: { $in: matchingUsers.map((u) => u._id) } },
      ];
    }

    const [facultyList, total] = await Promise.all([
      Faculty.find(filter)
        .populate("userId", "name email role isActive createdAt")
        .populate("departmentId", "name code")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Faculty.countDocuments(filter),
    ]);

    res.status(200).json(
      new ApiResponse(200, "Faculty fetched successfully.", {
        faculty: facultyList,
        pagination: buildPaginationMeta(page, limit, total),
      })
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/v1/admin/users/:userId/toggle-status
// ─────────────────────────────────────────────────────────────────────────────
export const toggleUserStatus = async (req, res, next) => {
  try {
    const { userId } = req.params;

    if (userId === req.user._id.toString()) {
      return next(new ApiError(400, "You cannot deactivate your own account."));
    }

    const user = await User.findById(userId);
    if (!user) {
      return next(new ApiError(404, "User not found."));
    }

    user.isActive = !user.isActive;
    if (!user.isActive) {
      user.refreshToken = undefined;
    }
    await user.save({ validateBeforeSave: false });

    res.status(200).json(
      new ApiResponse(
        200,
        `User account ${user.isActive ? "activated" : "deactivated"} successfully.`,
        {
          user: {
            _id: user._id,
            userId: user._id,
            name: user.name,
            email: user.email,
            isActive: user.isActive,
          },
        }
      )
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/users/:userId
// ─────────────────────────────────────────────────────────────────────────────
export const getUserById = async (req, res, next) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId).select(
      "-password -refreshToken -passwordResetToken -passwordResetExpires -passwordChangedAt"
    );
    if (!user) {
      return next(new ApiError(404, "User not found."));
    }

    let profile = null;
    if (user.role === "student") {
      profile = await Student.findOne({ userId: user._id })
        .populate("departmentId", "name code")
        .populate("admissionSessionId", "label");
    } else if (user.role === "faculty" || user.role === "hod") {
      profile = await Faculty.findOne({ userId: user._id })
        .populate("departmentId", "name code")
        .populate("subjects", "name code semester");
    }

    res.status(200).json(
      new ApiResponse(200, "User details fetched successfully.", {
        user,
        profile,
      })
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/v1/admin/users/:userId
// Edit student or faculty details
// ─────────────────────────────────────────────────────────────────────────────
export const updateUserByAdmin = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const result = await updateUserByAdminService(userId, req.body, req.user._id);

    res.status(200).json(
      new ApiResponse(200, `User '${result.user.name}' updated successfully.`, result)
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/v1/admin/users/:userId
// Delete student or faculty user and clean up linked records
// ─────────────────────────────────────────────────────────────────────────────
export const deleteUserByAdmin = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const result = await deleteUserByAdminService(userId, req.user._id);

    res.status(200).json(
      new ApiResponse(200, `User '${result.name}' deleted successfully.`, result)
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/v1/admin/students/:studentId
// ─────────────────────────────────────────────────────────────────────────────
export const updateStudentProfile = async (req, res, next) => {
  try {
    const { studentId } = req.params;

    const allowedUpdates = ["currentSemester", "status", "departmentId"];
    const updates = {};
    for (const field of allowedUpdates) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    if (Object.keys(updates).length === 0) {
      return next(new ApiError(400, "No valid fields provided for update."));
    }

    const student = await Student.findByIdAndUpdate(studentId, updates, {
      new: true,
      runValidators: true,
    })
      .populate("userId", "name email role isActive")
      .populate("departmentId", "name code");

    if (!student) {
      return next(new ApiError(404, "Student not found."));
    }

    res.status(200).json(
      new ApiResponse(200, "Student profile updated successfully.", { student })
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// DEPARTMENTS
// ─────────────────────────────────────────────────────────────────────────────
export const getAllDepartments = async (req, res, next) => {
  try {
    const departments = await Department.find({ isActive: true })
      .populate({
        path: "hod",
        select: "employeeId designation userId",
        populate: { path: "userId", select: "name email" },
      })
      .sort({ name: 1 });

    res.status(200).json(
      new ApiResponse(200, "Departments fetched successfully.", { departments })
    );
  } catch (error) {
    next(error);
  }
};

export const createDepartment = async (req, res, next) => {
  try {
    const { name, code, description } = req.body;
    const department = await Department.create({ name, code, description });

    res.status(201).json(
      new ApiResponse(201, "Department created successfully.", { department })
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// DEPARTMENT-SCOPED ACADEMIC SESSIONS
// ─────────────────────────────────────────────────────────────────────────────
export const getAllSessions = async (req, res, next) => {
  try {
    const { departmentId } = req.query;
    const filter = {};
    if (departmentId) filter.departmentId = departmentId;

    const sessions = await AcademicSession.find(filter)
      .populate("departmentId", "name code")
      .sort({ startDate: -1 });

    res.status(200).json(
      new ApiResponse(200, "Academic sessions fetched successfully.", { sessions })
    );
  } catch (error) {
    next(error);
  }
};

export const createSession = async (req, res, next) => {
  try {
    const { departmentId, label, name, startDate, endDate, isCurrent } = req.body;

    const department = await Department.findOne({ _id: departmentId, isActive: true });
    if (!department) {
      return next(new ApiError(404, "Department not found or is inactive."));
    }

    const rawLabel = (label || name || "").trim().replace(/[\u2013\u2014\u2212]/g, "-");

    const existing = await AcademicSession.findOne({ departmentId, label: rawLabel });
    if (existing) {
      return next(
        new ApiError(409, `Academic session '${rawLabel}' already exists in ${department.name}.`)
      );
    }

    const created = await AcademicSession.create({
      departmentId,
      label: rawLabel,
      startDate,
      endDate,
      isCurrent: Boolean(isCurrent),
    });

    const session = await AcademicSession.findById(created._id).populate("departmentId", "name code");

    res.status(201).json(
      new ApiResponse(201, "Academic session created successfully.", { session })
    );
  } catch (error) {
    next(error);
  }
};

export const toggleSessionActive = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const session = await AcademicSession.findById(sessionId);
    if (!session) throw new ApiError(404, "Academic session not found.");

    session.isActive = !session.isActive;
    await session.save();

    res.status(200).json(
      new ApiResponse(200, `Academic session ${session.isActive ? "activated" : "archived"} successfully.`, { session })
    );
  } catch (error) {
    next(error);
  }
};

export const setSessionCurrent = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const session = await AcademicSession.findById(sessionId);
    if (!session) throw new ApiError(404, "Academic session not found.");

    session.isCurrent = true;
    session.isActive = true;
    await session.save();

    res.status(200).json(
      new ApiResponse(200, `Academic session ${session.label} set as current term for this department.`, { session })
    );
  } catch (error) {
    next(error);
  }
};
