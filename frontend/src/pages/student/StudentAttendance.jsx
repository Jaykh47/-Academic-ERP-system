import React, { useState, useEffect } from "react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { attendanceApi } from "../../api/attendanceApi";
import { LoadingSpinner } from "../../components/common/LoadingSpinner";
import { Badge } from "../../components/common/Badge";
import { StatCard } from "../../components/common/StatCard";
import {
  CalendarCheck,
  CheckCircle,
  AlertTriangle,
  Clock,
  BookOpen,
  Search,
  LayoutGrid,
  Table as TableIcon,
  Sparkles,
} from "lucide-react";

export const StudentAttendance = () => {
  const { user, profile } = useAuth();
  const { error } = useToast();

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("all"); // 'all' | 'eligible' | 'shortage'
  const [viewMode, setViewMode] = useState("grid"); // 'grid' | 'table'

  const studentId = profile?._id || user?.studentProfile?._id || profile?.id;

  useEffect(() => {
    const fetchData = async () => {
      if (!studentId && user?.role !== "student") {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const sumRes = await attendanceApi.getStudentSummary(studentId);
        setSummary(sumRes?.data?.summary || null);
      } catch (err) {
        error("Failed to load attendance records");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [studentId, user?.role]);

  if (loading) {
    return <LoadingSpinner label="Calculating attendance statistics..." />;
  }

  const subjectList = summary?.subjectWise || [];
  const overallPct = summary?.overallPercentage ?? 0;
  const isShortage = overallPct < 75 && (summary?.totalClasses || 0) > 0;

  const eligibleCount = subjectList.filter((s) => (s.percentage || 0) >= 75).length;
  const shortageCount = subjectList.filter(
    (s) => (s.percentage || 0) < 75 && (s.total || 0) > 0
  ).length;

  const filteredSubjects = subjectList.filter((s) => {
    const matchesSearch =
      (s.subjectName || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.subjectCode || "").toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;

    if (filterStatus === "eligible") return (s.percentage || 0) >= 75;
    if (filterStatus === "shortage") return (s.percentage || 0) < 75;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-alice tracking-tight">
            Attendance Records & Analysis
          </h1>
          <p className="text-xs text-alice-muted mt-1">
            Real-time subject-wise session tracking and examination eligibility analytics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={overallPct >= 75 ? "downy" : "warning"}>
            Overall: {overallPct}% ({overallPct >= 75 ? "Eligible" : "Shortage"})
          </Badge>
          <Badge variant="melrose">UGC Threshold: 75%</Badge>
        </div>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Overall Attendance"
          value={`${overallPct}%`}
          subvalue={isShortage ? "Below 75% minimum" : "Eligible for examinations"}
          icon={CalendarCheck}
          accent={isShortage ? "jonquil" : "downy"}
          trend={isShortage ? "Action required" : "Good standing"}
          trendType={isShortage ? "down" : "up"}
        />

        <StatCard
          title="Classes Attended"
          value={summary?.totalAttended || 0}
          subvalue={`Out of ${summary?.totalClasses || 0} total classes`}
          icon={CheckCircle}
          accent="downy"
          trend="Present sessions"
          trendType="up"
        />

        <StatCard
          title="Enrolled Subjects"
          value={subjectList.length || 0}
          subvalue="Current semester courses"
          icon={BookOpen}
          accent="melrose"
          trend="Active enrollment"
          trendType="neutral"
        />
      </div>

      {/* Subject-wise Attendance Section */}
      <div className="space-y-4">
        {/* Section Header with Search, Filter Chips & View Mode Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              Subject Attendance Analytics
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              ({filteredSubjects.length} of {subjectList.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search subject..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-xl bg-[#E1E9F4] dark:bg-[#0F1624] border border-slate-300/80 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:border-teal-600 dark:focus:border-teal-400 outline-none w-44 sm:w-52 transition-colors"
              />
            </div>

            {/* Filter Pills */}
            <div className="inline-flex rounded-xl bg-[#DCE4F0] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setFilterStatus("all")}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                  filterStatus === "all"
                    ? "bg-teal-600 dark:bg-teal-500 text-white dark:text-[#080B11] font-bold shadow-sm"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus("eligible")}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                  filterStatus === "eligible"
                    ? "bg-teal-600 dark:bg-teal-500 text-white dark:text-[#080B11] font-bold shadow-sm"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                Eligible ({eligibleCount})
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus("shortage")}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                  filterStatus === "shortage"
                    ? "bg-amber-600 dark:bg-amber-500 text-white dark:text-[#080B11] font-bold shadow-sm"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                Shortage ({shortageCount})
              </button>
            </div>

            {/* View Mode Toggle: Grid Pattern vs Table Pattern */}
            <div className="inline-flex rounded-xl bg-[#DCE4F0] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-teal-600 dark:bg-teal-500 text-white dark:text-[#080B11] font-bold shadow-sm"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Grid Pattern</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                  viewMode === "table"
                    ? "bg-teal-600 dark:bg-teal-500 text-white dark:text-[#080B11] font-bold shadow-sm"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                <TableIcon className="w-3.5 h-3.5" />
                <span>Table Pattern</span>
              </button>
            </div>
          </div>
        </div>

        {/* 1. Grid Pattern (Compact Analytical Cards in Responsive Grid) */}
        {viewMode === "grid" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-4.5">
            {filteredSubjects.length > 0 ? (
              filteredSubjects.map((s, idx) => {
                const total = s.total || 0;
                const attended = s.attended || 0;
                const missed = Math.max(0, total - attended);
                const pct =
                  s.percentage !== undefined
                    ? s.percentage
                    : total > 0
                    ? Math.round((attended / total) * 100)
                    : 100;
                const isEligible = pct >= 75;
                const isCritical = pct < 60 && total > 0;

                // Palette strictly adhering to institutional site theme
                const barGradient =
                  total === 0
                    ? "bg-slate-300 dark:bg-slate-700"
                    : isEligible
                    ? "bg-gradient-to-r from-teal-600 via-teal-500 to-teal-400 dark:from-teal-500 dark:via-teal-400 dark:to-teal-300 shadow-[0_0_12px_rgba(45,212,191,0.35)]"
                    : isCritical
                    ? "bg-gradient-to-r from-rose-600 via-rose-500 to-rose-400 shadow-[0_0_12px_rgba(244,63,94,0.35)]"
                    : "bg-gradient-to-r from-amber-500 via-amber-400 to-amber-300 shadow-[0_0_12px_rgba(250,204,21,0.35)]";

                const pillStyles =
                  total === 0
                    ? "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/[0.08]"
                    : isEligible
                    ? "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/25 shadow-[0_0_14px_rgba(45,212,191,0.12)]"
                    : isCritical
                    ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25 shadow-[0_0_14px_rgba(244,63,94,0.12)]"
                    : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25 shadow-[0_0_14px_rgba(250,204,21,0.12)]";

                const fillWidth = total === 0 ? 0 : Math.min(100, Math.max(0, pct));

                const cardSurface =
                  total === 0
                    ? "bg-[#EEF3F8] border-slate-300/80"
                    : isEligible
                    ? "bg-[#E6F3F0] border-teal-600/25"
                    : isCritical
                    ? "bg-[#F8EAEF] border-rose-600/25"
                    : "bg-[#F7EFE0] border-amber-600/25";

                return (
                  <div
                    key={s.subjectId || idx}
                    className={`relative overflow-hidden rounded-2xl ${cardSurface} dark:bg-[#0D121D]/80 backdrop-blur-xl border dark:border-white/[0.07] p-4 sm:p-5 shadow-sm dark:shadow-[0_4px_24px_-2px_rgba(0,0,0,0.5)] hover:border-teal-600/45 dark:hover:border-teal-500/35 transition-all duration-300 flex flex-col justify-between gap-3.5`}
                  >
                    {/* Top line: Subject Title, Code & Semester */}
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3
                          className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight line-clamp-1"
                          title={s.subjectName || "Subject"}
                        >
                          {s.subjectName || "Subject"}
                        </h3>
                        <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#DCE5F2] dark:bg-[#080C14] text-teal-800 dark:text-teal-400 border border-slate-300/80 dark:border-white/[0.08] shrink-0">
                          {s.subjectCode}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        Semester {s.semester || 1} • {s.credits || 3} Credits
                      </div>
                    </div>

                    {/* Middle line: Analytical Progress Track & Percentage Badge */}
                    <div className="flex items-center gap-3">
                      {/* Track with 75% target threshold marker dot */}
                      <div className="relative flex-1 h-2.5 rounded-full bg-slate-200 dark:bg-[#131A29] border border-slate-300/60 dark:border-white/[0.05] overflow-visible">
                        {/* Progress Fill */}
                        <div className="absolute inset-0 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ease-out ${barGradient}`}
                            style={{ width: `${fillWidth}%` }}
                          />
                        </div>

                        {/* 75% Mandatory Minimum Threshold Indicator Dot */}
                        <div
                          className="absolute top-1/2 -translate-y-1/2 left-[75%] -translate-x-1/2 w-2 h-2 rounded-full bg-slate-700 dark:bg-slate-300/80 ring-2 ring-white dark:ring-[#0D121D] shadow-sm z-10 pointer-events-none"
                          title="75% Mandatory Minimum Attendance Threshold"
                        />
                      </div>

                      {/* Percentage Badge Box */}
                      <div
                        className={`px-2.5 py-1 rounded-xl font-mono font-bold text-xs shrink-0 min-w-[65px] text-center border ${pillStyles}`}
                      >
                        {total === 0 ? "N/A" : `${pct % 1 === 0 ? pct : Number(pct).toFixed(2)}%`}
                      </div>
                    </div>

                    {/* Bottom line: Sessions Count & Eligibility Status */}
                    <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-slate-200/80 dark:border-white/[0.04]">
                      <div className="font-mono text-slate-500 dark:text-slate-400 text-[11px]">
                        <strong className="text-slate-800 dark:text-slate-200 font-semibold">{attended}</strong> of{" "}
                        <strong className="text-slate-800 dark:text-slate-200 font-semibold">{total}</strong> sessions
                      </div>

                      <div>
                        {total === 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/[0.08]">
                            No sessions
                          </span>
                        ) : isEligible ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-500/10 text-teal-700 dark:text-teal-400 border border-teal-500/25">
                            <CheckCircle className="w-2.5 h-2.5" /> Eligible
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                            <AlertTriangle className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
                            {s.classesNeededFor75 > 0
                              ? `Need +${s.classesNeededFor75}`
                              : "Shortage"}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="col-span-full p-8 rounded-2xl bg-[#EEF3F8] dark:bg-[#0D121D]/60 border border-slate-300/80 dark:border-white/[0.07] text-center text-slate-600 dark:text-slate-400 text-sm">
                No course attendance records matched your filter.
              </div>
            )}
          </div>
        )}

        {/* 2. Table Pattern (Compact Table with Inline Analytical Progress) */}
        {viewMode === "table" && (
          <div className="rounded-2xl md:rounded-3xl bg-[#EEF3F8] dark:bg-[#0D121D]/80 backdrop-blur-xl border border-slate-300/80 dark:border-white/[0.07] p-4 sm:p-5 shadow-sm dark:shadow-xl space-y-3">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-alice">
                <thead className="bg-[#DCE5F2] dark:bg-[#131A29]/80 text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-400 border-b border-slate-300/80 dark:border-white/[0.08]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Course & Code</th>
                    <th className="py-3 px-3 font-semibold text-center">Sessions</th>
                    <th className="py-3 px-3 font-semibold text-center">Missed</th>
                    <th className="py-3 px-4 font-semibold text-center min-w-[200px]">Attendance Analytics</th>
                    <th className="py-3 px-3 font-semibold text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06] text-xs">
                  {filteredSubjects.length > 0 ? (
                    filteredSubjects.map((s, idx) => {
                      const total = s.total || 0;
                      const attended = s.attended || 0;
                      const missed = Math.max(0, total - attended);
                      const pct =
                        s.percentage !== undefined
                          ? s.percentage
                          : total > 0
                          ? Math.round((attended / total) * 100)
                          : 100;
                      const isEligible = pct >= 75;
                      const isCritical = pct < 60 && total > 0;

                      const barGradient =
                        total === 0
                          ? "bg-slate-300 dark:bg-slate-700"
                          : isEligible
                          ? "bg-gradient-to-r from-teal-600 via-teal-500 to-teal-400 dark:from-teal-500 dark:via-teal-400 dark:to-teal-300"
                          : isCritical
                          ? "bg-gradient-to-r from-rose-600 via-rose-500 to-rose-400"
                          : "bg-gradient-to-r from-amber-500 via-amber-400 to-amber-300";

                      const pillStyles =
                        total === 0
                          ? "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/[0.08]"
                          : isEligible
                          ? "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/25"
                          : isCritical
                          ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25"
                          : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25";

                      const fillWidth = total === 0 ? 0 : Math.min(100, Math.max(0, pct));

                      return (
                        <tr
                          key={s.subjectId || idx}
                          className="hover:bg-[#E4ECF7] dark:hover:bg-white/[0.02] transition-colors"
                        >
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900 dark:text-white line-clamp-1">{s.subjectName || "Subject"}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                              <span className="text-teal-700 dark:text-teal-400 font-semibold">{s.subjectCode}</span>
                              <span className="mx-1 text-slate-400 dark:text-slate-600">•</span>
                              <span>Sem {s.semester || 1} ({s.credits || 3} Cr)</span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-medium text-slate-700 dark:text-slate-200">
                            {attended} / {total}
                          </td>
                          <td className="py-3 px-3 text-center font-mono text-rose-600 dark:text-rose-400 font-medium">
                            {missed}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="relative flex-1 h-2 rounded-full bg-slate-200 dark:bg-[#131A29] border border-slate-300/60 dark:border-white/[0.05] overflow-visible">
                                <div className="absolute inset-0 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${barGradient}`}
                                    style={{ width: `${fillWidth}%` }}
                                  />
                                </div>
                                <div
                                  className="absolute top-1/2 -translate-y-1/2 left-[75%] -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-slate-700 dark:bg-slate-300/80 ring-1 ring-white dark:ring-[#0D121D]"
                                  title="75% Requirement"
                                />
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded-lg font-mono font-bold text-[11px] min-w-[55px] text-center border ${pillStyles}`}
                              >
                                {total === 0 ? "N/A" : `${pct % 1 === 0 ? pct : Number(pct).toFixed(2)}%`}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            {total === 0 ? (
                              <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                None
                              </span>
                            ) : isEligible ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-teal-500/10 text-teal-700 dark:text-teal-400 border border-teal-500/25">
                                <CheckCircle className="w-2.5 h-2.5" /> Eligible
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                                <AlertTriangle className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" /> Shortage
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500 dark:text-slate-400 text-xs">
                        No attendance records found for this semester.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
