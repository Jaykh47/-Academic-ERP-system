/**
 * SHARED STUDENT FIELD DEFINITIONS & VALIDATION LOGIC
 *
 * Used identically by:
 * - Single manual student creation (POST /api/v1/admin/students)
 * - Bulk Excel student import (POST /api/v1/admin/students/bulk-upload)
 * - Excel template generator (GET /api/v1/admin/students/excel-template)
 */

export const STUDENT_EXCEL_COLUMNS = [
  { key: "name", header: "Full Name", width: 26, required: true },
  { key: "email", header: "Email", width: 32, required: true },
  { key: "password", header: "Password", width: 18, required: true },
  { key: "rollNumber", header: "Roll Number", width: 20, required: true },
  { key: "enrollmentNumber", header: "Enrollment Number", width: 22, required: true },
  { key: "admissionYear", header: "Admission Year", width: 16, required: true },
  { key: "phone", header: "Phone Number", width: 18, required: false },
  { key: "guardianName", header: "Guardian Name", width: 24, required: false },
];

export const EMAIL_REGEX = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,})+$/;
export const PHONE_REGEX = /^(\+?[0-9]{1,4}[\s-]?)?[0-9]{10}$/;

/**
 * Safely extract a clean scalar string from raw input or ExcelJS cell values
 * (handles Excel hyperlink objects like { text, hyperlink } and formula results).
 */
export const extractScalarString = (val) => {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    if (typeof val.text === "string") return val.text.trim();
    if (val.result !== undefined && val.result !== null) return String(val.result).trim();
    if (Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text || "").join("").trim();
    }
    return "";
  }
  return String(val).trim();
};

/**
 * Validate and normalize a single student record's 8 form/Excel fields.
 * Returns `{ valid: boolean, normalized: object, errors: Array<{ field, message }> }`.
 */
export const validateAndNormalizeStudentPayload = (raw = {}) => {
  const errors = [];

  const name = extractScalarString(raw.name);
  const email = extractScalarString(raw.email).toLowerCase();
  const password = extractScalarString(raw.password);
  const rollNumber = extractScalarString(raw.rollNumber).toUpperCase();
  const enrollmentNumber = extractScalarString(raw.enrollmentNumber);
  const rawAdmissionYear = extractScalarString(raw.admissionYear);
  const phone = extractScalarString(raw.phone);
  const guardianName = extractScalarString(raw.guardianName);

  // 1. Full Name
  if (!name) {
    errors.push({ field: "name", message: "Full Name is required" });
  } else if (name.length < 2 || name.length > 100) {
    errors.push({ field: "name", message: "Full Name must be 2–100 characters" });
  }

  // 2. Email
  if (!email) {
    errors.push({ field: "email", message: "Email is required" });
  } else if (!EMAIL_REGEX.test(email)) {
    errors.push({ field: "email", message: "Please provide a valid email address" });
  }

  // 3. Password
  if (!password) {
    errors.push({ field: "password", message: "Password is required" });
  } else if (password.length < 8) {
    errors.push({ field: "password", message: "Password must be at least 8 characters" });
  }

  // 4. Roll Number
  if (!rollNumber) {
    errors.push({ field: "rollNumber", message: "Roll Number is required" });
  } else if (rollNumber.length > 20) {
    errors.push({ field: "rollNumber", message: "Roll Number must not exceed 20 characters" });
  }

  // 5. Enrollment Number
  if (!enrollmentNumber) {
    errors.push({ field: "enrollmentNumber", message: "Enrollment Number is required" });
  }

  // 6. Admission Year
  const maxYear = new Date().getFullYear() + 1;
  const parsedYear = Number(rawAdmissionYear);
  if (!rawAdmissionYear) {
    errors.push({ field: "admissionYear", message: "Admission Year is required" });
  } else if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > maxYear) {
    errors.push({
      field: "admissionYear",
      message: `Admission Year must be an integer between 2000 and ${maxYear}`,
    });
  }

  // 7. Phone Number (optional)
  if (phone && !PHONE_REGEX.test(phone)) {
    errors.push({
      field: "phone",
      message: "Phone Number must be a valid 10-digit number",
    });
  }

  // 8. Guardian Name (optional)
  if (guardianName && guardianName.length > 100) {
    errors.push({
      field: "guardianName",
      message: "Guardian Name must not exceed 100 characters",
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    normalized: {
      name,
      email,
      password,
      rollNumber,
      enrollmentNumber,
      admissionYear: Number.isInteger(parsedYear) ? parsedYear : null,
      phone,
      guardianName,
    },
  };
};
