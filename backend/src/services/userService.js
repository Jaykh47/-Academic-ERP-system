import mongoose from "mongoose";
import ExcelJS from "exceljs";
import User from "../models/User.js";
import Student from "../models/Student.js";
import Faculty from "../models/Faculty.js";
import Department from "../models/Department.js";
import AcademicSession from "../models/AcademicSession.js";
import Batch from "../models/Batch.js";
import Enrollment from "../models/Enrollment.js";
import Attendance from "../models/Attendance.js";
import Marks from "../models/Marks.js";
import Notification from "../models/Notification.js";
import Subject from "../models/Subject.js"; // register schema for populate
import ApiError from "../utils/ApiError.js";
import {
  STUDENT_EXCEL_COLUMNS,
  EMAIL_REGEX,
  PHONE_REGEX,
  extractScalarString,
  validateAndNormalizeStudentPayload,
} from "../utils/studentValidator.js";

/**
 * USER SERVICE
 *
 * Handles:
 * - Single manual student creation (with automatic Batch enrollment sync)
 * - Excel template generation (matching exact manual student form fields)
 * - Strict All-or-Nothing bulk Excel student import with transaction / rollback
 * - Faculty / HOD creation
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

/**
 * Auto-enroll newly created students into any existing Batch subjects
 * for their department + session + semester.
 */
const syncNewStudentsToBatchSubjects = async (
  studentIds,
  { departmentId, academicSessionId, semester },
  sessionOption = undefined
) => {
  if (!studentIds.length) return;

  const batchQuery = Batch.findOne({
    departmentId,
    academicSessionId,
    semester,
    isActive: true,
  });
  if (sessionOption) batchQuery.session(sessionOption);
  const batch = await batchQuery;

  if (!batch || !batch.subjects || batch.subjects.length === 0) return;

  const bulkOps = [];
  for (const studentId of studentIds) {
    for (const subjectId of batch.subjects) {
      bulkOps.push({
        updateOne: {
          filter: { studentId, subjectId, academicSessionId },
          update: {
            $setOnInsert: {
              studentId,
              subjectId,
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

  if (bulkOps.length > 0) {
    await Enrollment.bulkWrite(bulkOps, sessionOption ? { session: sessionOption } : {});
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// CREATE STUDENT USER (Manual)
// ─────────────────────────────────────────────────────────────────────────────
export const createStudentUser = async (data) => {
  const {
    name,
    email,
    password,
    rollNumber,
    enrollmentNumber,
    departmentId,
    admissionSessionId,
    admissionYear,
    currentSemester = 1,
    dateOfBirth,
    phone,
    guardianName,
    guardianPhone,
    address,
  } = data;

  // 1. Validate using shared field rules
  const validation = validateAndNormalizeStudentPayload({
    name,
    email,
    password,
    rollNumber,
    enrollmentNumber,
    admissionYear,
    phone,
    guardianName,
  });
  if (!validation.valid) {
    throw new ApiError(422, "Validation failed", validation.errors);
  }
  const clean = validation.normalized;

  // 2. Verify department & session ownership
  const department = await Department.findOne({ _id: departmentId, isActive: true });
  if (!department) {
    throw new ApiError(404, "Department not found or is inactive.");
  }

  const session = await AcademicSession.findOne({ _id: admissionSessionId, isActive: true });
  if (!session) {
    throw new ApiError(404, "Academic session not found or is inactive.");
  }
  if (session.departmentId.toString() !== department._id.toString()) {
    throw new ApiError(400, "Selected academic session does not belong to the selected department.");
  }

  // 3. Check duplicates up front
  const [emailExists, rollExists, enrollExists] = await Promise.all([
    User.findOne({ email: clean.email }).select("_id"),
    Student.findOne({ rollNumber: clean.rollNumber }).select("_id"),
    Student.findOne({ enrollmentNumber: clean.enrollmentNumber }).select("_id"),
  ]);

  if (emailExists) {
    throw new ApiError(409, `A user with email '${clean.email}' already exists.`);
  }
  if (rollExists) {
    throw new ApiError(409, `Roll number '${clean.rollNumber}' is already registered.`);
  }
  if (enrollExists) {
    throw new ApiError(409, `Enrollment number '${clean.enrollmentNumber}' is already registered.`);
  }

  const sem = parseInt(currentSemester, 10) || 1;

  // 4. Create User + Student + Batch Enrollments atomically with fallback rollback
  let newUser;
  let newStudent;

  try {
    newUser = await User.create({
      name: clean.name,
      email: clean.email,
      password: clean.password,
      role: "student",
    });

    newStudent = await Student.create({
      userId: newUser._id,
      rollNumber: clean.rollNumber,
      enrollmentNumber: clean.enrollmentNumber,
      departmentId,
      admissionSessionId,
      admissionYear: clean.admissionYear,
      currentSemester: sem,
      ...(dateOfBirth && { dateOfBirth }),
      ...(clean.phone && { phone: clean.phone }),
      ...(clean.guardianName && { guardianName: clean.guardianName }),
      ...(guardianPhone && { guardianPhone }),
      ...(address && { address }),
    });

    await syncNewStudentsToBatchSubjects([newStudent._id], {
      departmentId,
      academicSessionId: admissionSessionId,
      semester: sem,
    });
  } catch (error) {
    if (newStudent?._id) {
      await Enrollment.deleteMany({ studentId: newStudent._id }).catch(() => {});
      await Student.findByIdAndDelete(newStudent._id).catch(() => {});
    }
    if (newUser?._id) {
      await User.findByIdAndDelete(newUser._id).catch(() => {});
    }
    throw error;
  }

  return await Student.findById(newStudent._id)
    .populate("userId", "name email role isActive createdAt")
    .populate("departmentId", "name code")
    .populate("admissionSessionId", "label");
};

// ─────────────────────────────────────────────────────────────────────────────
// GENERATE EXCEL TEMPLATE FOR BULK STUDENT IMPORT
// ─────────────────────────────────────────────────────────────────────────────
export const generateStudentExcelTemplateBuffer = async ({ department, session } = {}) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "College Academic Portal";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Students");
  sheet.columns = STUDENT_EXCEL_COLUMNS.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width,
  }));

  // Style header row clearly
  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell, colNumber) => {
    const colDef = STUDENT_EXCEL_COLUMNS[colNumber - 1];
    cell.font = { bold: true, color: { argb: "FF080B11" }, size: 11 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: colDef?.required ? "FF2DD4BF" : "FF94A3B8" },
    };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FF1E293B" } },
    };
  });

  // Format text columns so Excel preserves leading zeros / phone numbers
  ["password", "rollNumber", "enrollmentNumber", "phone"].forEach((key) => {
    const col = sheet.getColumn(key);
    col.numFmt = "@";
  });

  // Add second Instructions worksheet (keeps Row 2 of Students clean for immediate entry)
  const guide = workbook.addWorksheet("Instructions");
  guide.columns = [
    { header: "Field / Column Name", key: "column", width: 24 },
    { header: "Required", key: "required", width: 12 },
    { header: "Format & Rules", key: "rules", width: 58 },
    { header: "Example", key: "example", width: 28 },
  ];
  guide.getRow(1).font = { bold: true };

  const examples = {
    name: ["2 to 100 characters", "Aarav Sharma"],
    email: ["Valid unique student email address", "aarav.sharma@student.college.com"],
    password: ["Minimum 8 characters", "Student@1234"],
    rollNumber: ["Unique college roll number (max 20 chars)", "BCA-2026-001"],
    enrollmentNumber: ["Unique university enrollment number", "EN20260001"],
    admissionYear: ["4-digit year (e.g. 2026)", String(new Date().getFullYear())],
    phone: ["Optional 10-digit phone number", "9876543210"],
    guardianName: ["Optional guardian full name (max 100 chars)", "Rajesh Sharma"],
  };

  STUDENT_EXCEL_COLUMNS.forEach((col) => {
    const [rules, example] = examples[col.key] || ["", ""];
    guide.addRow({
      column: col.header,
      required: col.required ? "Yes" : "Optional",
      rules,
      example,
    });
  });

  if (department || session) {
    guide.addRow({});
    guide.addRow({
      column: "Target Context",
      required: "Auto-Assigned",
      rules: `All imported students will be assigned to ${department?.name || "Selected Dept"} (${department?.code || ""}) • Session ${session?.label || ""} • Semester 1`,
      example: "Do not rename Sheet 1 headers",
    });
  }

  return await workbook.xlsx.writeBuffer();
};

// ─────────────────────────────────────────────────────────────────────────────
// BULK IMPORT STUDENTS FROM EXCEL (STRICT ALL-OR-NOTHING)
// ─────────────────────────────────────────────────────────────────────────────
export const bulkImportStudentsFromExcelService = async ({
  fileBuffer,
  originalName = "",
  departmentId,
  admissionSessionId,
}) => {
  // 1. Verify file extension & buffer
  const lowerName = originalName.toLowerCase();
  if (!lowerName.endsWith(".xlsx") && !lowerName.endsWith(".xls")) {
    throw new ApiError(400, "Unsupported file format. Please upload an Excel file (.xlsx or .xls).");
  }

  const [department, session] = await Promise.all([
    Department.findOne({ _id: departmentId, isActive: true }),
    AcademicSession.findOne({ _id: admissionSessionId, isActive: true }),
  ]);

  if (!department) {
    throw new ApiError(404, "Department not found or is inactive.");
  }
  if (!session) {
    throw new ApiError(404, "Academic session not found or is inactive.");
  }
  if (session.departmentId.toString() !== department._id.toString()) {
    throw new ApiError(400, "Selected academic session does not belong to the selected department.");
  }

  // 2. Load Excel workbook
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(fileBuffer);
  } catch {
    throw new ApiError(
      400,
      "Unable to read Excel file. Please ensure it is a valid .xlsx workbook created from the provided template."
    );
  }

  const sheet = workbook.getWorksheet("Students") || workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 2) {
    throw new ApiError(400, "The uploaded Excel sheet contains no student records.");
  }

  // 3. Validate header row against STUDENT_EXCEL_COLUMNS
  const headerRow = sheet.getRow(1);
  const headerIndexMap = new Map(); // normalizedHeader -> colIndex
  headerRow.eachCell((cell, colNumber) => {
    const label = extractScalarString(cell.value).toLowerCase();
    if (label) headerIndexMap.set(label, colNumber);
  });

  const missingHeaders = STUDENT_EXCEL_COLUMNS.filter(
    (col) => !headerIndexMap.has(col.header.toLowerCase())
  ).map((col) => col.header);

  if (missingHeaders.length > 0) {
    throw new ApiError(
      400,
      `Excel template columns mismatch. Missing expected column(s): ${missingHeaders.join(", ")}. Please use the Download Excel Template button.`
    );
  }

  // 4. Read all non-empty data rows
  const parsedRows = [];
  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const rawRecord = {};
    let hasAnyValue = false;

    for (const col of STUDENT_EXCEL_COLUMNS) {
      const colIdx = headerIndexMap.get(col.header.toLowerCase());
      const cellVal = colIdx ? row.getCell(colIdx).value : "";
      const strVal = extractScalarString(cellVal);
      if (strVal !== "") hasAnyValue = true;
      rawRecord[col.key] = strVal;
    }

    if (hasAnyValue) {
      parsedRows.push({ rowNumber: r, raw: rawRecord });
    }
  }

  if (parsedRows.length === 0) {
    throw new ApiError(400, "No student records found in the uploaded Excel file.");
  }

  // 5. PASS 1 — Full Pre-Flight Validation & Duplicate Detection (ZERO DB writes)
  const rowResults = [];
  const seenEmails = new Map();
  const seenRolls = new Map();
  const seenEnrollments = new Map();

  for (const item of parsedRows) {
    const check = validateAndNormalizeStudentPayload(item.raw);
    const clean = check.normalized;
    const messages = check.errors.map((e) => e.message);
    let isDuplicate = false;

    // Detect duplicates inside the Excel file
    if (clean.email) {
      if (seenEmails.has(clean.email)) {
        isDuplicate = true;
        messages.push(`Duplicate Email '${clean.email}' in Excel (first seen at Row ${seenEmails.get(clean.email)})`);
      } else {
        seenEmails.set(clean.email, item.rowNumber);
      }
    }

    if (clean.rollNumber) {
      if (seenRolls.has(clean.rollNumber)) {
        isDuplicate = true;
        messages.push(`Duplicate Roll Number '${clean.rollNumber}' in Excel (first seen at Row ${seenRolls.get(clean.rollNumber)})`);
      } else {
        seenRolls.set(clean.rollNumber, item.rowNumber);
      }
    }

    if (clean.enrollmentNumber) {
      if (seenEnrollments.has(clean.enrollmentNumber)) {
        isDuplicate = true;
        messages.push(
          `Duplicate Enrollment Number '${clean.enrollmentNumber}' in Excel (first seen at Row ${seenEnrollments.get(clean.enrollmentNumber)})`
        );
      } else {
        seenEnrollments.set(clean.enrollmentNumber, item.rowNumber);
      }
    }

    rowResults.push({
      rowNumber: item.rowNumber,
      clean,
      messages,
      isDuplicate,
    });
  }

  // Bulk DB uniqueness check across all non-empty identifiers
  const allEmails = [...seenEmails.keys()];
  const allRolls = [...seenRolls.keys()];
  const allEnrollments = [...seenEnrollments.keys()];

  const [existingUsers, existingStudents] = await Promise.all([
    allEmails.length ? User.find({ email: { $in: allEmails } }).select("email") : [],
    allRolls.length || allEnrollments.length
      ? Student.find({
          $or: [
            ...(allRolls.length ? [{ rollNumber: { $in: allRolls } }] : []),
            ...(allEnrollments.length ? [{ enrollmentNumber: { $in: allEnrollments } }] : []),
          ],
        }).select("rollNumber enrollmentNumber")
      : [],
  ]);

  const dbEmailSet = new Set(existingUsers.map((u) => u.email.toLowerCase()));
  const dbRollSet = new Set(existingStudents.map((s) => s.rollNumber.toUpperCase()));
  const dbEnrollSet = new Set(existingStudents.map((s) => s.enrollmentNumber));

  for (const entry of rowResults) {
    const { clean, messages } = entry;
    if (clean.email && dbEmailSet.has(clean.email)) {
      entry.isDuplicate = true;
      messages.push(`Email '${clean.email}' is already registered in the database`);
    }
    if (clean.rollNumber && dbRollSet.has(clean.rollNumber)) {
      entry.isDuplicate = true;
      messages.push(`Roll Number '${clean.rollNumber}' is already registered in the database`);
    }
    if (clean.enrollmentNumber && dbEnrollSet.has(clean.enrollmentNumber)) {
      entry.isDuplicate = true;
      messages.push(`Enrollment Number '${clean.enrollmentNumber}' is already registered in the database`);
    }
  }

  const failedRows = rowResults.filter((r) => r.messages.length > 0);
  const duplicateRows = failedRows.filter((r) => r.isDuplicate);

  // Strict All-or-Nothing abort if ANY row failed or duplicated
  if (failedRows.length > 0) {
    return {
      imported: false,
      totalRecords: parsedRows.length,
      importedCount: 0,
      failedCount: failedRows.length,
      duplicateCount: duplicateRows.length,
      errors: failedRows.map((r) => ({
        row: r.rowNumber,
        name: r.clean.name || "(empty)",
        rollNumber: r.clean.rollNumber || "(empty)",
        email: r.clean.email || "(empty)",
        isDuplicate: r.isDuplicate,
        reasons: r.messages,
      })),
    };
  }

  // 6. PASS 2 — Atomic Transaction (with standalone MongoDB rollback fallback)
  const writeAllStudents = async (mongoSession = undefined) => {
    const createdUserIds = [];
    const createdStudentIds = [];

    try {
      for (const { clean } of rowResults) {
        const [createdUser] = await User.create(
          [
            {
              name: clean.name,
              email: clean.email,
              password: clean.password,
              role: "student",
            },
          ],
          mongoSession ? { session: mongoSession } : {}
        );
        createdUserIds.push(createdUser._id);

        const [createdStudent] = await Student.create(
          [
            {
              userId: createdUser._id,
              rollNumber: clean.rollNumber,
              enrollmentNumber: clean.enrollmentNumber,
              departmentId,
              admissionSessionId,
              admissionYear: clean.admissionYear,
              currentSemester: 1, // Strict 1st Semester intake
              ...(clean.phone && { phone: clean.phone }),
              ...(clean.guardianName && { guardianName: clean.guardianName }),
            },
          ],
          mongoSession ? { session: mongoSession } : {}
        );
        createdStudentIds.push(createdStudent._id);
      }

      await syncNewStudentsToBatchSubjects(
        createdStudentIds,
        { departmentId, academicSessionId: admissionSessionId, semester: 1 },
        mongoSession
      );

      return createdStudentIds;
    } catch (err) {
      // Compensating rollback when not using a MongoDB replica-set transaction
      if (!mongoSession) {
        if (createdStudentIds.length) {
          await Enrollment.deleteMany({ studentId: { $in: createdStudentIds } }).catch(() => {});
          await Student.deleteMany({ _id: { $in: createdStudentIds } }).catch(() => {});
        }
        if (createdUserIds.length) {
          await User.deleteMany({ _id: { $in: createdUserIds } }).catch(() => {});
        }
      }
      throw err;
    }
  };

  let createdStudentIds = [];
  const dbSession = await mongoose.startSession();
  try {
    await dbSession.withTransaction(async () => {
      createdStudentIds = await writeAllStudents(dbSession);
    });
  } catch (err) {
    if (isTransactionUnsupportedError(err)) {
      createdStudentIds = await writeAllStudents(undefined);
    } else {
      throw err;
    }
  } finally {
    await dbSession.endSession();
  }

  return {
    imported: true,
    totalRecords: parsedRows.length,
    importedCount: createdStudentIds.length,
    failedCount: 0,
    duplicateCount: 0,
    errors: [],
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// CREATE FACULTY USER
// ─────────────────────────────────────────────────────────────────────────────
export const createFacultyUser = async (data) => {
  const {
    name,
    email,
    password,
    role,
    employeeId,
    departmentId,
    designation,
    phone,
    qualification,
    joiningDate,
  } = data;

  const department = await Department.findOne({ _id: departmentId, isActive: true });
  if (!department) {
    throw new ApiError(404, `Department not found or is inactive.`);
  }

  const emailExists = await User.findOne({ email });
  if (emailExists) {
    throw new ApiError(409, `A user with email '${email}' already exists.`);
  }

  const empExists = await Faculty.findOne({ employeeId: employeeId.toUpperCase() });
  if (empExists) {
    throw new ApiError(409, `Employee ID '${employeeId}' is already registered.`);
  }

  if (role === "hod") {
    const existingHod = await Department.findOne({
      _id: departmentId,
      hod: { $ne: null },
    });
    if (existingHod) {
      throw new ApiError(
        409,
        `Department '${department.name}' already has an assigned HOD. Please remove the existing HOD first.`
      );
    }
  }

  let newUser;
  try {
    newUser = await User.create({ name, email, password, role });
  } catch (error) {
    throw error;
  }

  let newFaculty;
  try {
    newFaculty = await Faculty.create({
      userId: newUser._id,
      employeeId,
      departmentId,
      designation,
      ...(phone && { phone }),
      ...(qualification && { qualification }),
      ...(joiningDate && { joiningDate }),
    });

    if (role === "hod") {
      await Department.findByIdAndUpdate(departmentId, { hod: newFaculty._id });
    }
  } catch (error) {
    await User.findByIdAndDelete(newUser._id);
    throw error;
  }

  return await Faculty.findById(newFaculty._id)
    .populate("userId", "name email role isActive createdAt")
    .populate("departmentId", "name code");
};

// ─────────────────────────────────────────────────────────────────────────────
// PROFILE FETCHERS
// ─────────────────────────────────────────────────────────────────────────────
export const getStudentProfile = async (studentId) => {
  const student = await Student.findById(studentId)
    .populate("userId", "name email role isActive createdAt updatedAt")
    .populate("departmentId", "name code")
    .populate("admissionSessionId", "label startDate endDate");

  if (!student) {
    throw new ApiError(404, "Student profile not found.");
  }
  return student;
};

export const getFacultyProfile = async (facultyId) => {
  const faculty = await Faculty.findById(facultyId)
    .populate("userId", "name email role isActive createdAt updatedAt")
    .populate("departmentId", "name code")
    .populate("subjects", "name code semester");

  if (!faculty) {
    throw new ApiError(404, "Faculty profile not found.");
  }
  return faculty;
};

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN EDIT ANY STUDENT / FACULTY USER DETAILS
// ─────────────────────────────────────────────────────────────────────────────
export const updateUserByAdminService = async (userId, data = {}, requestingAdminId) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, "User not found.");
  }

  if (user.role === "admin") {
    throw new ApiError(403, "Administrator accounts cannot be edited from the directory.");
  }

  // 1. Validate & normalize common User fields
  if (data.name !== undefined) {
    const cleanName = String(data.name).trim();
    if (cleanName.length < 2 || cleanName.length > 100) {
      throw new ApiError(422, "Full Name must be 2–100 characters.");
    }
    user.name = cleanName;
  }

  if (data.email !== undefined) {
    const cleanEmail = String(data.email).trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      throw new ApiError(422, "Please provide a valid email address.");
    }
    if (cleanEmail !== user.email) {
      const emailTaken = await User.findOne({ email: cleanEmail, _id: { $ne: user._id } }).select("_id");
      if (emailTaken) {
        throw new ApiError(409, `Email '${cleanEmail}' is already registered to another user.`);
      }
      user.email = cleanEmail;
    }
  }

  if (data.password !== undefined && String(data.password).trim() !== "") {
    const cleanPass = String(data.password);
    if (cleanPass.length < 8) {
      throw new ApiError(422, "Password must be at least 8 characters.");
    }
    user.password = cleanPass;
  }

  if (data.isActive !== undefined) {
    if (user._id.toString() === requestingAdminId?.toString()) {
      throw new ApiError(400, "You cannot change your own active status.");
    }
    user.isActive = Boolean(data.isActive);
  }

  // 2. Role-specific updates
  if (user.role === "student") {
    const student = await Student.findOne({ userId: user._id });
    if (!student) {
      throw new ApiError(404, "Student profile not found.");
    }

    if (data.rollNumber !== undefined) {
      const cleanRoll = String(data.rollNumber).trim().toUpperCase();
      if (!cleanRoll || cleanRoll.length > 20) {
        throw new ApiError(422, "Roll Number is required and must not exceed 20 characters.");
      }
      if (cleanRoll !== student.rollNumber) {
        const rollTaken = await Student.findOne({
          rollNumber: cleanRoll,
          _id: { $ne: student._id },
        }).select("_id");
        if (rollTaken) {
          throw new ApiError(409, `Roll number '${cleanRoll}' is already registered.`);
        }
        student.rollNumber = cleanRoll;
      }
    }

    if (data.enrollmentNumber !== undefined) {
      const cleanEnroll = String(data.enrollmentNumber).trim();
      if (!cleanEnroll) {
        throw new ApiError(422, "Enrollment Number is required.");
      }
      if (cleanEnroll !== student.enrollmentNumber) {
        const enrollTaken = await Student.findOne({
          enrollmentNumber: cleanEnroll,
          _id: { $ne: student._id },
        }).select("_id");
        if (enrollTaken) {
          throw new ApiError(409, `Enrollment number '${cleanEnroll}' is already registered.`);
        }
        student.enrollmentNumber = cleanEnroll;
      }
    }

    const targetDeptId = data.departmentId || student.departmentId;
    if (data.departmentId !== undefined) {
      const dept = await Department.findOne({ _id: data.departmentId, isActive: true });
      if (!dept) throw new ApiError(404, "Selected department not found or inactive.");
      student.departmentId = data.departmentId;
    }

    if (data.admissionSessionId !== undefined) {
      const sess = await AcademicSession.findOne({ _id: data.admissionSessionId, isActive: true });
      if (!sess) throw new ApiError(404, "Selected academic session not found or inactive.");
      if (sess.departmentId.toString() !== targetDeptId.toString()) {
        throw new ApiError(400, "Selected academic session does not belong to the student's department.");
      }
      student.admissionSessionId = data.admissionSessionId;
    }

    if (data.currentSemester !== undefined) {
      const sem = parseInt(data.currentSemester, 10);
      if (Number.isNaN(sem) || sem < 1 || sem > 8) {
        throw new ApiError(422, "Semester must be between 1 and 8.");
      }
      student.currentSemester = sem;
    }

    if (data.admissionYear !== undefined) {
      const yr = parseInt(data.admissionYear, 10);
      const maxYear = new Date().getFullYear() + 1;
      if (Number.isNaN(yr) || yr < 2000 || yr > maxYear) {
        throw new ApiError(422, `Admission year must be between 2000 and ${maxYear}.`);
      }
      student.admissionYear = yr;
    }

    if (data.phone !== undefined) {
      const cleanPhone = String(data.phone || "").trim();
      if (cleanPhone && !PHONE_REGEX.test(cleanPhone)) {
        throw new ApiError(422, "Phone number must be a valid 10-digit number.");
      }
      student.phone = cleanPhone;
    }

    if (data.guardianName !== undefined) {
      const cleanGuardian = String(data.guardianName || "").trim();
      if (cleanGuardian.length > 100) {
        throw new ApiError(422, "Guardian name must not exceed 100 characters.");
      }
      student.guardianName = cleanGuardian;
    }

    if (data.status !== undefined) {
      if (!["active", "detained", "graduated", "dropped"].includes(data.status)) {
        throw new ApiError(422, "Invalid student status.");
      }
      student.status = data.status;
    }

    await user.save();
    await student.save();

    const updatedStudent = await Student.findById(student._id)
      .populate("userId", "name email role isActive createdAt")
      .populate("departmentId", "name code")
      .populate("admissionSessionId", "label");

    return { type: "student", user, profile: updatedStudent };
  }

  if (user.role === "faculty" || user.role === "hod") {
    const faculty = await Faculty.findOne({ userId: user._id });
    if (!faculty) {
      throw new ApiError(404, "Faculty profile not found.");
    }

    const oldRole = user.role;
    const newRole = data.role !== undefined ? data.role : oldRole;
    if (!["faculty", "hod"].includes(newRole)) {
      throw new ApiError(422, "Faculty role must be 'faculty' or 'hod'.");
    }

    const targetDeptId = data.departmentId || faculty.departmentId.toString();
    if (data.departmentId !== undefined) {
      const dept = await Department.findOne({ _id: data.departmentId, isActive: true });
      if (!dept) throw new ApiError(404, "Selected department not found or inactive.");
    }

    if (data.employeeId !== undefined) {
      const cleanEmp = String(data.employeeId).trim().toUpperCase();
      if (!cleanEmp || !/^[A-Z0-9-]+$/.test(cleanEmp)) {
        throw new ApiError(422, "Employee ID must contain only letters, numbers, and hyphens.");
      }
      if (cleanEmp !== faculty.employeeId) {
        const empTaken = await Faculty.findOne({
          employeeId: cleanEmp,
          _id: { $ne: faculty._id },
        }).select("_id");
        if (empTaken) {
          throw new ApiError(409, `Employee ID '${cleanEmp}' is already registered.`);
        }
        faculty.employeeId = cleanEmp;
      }
    }

    if (data.designation !== undefined) {
      const validDesignations = [
        "Professor",
        "Associate Professor",
        "Assistant Professor",
        "Lecturer",
        "Lab Instructor",
        "Guest Faculty",
      ];
      if (!validDesignations.includes(data.designation)) {
        throw new ApiError(422, "Invalid faculty designation.");
      }
      faculty.designation = data.designation;
    }

    if (data.phone !== undefined) {
      const cleanPhone = String(data.phone || "").trim();
      if (cleanPhone && !PHONE_REGEX.test(cleanPhone)) {
        throw new ApiError(422, "Phone number must be a valid 10-digit number.");
      }
      faculty.phone = cleanPhone;
    }

    if (data.qualification !== undefined) {
      const cleanQual = String(data.qualification || "").trim();
      if (cleanQual.length > 200) {
        throw new ApiError(422, "Qualification must not exceed 200 characters.");
      }
      faculty.qualification = cleanQual;
    }

    // Enforce single HOD per department & keep Department.hod in sync
    if (newRole === "hod") {
      const deptDoc = await Department.findById(targetDeptId).select("name hod");
      if (deptDoc?.hod && deptDoc.hod.toString() !== faculty._id.toString()) {
        throw new ApiError(
          409,
          `Department '${deptDoc.name}' already has an assigned HOD. Demote the existing HOD first.`
        );
      }
    }

    faculty.departmentId = targetDeptId;
    user.role = newRole;

    await user.save();
    await faculty.save();

    // Update Department.hod references
    await Department.updateMany({ hod: faculty._id }, { $set: { hod: null } });
    if (newRole === "hod") {
      await Department.findByIdAndUpdate(targetDeptId, { hod: faculty._id });
    }

    const updatedFaculty = await Faculty.findById(faculty._id)
      .populate("userId", "name email role isActive createdAt")
      .populate("departmentId", "name code");

    return { type: "faculty", user, profile: updatedFaculty };
  }

  throw new ApiError(400, "Unsupported user role.");
};

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN DELETE USER (STUDENT OR FACULTY/HOD) WITH CLEANUP
// ─────────────────────────────────────────────────────────────────────────────
export const deleteUserByAdminService = async (userId, requestingAdminId) => {
  if (userId.toString() === requestingAdminId?.toString()) {
    throw new ApiError(400, "You cannot delete your own administrator account.");
  }

  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, "User not found.");
  }

  if (user.role === "admin") {
    throw new ApiError(403, "Administrator accounts cannot be deleted.");
  }

  const executeDelete = async (mongoSession = undefined) => {
    const opt = mongoSession ? { session: mongoSession } : {};

    if (user.role === "student") {
      const student = await Student.findOne({ userId: user._id }, null, opt);
      if (student) {
        await Promise.all([
          Marks.deleteMany({ studentId: student._id }, opt),
          Attendance.deleteMany({ studentId: student._id }, opt),
          Enrollment.deleteMany({ studentId: student._id }, opt),
          Student.findByIdAndDelete(student._id, opt),
        ]);
      }
    } else if (user.role === "faculty" || user.role === "hod") {
      const faculty = await Faculty.findOne({ userId: user._id }, null, opt);
      if (faculty) {
        await Promise.all([
          Department.updateMany({ hod: faculty._id }, { $set: { hod: null } }, opt),
          Subject.updateMany({ assignedFaculty: faculty._id }, { $set: { assignedFaculty: null } }, opt),
          Faculty.findByIdAndDelete(faculty._id, opt),
        ]);
      }
    }

    await Notification.deleteMany({ recipientId: user._id }, opt);
    await User.findByIdAndDelete(user._id, opt);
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
    deletedUserId: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
};
