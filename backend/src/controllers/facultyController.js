import Faculty from "../models/Faculty.js";
import User from "../models/User.js";
import Subject from "../models/Subject.js";
import ClassSession from "../models/ClassSession.js";
import Enrollment from "../models/Enrollment.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import { getFacultyProfile } from "../services/userService.js";

/**
 * FACULTY CONTROLLER
 *
 * Handles faculty dashboard summary and profile operations.
 */

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/faculty/dashboard
// Real-time synced dashboard summary for logged-in Faculty / HOD / Admin
// ─────────────────────────────────────────────────────────────────────────────
export const getFacultyDashboardSummary = async (req, res, next) => {
  try {
    let subjects = [];
    let faculty = null;
    let totalClassSessions = 0;
    let submittedClassSessions = 0;

    if (req.user.role === "admin") {
      subjects = await Subject.find({ isActive: true })
        .populate("departmentId", "name code")
        .populate("academicSessionId", "label isCurrent")
        .sort({ semester: 1, name: 1 });
      [totalClassSessions, submittedClassSessions] = await Promise.all([
        ClassSession.countDocuments(),
        ClassSession.countDocuments({ isAttendanceSubmitted: true }),
      ]);
    } else {
      faculty = await Faculty.findOne({ userId: req.user._id }).populate("departmentId", "name code");
      if (!faculty) {
        return res.status(200).json(
          new ApiResponse(200, "Faculty dashboard loaded.", {
            subjects: [],
            stats: {
              assignedCoursesCount: 0,
              classSessionsCount: 0,
              submittedSessionsCount: 0,
              totalStudentsCount: 0,
            },
          })
        );
      }

      subjects = await Subject.find({
        $or: [{ assignedFaculty: faculty._id }, { _id: { $in: faculty.subjects || [] } }],
        isActive: true,
      })
        .populate("departmentId", "name code")
        .populate("academicSessionId", "label isCurrent")
        .sort({ semester: 1, name: 1 });

      [totalClassSessions, submittedClassSessions] = await Promise.all([
        ClassSession.countDocuments({ facultyId: faculty._id }),
        ClassSession.countDocuments({ facultyId: faculty._id, isAttendanceSubmitted: true }),
      ]);
    }

    const subjectIds = subjects.map((s) => s._id);

    const [distinctStudents, enrollmentCounts, conductedCounts] = await Promise.all([
      subjectIds.length
        ? Enrollment.distinct("studentId", { subjectId: { $in: subjectIds }, status: "active" })
        : [],
      subjectIds.length
        ? Enrollment.aggregate([
            { $match: { subjectId: { $in: subjectIds }, status: "active" } },
            { $group: { _id: "$subjectId", count: { $sum: 1 } } },
          ])
        : [],
      subjectIds.length
        ? ClassSession.aggregate([
            { $match: { subjectId: { $in: subjectIds } } },
            {
              $group: {
                _id: "$subjectId",
                total: { $sum: 1 },
                submitted: { $sum: { $cond: [{ $eq: ["$isAttendanceSubmitted", true] }, 1, 0] } },
              },
            },
          ])
        : [],
    ]);

    const enrollMap = new Map(enrollmentCounts.map((e) => [e._id.toString(), e.count]));
    const sessionMap = new Map(conductedCounts.map((c) => [c._id.toString(), c]));

    const enrichedSubjects = subjects.map((sub) => {
      const obj = sub.toObject();
      const sStats = sessionMap.get(sub._id.toString());
      return {
        ...obj,
        enrolledCount: enrollMap.get(sub._id.toString()) || 0,
        classSessionsCount: sStats?.total || 0,
        submittedSessionsCount: sStats?.submitted || 0,
      };
    });

    res.status(200).json(
      new ApiResponse(200, "Faculty dashboard synced successfully.", {
        subjects: enrichedSubjects,
        stats: {
          assignedCoursesCount: subjects.length,
          classSessionsCount: totalClassSessions,
          submittedSessionsCount: submittedClassSessions,
          totalStudentsCount: distinctStudents.length,
        },
      })
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/faculty/profile
// ─────────────────────────────────────────────────────────────────────────────
export const getMyFacultyProfile = async (req, res, next) => {
  try {
    const faculty = await Faculty.findOne({ userId: req.user._id })
      .populate("userId", "name email role isActive createdAt")
      .populate("departmentId", "name code")
      .populate("subjects", "name code semester subjectType");

    if (!faculty) {
      return next(
        new ApiError(404, "Faculty profile not found. Please contact the administrator.")
      );
    }

    res.status(200).json(
      new ApiResponse(200, "Profile fetched successfully.", { faculty })
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/v1/faculty/profile
// ─────────────────────────────────────────────────────────────────────────────
export const updateMyFacultyProfile = async (req, res, next) => {
  try {
    const allowedFields = ["phone", "qualification", "joiningDate"];

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0 && !req.body.name) {
      return next(
        new ApiError(400, "No valid fields provided. You can update: phone, qualification, joiningDate, or your name.")
      );
    }

    const faculty = await Faculty.findOneAndUpdate(
      { userId: req.user._id },
      updates,
      { new: true, runValidators: true }
    )
      .populate("userId", "name email role isActive")
      .populate("departmentId", "name code");

    if (!faculty) {
      return next(new ApiError(404, "Faculty profile not found."));
    }

    const userUpdates = {};
    if (req.body.name) userUpdates.name = req.body.name.trim();
    if (req.body.avatar !== undefined) userUpdates.avatar = req.body.avatar;
    if (Object.keys(userUpdates).length > 0) {
      await User.findByIdAndUpdate(req.user._id, userUpdates);
    }

    res.status(200).json(
      new ApiResponse(200, "Profile updated successfully.", { faculty })
    );
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/faculty/:facultyId
// ─────────────────────────────────────────────────────────────────────────────
export const getFacultyById = async (req, res, next) => {
  try {
    const { facultyId } = req.params;

    const faculty = await getFacultyProfile(facultyId);

    if (req.user.role === "hod") {
      const hodProfile = await Faculty.findOne({ userId: req.user._id });
      if (!hodProfile) {
        return next(new ApiError(404, "HOD profile not found."));
      }
      if (faculty.departmentId._id.toString() !== hodProfile.departmentId.toString()) {
        return next(
          new ApiError(403, "Access denied. You can only view faculty within your department.")
        );
      }
    }

    res.status(200).json(
      new ApiResponse(200, "Faculty profile fetched successfully.", { faculty })
    );
  } catch (error) {
    next(error);
  }
};
