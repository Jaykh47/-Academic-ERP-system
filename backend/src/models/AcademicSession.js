import mongoose from "mongoose";

/**
 * ACADEMIC SESSION SCHEMA
 *
 * Scoped to a specific Department (e.g. BCA -> 2026-2027).
 * Each department independently manages its own academic sessions/years.
 * Only ONE session per department can be marked as `isCurrent: true`.
 */
const academicSessionSchema = new mongoose.Schema(
  {
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      required: [true, "Department is required"],
    },

    label: {
      type: String,
      required: [true, "Academic session label is required"],
      trim: true,
      set: (val) =>
        typeof val === "string"
          ? val.trim().replace(/[\u2013\u2014\u2212]/g, "-")
          : val,
      match: [
        /^\d{4}-\d{4}$/,
        "Session label must follow the format YYYY-YYYY (e.g. 2024-2025)",
      ],
    },

    startDate: {
      type: Date,
      required: [true, "Session start date is required"],
    },

    endDate: {
      type: Date,
      required: [true, "Session end date is required"],
    },

    // Only one session per department can be marked as "current"
    isCurrent: {
      type: Boolean,
      default: false,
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

academicSessionSchema.pre("validate", function () {
  if (this.startDate && this.endDate && this.endDate <= this.startDate) {
    this.invalidate("endDate", "End date must be after start date");
  }
});

// Only one session can be "current" within the same department
academicSessionSchema.pre("save", async function () {
  if (this.isModified("isCurrent") && this.isCurrent === true) {
    await mongoose.model("AcademicSession").updateMany(
      { _id: { $ne: this._id }, departmentId: this.departmentId },
      { $set: { isCurrent: false } }
    );
  }
});

// Compound uniqueness: label is unique per department
academicSessionSchema.index({ departmentId: 1, label: 1 }, { unique: true });
academicSessionSchema.index({ departmentId: 1, isCurrent: 1 });
academicSessionSchema.index({ isActive: 1 });

const AcademicSession = mongoose.model("AcademicSession", academicSessionSchema);
export default AcademicSession;
