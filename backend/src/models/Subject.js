import mongoose from "mongoose";

/**
 * SUBJECT SCHEMA
 *
 * A subject belongs to a specific Department, Academic Session, Batch, and Semester.
 * Example: "Database Management Systems" taught in BCA (2026-2027) Batch Semester 1.
 */

const SUBJECT_TYPES = ["theory", "practical", "project", "seminar"];

const subjectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Subject name is required"],
      trim: true,
      maxlength: [150, "Subject name must not exceed 150 characters"],
    },

    code: {
      type: String,
      required: [true, "Subject code is required"],
      uppercase: true,
      trim: true,
      maxlength: [20, "Subject code must not exceed 20 characters"],
    },

    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      required: [true, "Department is required"],
    },

    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AcademicSession",
      required: [true, "Academic session is required"],
    },

    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Batch",
      required: [true, "Batch is required"],
    },

    semester: {
      type: Number,
      required: [true, "Semester is required"],
      min: [1, "Semester must be at least 1"],
      max: [8, "Semester must not exceed 8"],
    },

    credits: {
      type: Number,
      required: [true, "Credits are required"],
      min: [1, "Credits must be at least 1"],
      max: [6, "Credits must not exceed 6"],
    },

    subjectType: {
      type: String,
      required: [true, "Subject type is required"],
      enum: {
        values: SUBJECT_TYPES,
        message: `Subject type must be one of: ${SUBJECT_TYPES.join(", ")}`,
      },
      default: "theory",
    },

    // Faculty member assigned to teach this batch subject
    assignedFaculty: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Faculty",
      default: null,
    },

    description: {
      type: String,
      trim: true,
      maxlength: [500, "Description must not exceed 500 characters"],
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Subject code is unique within a specific Batch
subjectSchema.index({ code: 1, batchId: 1 }, { unique: true });
subjectSchema.index({ departmentId: 1, academicSessionId: 1, semester: 1 });
subjectSchema.index({ assignedFaculty: 1 });
subjectSchema.index({ isActive: 1 });

const Subject = mongoose.model("Subject", subjectSchema);
export default Subject;
