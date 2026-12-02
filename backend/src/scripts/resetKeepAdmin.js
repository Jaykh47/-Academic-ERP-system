/**
 * CLEAN DATABASE RESET SCRIPT (KEEP ADMIN ONLY)
 *
 * Deletes ALL academic, departmental, session, batch, subject, student, faculty,
 * enrollment, attendance, examination, marks, and notification records,
 * keeping ONLY admin user accounts (creating default admin@college.com if missing).
 */

import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import {
  User,
  Student,
  Faculty,
  Department,
  AcademicSession,
  Batch,
  Subject,
  Enrollment,
  ClassSession,
  Attendance,
  Examination,
  Marks,
  Notification,
} from "../models/index.js";

const resetKeepAdmin = async () => {
  try {
    console.log("🔌 Connecting to MongoDB...");
    await connectDB();

    console.log("🧹 Deleting all non-admin data across all collections...");
    const results = await Promise.all([
      Student.deleteMany({}),
      Faculty.deleteMany({}),
      Department.deleteMany({}),
      AcademicSession.deleteMany({}),
      Batch.deleteMany({}),
      Subject.deleteMany({}),
      Enrollment.deleteMany({}),
      ClassSession.deleteMany({}),
      Attendance.deleteMany({}),
      Examination.deleteMany({}),
      Marks.deleteMany({}),
      Notification.deleteMany({}),
      User.deleteMany({ role: { $ne: "admin" } }),
    ]);

    // Sync updated schema indexes
    await Promise.all([
      AcademicSession.syncIndexes(),
      Batch.syncIndexes(),
      Subject.syncIndexes(),
      Student.syncIndexes(),
    ]);

    // Verify at least one active admin user exists
    let adminUsers = await User.find({ role: "admin" }).select("name email role isActive");
    if (adminUsers.length === 0) {
      const created = await User.create({
        name: "System Administrator",
        email: "admin@college.com",
        password: "Admin@1234",
        role: "admin",
        isActive: true,
      });
      adminUsers = [created];
      console.log("👤 No admin found — created default admin@college.com / Admin@1234");
    }

    const totalDeleted = results.reduce((sum, r) => sum + (r.deletedCount || 0), 0);
    console.log(`✅ Deleted ${totalDeleted} non-admin record(s).`);
    console.log("🛡️ Preserved Admin account(s):");
    adminUsers.forEach((a) => {
      console.log(`   - ${a.name} (${a.email}) [active=${a.isActive}]`);
    });

    // Print remaining counts across every collection
    const counts = {
      users: await User.countDocuments(),
      students: await Student.countDocuments(),
      faculty: await Faculty.countDocuments(),
      departments: await Department.countDocuments(),
      sessions: await AcademicSession.countDocuments(),
      batches: await Batch.countDocuments(),
      subjects: await Subject.countDocuments(),
      enrollments: await Enrollment.countDocuments(),
      classSessions: await ClassSession.countDocuments(),
      attendance: await Attendance.countDocuments(),
      examinations: await Examination.countDocuments(),
      marks: await Marks.countDocuments(),
      notifications: await Notification.countDocuments(),
    };
    console.log("📊 Current DB Counts:", JSON.stringify(counts));
  } catch (err) {
    console.error("❌ Reset failed:", err);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
    process.exit();
  }
};

resetKeepAdmin();
