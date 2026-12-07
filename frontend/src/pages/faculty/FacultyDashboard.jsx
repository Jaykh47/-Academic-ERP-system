import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { academicApi } from "../../api/academicApi";
import { StatCard } from "../../components/common/StatCard";
import { LoadingSpinner } from "../../components/common/LoadingSpinner";
import { Badge } from "../../components/common/Badge";
import {
  BookOpen,
  CalendarCheck,
  Award,
  Users,
  CheckSquare,
  Layers,
} from "lucide-react";

export const FacultyDashboard = () => {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [subjects, setSubjects] = useState([]);
  const [stats, setStats] = useState({
    assignedCoursesCount: 0,
    classSessionsCount: 0,
    submittedSessionsCount: 0,
    totalStudentsCount: 0,
  });

  useEffect(() => {
    const fetchFacultyData = async () => {
      try {
        setLoading(true);
        const res = await academicApi.getFacultyDashboard();
        const data = res?.data || {};
        setSubjects(data.subjects || []);
        setStats(
          data.stats || {
            assignedCoursesCount: 0,
            classSessionsCount: 0,
            submittedSessionsCount: 0,
            totalStudentsCount: 0,
          }
        );
      } catch {
        setSubjects([]);
      } finally {
        setLoading(false);
      }
    };

    fetchFacultyData();
  }, []);

  if (loading) {
    return <LoadingSpinner label="Loading faculty classes and courses..." />;
  }

  return (
    <div className="space-y-6">
      {/* Faculty Welcome Banner */}
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-[#E4E7FA] via-[#ECEFF8] to-[#E2E9F6] dark:bg-none dark:bg-[#0D121D]/80 backdrop-blur-xl border border-indigo-600/20 dark:border-white/[0.07] p-6 md:p-8 shadow-sm dark:shadow-[0_4px_24px_-2px_rgba(0,0,0,0.5)]">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#DCE4F2] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-xs font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
              <span className="text-slate-600 dark:text-slate-400">FACULTY PORTAL</span>
              {profile?.employeeId && (
                <>
                  <span className="text-slate-400 dark:text-slate-600">•</span>
                  <span className="text-indigo-700 dark:text-indigo-300 font-semibold">{profile.employeeId}</span>
                </>
              )}
              {profile?.designation && (
                <>
                  <span className="text-slate-400 dark:text-slate-600">•</span>
                  <span className="text-slate-700 dark:text-slate-300">{profile.designation}</span>
                </>
              )}
            </div>

            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Faculty Dashboard
            </h1>
            <p className="text-xs md:text-sm text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
              Mark class attendance, enter examination marks, and manage your assigned subject modules.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start md:self-auto shrink-0">
            <Link
              to="/faculty/attendance"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-[#080B11] font-semibold text-xs transition-all shadow-sm dark:shadow-[0_1px_3px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.3)] hover:shadow-[0_0_16px_rgba(13,148,136,0.25)] dark:hover:shadow-[0_0_16px_rgba(45,212,191,0.35)]"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Take Attendance</span>
            </Link>

            <Link
              to="/faculty/marks"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#DCE4F1] hover:bg-[#D0DBE9] dark:bg-[#111726] dark:hover:bg-[#182135] text-slate-800 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white border border-slate-300/90 dark:border-white/[0.1] hover:border-slate-400 dark:hover:border-white/20 font-medium text-xs transition-all shadow-sm"
            >
              <Award className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Record Marks</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Metrics Row (100% Real DB Stats) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          title="Assigned Courses"
          value={stats.assignedCoursesCount}
          subvalue="Active subject assignments"
          icon={BookOpen}
          accent="melrose"
          trend={stats.assignedCoursesCount > 0 ? "Assigned" : "None assigned"}
          trendType="neutral"
        />

        <StatCard
          title="Class Sessions"
          value={stats.classSessionsCount}
          subvalue={`${stats.submittedSessionsCount} submitted`}
          icon={CalendarCheck}
          accent="downy"
          trend={stats.classSessionsCount > 0 ? "Schedules logged" : "No sessions yet"}
          trendType={stats.classSessionsCount > 0 ? "up" : "neutral"}
        />

        <StatCard
          title="Total Students"
          value={stats.totalStudentsCount}
          subvalue="Enrolled across your courses"
          icon={Users}
          accent="jonquil"
          trend={stats.totalStudentsCount > 0 ? "Active learners" : "No enrollments"}
          trendType={stats.totalStudentsCount > 0 ? "up" : "neutral"}
        />
      </div>

      {/* Course Assignments List */}
      <div className="rounded-xl bg-[#EEF3F8] dark:bg-[#0D121D]/80 backdrop-blur-xl border border-slate-300/80 dark:border-white/[0.07] p-5 shadow-sm dark:shadow-[0_4px_24px_-2px_rgba(0,0,0,0.5)] space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-300/80 dark:border-white/[0.06]">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">My Courses</h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Select a course to schedule classes, mark attendance, or enter student marks
            </p>
          </div>
        </div>

        {subjects.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            No subjects are currently assigned to your account. Contact the administrator to assign subjects in Academic Setup.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {subjects.map((sub) => (
              <div
                key={sub._id}
                className="p-4 rounded-xl bg-[#E3EAF5] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.07] hover:border-indigo-500/60 dark:hover:border-indigo-500/40 transition-all space-y-3.5 group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#DDF0EE] dark:bg-[#0D121D] text-teal-800 dark:text-teal-300 border border-teal-600/25 dark:border-teal-500/20 font-bold">
                      {sub.code}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-1.5 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors">
                      {sub.name}
                    </h4>
                  </div>
                  <Badge variant="melrose">{sub.credits} Credits</Badge>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-300/70 dark:border-white/[0.05] text-[11px] font-mono text-slate-600 dark:text-slate-400">
                  <span>
                    Sem {sub.semester} • {sub.departmentId?.code || "—"}
                    {sub.academicSessionId?.label ? ` (${sub.academicSessionId.label})` : ""}
                  </span>
                  <span className="text-amber-700 dark:text-amber-300 font-semibold">{sub.enrolledCount || 0} Students</span>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Link
                    to={`/faculty/attendance?subjectId=${sub._id}`}
                    className="flex-1 text-center py-1.5 px-2.5 rounded-lg bg-[#EFF4FA] hover:bg-[#DAE5F4] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-300/90 dark:border-white/10 text-xs font-mono font-medium text-slate-800 dark:text-slate-200 transition-all"
                  >
                    Attendance ({sub.submittedSessionsCount || 0}/{sub.classSessionsCount || 0})
                  </Link>
                  <Link
                    to={`/faculty/marks?subjectId=${sub._id}`}
                    className="flex-1 text-center py-1.5 px-2.5 rounded-lg bg-[#E7E9FA] hover:bg-[#D8DDF8] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-indigo-300/80 dark:border-white/10 text-xs font-mono font-medium text-indigo-800 dark:text-indigo-300 transition-all"
                  >
                    Enter Marks
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
