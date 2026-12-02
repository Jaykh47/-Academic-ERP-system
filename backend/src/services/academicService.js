import mongoose from "mongoose";
import {
  Subject,
  Department,
  Faculty,
  Student,
  AcademicSession,
  Batch,
  Enrollment,
  ClassSession,
  Attendance,
  Examination,
  Marks,
} from "../models/index.js";
import ApiError from "../utils/ApiError.js";

/**
 * ACADEMIC SERVICE
 *
 * Manages:
 * - Semester Batches under (Department -> AcademicSession)
 * - Automatic student semester progression + enrollment when Batches/Subjects are created
 * - Subject creation within a Batch
 * - Faculty assignment per Batch Subject
 */

const isTransactionUnsupportedError = (err) => {
  const msg = (err?.message || "").toLowerCase();
  return (
    err?.code === 20 ||
    err?.code === 263 ||
    msg.includes("transaction numbers are only allowed on a replica set") ||
    msg.includes("does not support transactions") ||
    msg.includes("does not support retryable writes") ||
    msg.includes("retrywrites")
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// BATCHES (Semester 1..8 cohorts inside an Academic Session)
// ─────────────────────────────────────────────────────────────────────────────
export const getBatchesService = async ({ departmentId, academicSessionId } = {}) => {
  const filter = { isActive: true };
  if (departmentId) filter.departmentId = departmentId;
  if (academicSessionId) filter.academicSessionId = academicSessionId;

  const batches = await Batch.find(filter)
    .populate("departmentId", "name code")
    .populate("academicSessionId", "label startDate endDate isCurrent")
    .populate({
      path: "subjects",
      match: { isActive: true },
      populate: {
        path: "assignedFaculty",
        select: "employeeId designation userId",
        populate: { path: "userId", select: "name email" },
      },
    })
    .sort({ semester: 1 });

  // Attach student counts for each session
  const sessionIds = [...new Set(batches.map((b) => b.academicSessionId?._id?.toString()).filter(Boolean))];
  const studentCounts = await Student.aggregate([
    {
      $match: {
        admissionSessionId: { $in: sessionIds.map((id) => new mongoose.Types.ObjectId(id)) },
        status: "active",
      },
    },
    {
      $group: {
        _id: "$admissionSessionId",
        count: { $sum: 1 },
      },
    },
  ]);

  const countMap = new Map(studentCounts.map((c) => [c._id.toString(), c.count]));

  return batches.map((b) => {
    const obj = b.toObject();
    const sessId = obj.academicSessionId?._id?.toString();
    return {
      ...obj,
      sessionStudentCount: sessId ? countMap.get(sessId) || 0 : 0,
    };
  });
};

export const createBatchService = async ({ departmentId, academicSessionId, semester }) => {
  const sem = parseInt(semester, 10);

  const [department, session] = await Promise.all([
    Department.findOne({ _id: departmentId, isActive: true }),
    AcademicSession.findOne({ _id: academicSessionId, isActive: true }),
  ]);

  if (!department) throw new ApiError(404, "Department not found or is inactive.");
  if (!session) throw new ApiError(404, "Academic session not found or is inactive.");
  if (session.departmentId.toString() !== department._id.toString()) {
    throw new ApiError(400, "Academic session does not belong to the specified department.");
  }

  const existing = await Batch.findOne({ departmentId, academicSessionId });
  if (existing) {
    throw new ApiError(
      409,
      `Semester ${existing.semester} batch already exists for ${department.code} (${session.label}). Delete the existing batch before creating a new one.`
    );
  }

  let batch;
  let updatedStudentsCount = 0;

  const execute = async (mongoSession = undefined) => {
    const [created] = await Batch.create(
      [
        {
          departmentId,
          academicSessionId,
          semester: sem,
          subjects: [],
        },
      ],
      mongoSession ? { session: mongoSession } : {}
    );
    batch = created;

    // Progress all active students in this Academic Session to the new semester
    const updateRes = await Student.updateMany(
      { departmentId, admissionSessionId: academicSessionId, status: "active" },
      { $set: { currentSemester: sem } },
      mongoSession ? { session: mongoSession } : {}
    );
    updatedStudentsCount = updateRes.modifiedCount || updateRes.matchedCount || 0;
  };

  const dbSession = await mongoose.startSession();
  try {
    await dbSession.withTransaction(async () => execute(dbSession));
  } catch (err) {
    if (isTransactionUnsupportedError(err)) {
      await execute(undefined);
    } else {
      throw err;
    }
  } finally {
    await dbSession.endSession();
  }

  const populated = await Batch.findById(batch._id)
    .populate("departmentId", "name code")
    .populate("academicSessionId", "label")
    .populate("subjects");

  return { batch: populated, updatedStudentsCount };
};

export const deleteBatchService = async (batchId) => {
  const batch = await Batch.findById(batchId);
  if (!batch) {
    throw new ApiError(404, "Batch not found.");
  }

  const subjects = await Subject.find({ batchId: batch._id }).select("_id");
  const subjectIds = subjects.map((s) => s._id);

  const executeDelete = async (mongoSession = undefined) => {
    const opt = mongoSession ? { session: mongoSession } : {};

    if (subjectIds.length > 0) {
      await Promise.all([
        Faculty.updateMany(
          { subjects: { $in: subjectIds } },
          { $pull: { subjects: { $in: subjectIds } } },
          opt
        ),
        Marks.deleteMany({ subjectId: { $in: subjectIds } }, opt),
        Examination.deleteMany({ subjectId: { $in: subjectIds } }, opt),
        Attendance.deleteMany({ subjectId: { $in: subjectIds } }, opt),
        ClassSession.deleteMany({ subjectId: { $in: subjectIds } }, opt),
        Enrollment.deleteMany(
          { subjectId: { $in: subjectIds }, academicSessionId: batch.academicSessionId },
          opt
        ),
        Subject.deleteMany({ batchId: batch._id }, opt),
      ]);
    }

    await Batch.findByIdAndDelete(batch._id, opt);
  };

  const dbSession = await mongoose.startSession();
  try {
    await dbSession.withTransaction(async () => executeDelete(dbSession));
  } catch (err) {
    if (isTransactionUnsupportedError(err)) {
      await executeDelete(undefined);
    } else {
      throw err;
    }
  } finally {
    await dbSession.endSession();
  }

  return {
    deletedBatchId: batch._id,
    semester: batch.semester,
    deletedSubjectsCount: subjectIds.length,
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// CREATE SUBJECT INSIDE A BATCH (Auto-enrolls all session students)
// ─────────────────────────────────────────────────────────────────────────────
export const createSubjectService = async (data) => {
  const {
    name,
    code,
    departmentId,
    academicSessionId,
    batchId,
    semester,
    credits,
    subjectType,
    assignedFaculty,
    description,
  } = data;

  const [department, session, batch] = await Promise.all([
    Department.findOne({ _id: departmentId, isActive: true }),
    AcademicSession.findOne({ _id: academicSessionId, isActive: true }),
    Batch.findOne({ _id: batchId, isActive: true }),
  ]);

  if (!department) throw new ApiError(404, "Department not found or is inactive.");
  if (!session) throw new ApiError(404, "Academic session not found or is inactive.");
  if (!batch) throw new ApiError(404, "Batch not found or is inactive.");

  if (
    batch.departmentId.toString() !== department._id.toString() ||
    batch.academicSessionId.toString() !== session._id.toString()
  ) {
    throw new ApiError(400, "Batch does not match the specified department and academic session.");
  }

  const cleanCode = code.trim().toUpperCase();
  const existingCode = await Subject.findOne({ code: cleanCode, batchId: batch._id });
  if (existingCode) {
    throw new ApiError(
      409,
      `Subject with code '${cleanCode}' already exists in Semester ${batch.semester} batch.`
    );
  }

  if (assignedFaculty) {
    const faculty = await Faculty.findById(assignedFaculty);
    if (!faculty) throw new ApiError(404, "Assigned faculty member not found.");
  }

  const sem = semester ? parseInt(semester, 10) : batch.semester;

  const newSubject = await Subject.create({
    name: name.trim(),
    code: cleanCode,
    departmentId,
    academicSessionId,
    batchId: batch._id,
    semester: sem,
    credits,
    subjectType: subjectType || "theory",
    assignedFaculty: assignedFaculty || null,
    description,
  });

  // Link subject to Batch
  await Batch.findByIdAndUpdate(batch._id, {
    $addToSet: { subjects: newSubject._id },
  });

  // Sync faculty subjects array if pre-assigned
  if (assignedFaculty) {
    await Faculty.findByIdAndUpdate(assignedFaculty, {
      $addToSet: { subjects: newSubject._id },
    });
  }

  // Auto-enroll ALL active students under this Academic Session into this subject
  const sessionStudents = await Student.find({
    departmentId,
    admissionSessionId: academicSessionId,
    status: "active",
  }).select("_id");

  if (sessionStudents.length > 0) {
    const bulkOps = sessionStudents.map((stu) => ({
      updateOne: {
        filter: {
          studentId: stu._id,
          subjectId: newSubject._id,
          academicSessionId,
        },
        update: {
          $setOnInsert: {
            studentId: stu._id,
            subjectId: newSubject._id,
            academicSessionId,
            semester: sem,
            status: "active",
            enrolledAt: new Date(),
          },
        },
        upsert: true,
      },
    }));
    await Enrollment.bulkWrite(bulkOps);
  }

  const populated = await Subject.findById(newSubject._id)
    .populate("departmentId", "name code")
    .populate("academicSessionId", "label")
    .populate("batchId", "semester")
    .populate({
      path: "assignedFaculty",
      select: "employeeId designation userId",
      populate: { path: "userId", select: "name email" },
    });

  return {
    subject: populated,
    enrolledStudentsCount: sessionStudents.length,
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// ASSIGN FACULTY TO SUBJECT (Bidirectional sync)
// ─────────────────────────────────────────────────────────────────────────────
export const assignFacultyToSubjectService = async (subjectId, facultyId, requestingUser) => {
  const subject = await Subject.findById(subjectId);
  if (!subject) {
    throw new ApiError(404, "Subject not found.");
  }

  const newFaculty = await Faculty.findById(facultyId).populate("userId", "name email");
  if (!newFaculty) {
    throw new ApiError(404, "Faculty member not found.");
  }

  if (requestingUser.role === "hod") {
    const hodFaculty = await Faculty.findOne({ userId: requestingUser._id });
    if (!hodFaculty || hodFaculty.departmentId.toString() !== subject.departmentId.toString()) {
      throw new ApiError(403, "HOD can only assign faculty to subjects within their department.");
    }
  }

  if (subject.assignedFaculty && subject.assignedFaculty.toString() !== facultyId.toString()) {
    await Faculty.findByIdAndUpdate(subject.assignedFaculty, {
      $pull: { subjects: subject._id },
    });
  }

  subject.assignedFaculty = facultyId;
  await subject.save();

  await Faculty.findByIdAndUpdate(facultyId, {
    $addToSet: { subjects: subject._id },
  });

  return await Subject.findById(subject._id)
    .populate("departmentId", "name code")
    .populate("academicSessionId", "label")
    .populate("batchId", "semester")
    .populate({
      path: "assignedFaculty",
      select: "employeeId designation userId",
      populate: { path: "userId", select: "name email" },
    });
};

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN ENROLLMENT HELPERS (for reporting & faculty rosters)
// ─────────────────────────────────────────────────────────────────────────────
export const enrollStudentService = async (data) => {
  const { studentId, subjectId, academicSessionId, semester } = data;

  const [student, subject, session] = await Promise.all([
    Student.findById(studentId),
    Subject.findById(subjectId),
    AcademicSession.findById(academicSessionId),
  ]);

  if (!student) throw new ApiError(404, "Student not found.");
  if (!subject) throw new ApiError(404, "Subject not found.");
  if (!session) throw new ApiError(404, "Academic session not found.");

  const existing = await Enrollment.findOne({
    studentId,
    subjectId,
    academicSessionId,
  });

  if (existing) {
    throw new ApiError(409, "Student is already enrolled in this subject for this session.");
  }

  const enrollment = await Enrollment.create({
    studentId,
    subjectId,
    academicSessionId,
    semester: semester || subject.semester,
    status: "active",
  });

  return await Enrollment.findById(enrollment._id)
    .populate({
      path: "studentId",
      select: "rollNumber enrollmentNumber userId",
      populate: { path: "userId", select: "name email" },
    })
    .populate("subjectId", "name code semester credits")
    .populate("academicSessionId", "label");
};

export const batchEnrollSemesterService = async ({ departmentId, semester, academicSessionId }) => {
  const [students, subjects, session] = await Promise.all([
    Student.find({ departmentId, admissionSessionId: academicSessionId, status: "active" }),
    Subject.find({ departmentId, academicSessionId, semester, isActive: true }),
    AcademicSession.findById(academicSessionId),
  ]);

  if (!session) throw new ApiError(404, "Academic session not found.");
  if (!students.length) throw new ApiError(404, `No active students found in this academic session.`);
  if (!subjects.length) throw new ApiError(404, `No active subjects found for Semester ${semester}.`);

  const bulkOps = [];
  for (const student of students) {
    for (const subject of subjects) {
      bulkOps.push({
        updateOne: {
          filter: {
            studentId: student._id,
            subjectId: subject._id,
            academicSessionId,
          },
          update: {
            $setOnInsert: {
              studentId: student._id,
              subjectId: subject._id,
              academicSessionId,
              semester,
              status: "active",
              enrolledAt: new Date(),
            },
          },
          upsert: true,
        },
      });
    }
  }

  const bulkResult = await Enrollment.bulkWrite(bulkOps);

  return {
    totalStudents: students.length,
    totalSubjects: subjects.length,
    newlyEnrolledRecords: bulkResult.upsertedCount,
    previouslyEnrolledRecords: bulkResult.matchedCount,
  };
};

export const getEnrolledStudentsForSubjectService = async (subjectId, academicSessionId) => {
  const filter = { subjectId, status: "active" };
  if (academicSessionId) filter.academicSessionId = academicSessionId;

  const enrollments = await Enrollment.find(filter)
    .populate({
      path: "studentId",
      populate: { path: "userId", select: "name email isActive" },
    })
    .populate("academicSessionId", "label")
    .sort({ "studentId.rollNumber": 1 });

  return enrollments.map((e) => {
    const obj = e.toObject ? e.toObject() : e;
    const student = obj.studentId || {};
    const user = student.userId || {};
    return {
      ...obj,
      studentId: student._id || obj.studentId,
      student: {
        ...student,
        name: user.name || "",
        email: user.email || "",
      },
      studentName: user.name || "",
      studentEmail: user.email || "",
      rollNumber: student.rollNumber || "",
      enrollmentNumber: student.enrollmentNumber || "",
    };
  });
};

export const getEnrolledSubjectsForStudentService = async (studentId, academicSessionId) => {
  const filter = { studentId, status: "active" };
  if (academicSessionId) filter.academicSessionId = academicSessionId;

  const enrollments = await Enrollment.find(filter)
    .populate({
      path: "subjectId",
      select: "name code semester credits subjectType assignedFaculty academicSessionId batchId",
      populate: [
        {
          path: "assignedFaculty",
          select: "employeeId designation userId",
          populate: { path: "userId", select: "name email" },
        },
        { path: "academicSessionId", select: "label" },
      ],
    })
    .populate("academicSessionId", "label");

  return enrollments;
};

/**
 * Faculty Isolation: Returns strictly the subjects taught by the logged-in faculty
 */
export const getMyAssignedSubjectsService = async (user) => {
  if (user.role === "admin") {
    return await Subject.find({ isActive: true })
      .populate("departmentId", "name code")
      .populate("academicSessionId", "label isCurrent")
      .populate("batchId", "semester")
      .populate({
        path: "assignedFaculty",
        select: "employeeId designation userId",
        populate: { path: "userId", select: "name email" },
      })
      .sort({ semester: 1, name: 1 });
  }

  const faculty = await Faculty.findOne({ userId: user._id });
  if (!faculty) {
    return [];
  }

  return await Subject.find({
    $or: [{ assignedFaculty: faculty._id }, { _id: { $in: faculty.subjects || [] } }],
    isActive: true,
  })
    .populate("departmentId", "name code")
    .populate("academicSessionId", "label isCurrent")
    .populate("batchId", "semester")
    .sort({ semester: 1, name: 1 });
};
