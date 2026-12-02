import mongoose from "mongoose";

/**
 * BATCH SCHEMA
 *
 * Represents a semester cohort (Semester 1 to 8) inside a specific
 * Department and Academic Session.
 *
 * Creating a Batch for Semester S automatically progresses all active students
 * in that Academic Session to `currentSemester = S` and enrolls them in all
 * subjects linked to this Batch.
 */
const batchSchema = new mongoose.Schema(
  {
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

    semester: {
      type: Number,
      required: [true, "Semester is required"],
      min: [1, "Semester must be at least 1"],
      max: [8, "Semester must not exceed 8"],
    },

    subjects: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Subject",
      },
    ],

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Only ONE active Batch per Academic Session under a Department at a time
batchSchema.index(
  { departmentId: 1, academicSessionId: 1 },
  { unique: true }
);
batchSchema.index({ isActive: 1 });

const Batch = mongoose.model("Batch", batchSchema);
export default Batch;
