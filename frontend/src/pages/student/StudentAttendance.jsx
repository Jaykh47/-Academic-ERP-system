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
  const [viewMode, setViewMode] = useState("cards"); // 'cards' | 'table'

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
            <h2 className="text-lg font-bold text-white tracking-tight">
              Subject Attendance Analytics
            </h2>
            <span className="text-xs text-slate-400 font-mono">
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
                className="pl-8 pr-3 py-1.5 rounded-xl bg-[#0F1624] border border-white/[0.08] text-xs text-white placeholder-slate-500 focus:border-teal-400 outline-none w-44 sm:w-52 transition-colors"
              />
            </div>

            {/* Filter Pills */}
            <div className="inline-flex rounded-xl bg-[#080C14] border border-white/[0.08] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setFilterStatus("all")}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                  filterStatus === "all"
                    ? "bg-teal-500 text-[#080B11] font-bold shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus("eligible")}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                  filterStatus === "eligible"
                    ? "bg-teal-500 text-[#080B11] font-bold shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Eligible ({eligibleCount})
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus("shortage")}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                  filterStatus === "shortage"
                    ? "bg-amber-500 text-[#080B11] font-bold shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Shortage ({shortageCount})
              </button>
            </div>

            {/* View Switch */}
            <div className="inline-flex rounded-xl bg-[#080C14] border border-white/[0.08] p-0.5 text-xs">
              <button
                type="button"
                title="Analytical Cards View"
                onClick={() => setViewMode("cards")}
                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                  viewMode === "cards"
                    ? "bg-white/[0.1] text-teal-400"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Detailed Table View"
                onClick={() => setViewMode("table")}
                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                  viewMode === "table"
                    ? "bg-white/[0.1] text-teal-400"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <TableIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Analytical Cards View (Matching Reference Design) */}
        {viewMode === "cards" && (
          <div className="space-y-4">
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
                    ? "bg-slate-700"
                    : isEligible
                    ? "bg-gradient-to-r from-teal-500 via-teal-400 to-teal-300 shadow-[0_0_12px_rgba(45,212,191,0.35)]"
                    : isCritical
                    ? "bg-gradient-to-r from-rose-600 via-rose-500 to-rose-400 shadow-[0_0_12px_rgba(244,63,94,0.35)]"
                    : "bg-gradient-to-r from-amber-500 via-amber-400 to-amber-300 shadow-[0_0_12px_rgba(250,204,21,0.35)]";

                const pillStyles =
                  total === 0
                    ? "bg-slate-800 text-slate-400 border-white/[0.08]"
                    : isEligible
                    ? "bg-teal-500/10 text-teal-300 border-teal-500/25 shadow-[0_0_14px_rgba(45,212,191,0.12)]"
                    : isCritical
                    ? "bg-rose-500/10 text-rose-300 border-rose-500/25 shadow-[0_0_14px_rgba(244,63,94,0.12)]"
                    : "bg-amber-500/10 text-amber-300 border-amber-500/25 shadow-[0_0_14px_rgba(250,204,21,0.12)]";

                const fillWidth = total === 0 ? 0 : Math.min(100, Math.max(0, pct));

                return (
                  <div
                    key={s.subjectId || idx}
                    className="relative overflow-hidden rounded-2xl md:rounded-3xl bg-[#0D121D]/80 backdrop-blur-xl border border-white/[0.07] p-5 sm:p-6 shadow-[0_4px_24px_-2px_rgba(0,0,0,0.5)] hover:border-teal-500/30 transition-all duration-300 space-y-3.5"
                  >
                    {/* Top line: Subject Name & Metadata */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                          {s.subjectName || "Subject"}
                        </h3>
                        <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-[#080C14] text-teal-400 border border-white/[0.08]">
                          {s.subjectCode}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
                        <span>Semester {s.semester || 1}</span>
                        <span className="text-slate-600">•</span>
                        <span>{s.credits || 3} Credits</span>
                      </div>
                    </div>

                    {/* Middle line: Analytical Progress Bar + Percentage Box */}
                    <div className="flex items-center gap-3 sm:gap-5">
                      {/* Track with 75% target threshold marker dot */}
                      <div className="relative flex-1 h-3 sm:h-3.5 rounded-full bg-[#131A29] border border-white/[0.05] overflow-visible">
                        {/* Progress Fill */}
                        <div className="absolute inset-0 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ease-out ${barGradient}`}
                            style={{ width: `${fillWidth}%` }}
                          />
                        </div>

                        {/* 75% Mandatory Threshold Indicator Dot */}
                        <div
                          className="absolute top-1/2 -translate-y-1/2 left-[75%] -translate-x-1/2 w-2 h-2 rounded-full bg-slate-300/80 ring-2 ring-[#0D121D] shadow-sm z-10 pointer-events-none"
                          title="75% Mandatory Minimum Attendance Threshold"
                        />
                      </div>

                      {/* Percentage Badge Box */}
                      <div
                        className={`px-3.5 py-1.5 rounded-xl sm:rounded-2xl font-mono font-bold text-xs sm:text-sm shrink-0 min-w-[70px] sm:min-w-[80px] text-center border ${pillStyles}`}
                      >
                        {total === 0 ? "N/A" : `${pct % 1 === 0 ? pct : Number(pct).toFixed(2)}%`}
                      </div>
                    </div>

                    {/* Bottom line: Sessions Count & Eligibility Status */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-slate-400">
                        <span>
                          <strong className="text-slate-200 font-bold">{attended}</strong> of{" "}
                          <strong className="text-slate-200 font-bold">{total}</strong> sessions
                        </span>
                        <span className="text-slate-600">•</span>
                        <span className="text-slate-500 font-sans">
                          {s.present || 0} present, {s.late || 0} late, {missed} missed
                        </span>
                      </div>

                      <div>
                        {total === 0 ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-400 border border-white/[0.08]">
                            <Clock className="w-3 h-3" /> No sessions held yet
                          </span>
                        ) : isEligible ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-teal-500/10 text-teal-400 border border-teal-500/25">
                            <CheckCircle className="w-3 h-3" /> Eligible for Examination
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-300 border border-amber-500/25">
                            <AlertTriangle className="w-3 h-3 text-amber-400" />
                            {s.classesNeededFor75 > 0
                              ? `Attend next ${s.classesNeededFor75} classes to reach 75%`
                              : "Attendance Shortage (<75%)"}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 rounded-2xl bg-[#0D121D]/60 border border-white/[0.07] text-center text-slate-400 text-sm">
                No course attendance records matched your filter.
              </div>
            )}
          </div>
        )}

        {/* Detailed Table View (Available via toggle) */}
        {viewMode === "table" && (
          <div className="rounded-3xl bg-charcoal-card border border-charcoal-border p-6 shadow-xl space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-alice">
                <thead className="bg-charcoal-elevated/70 text-xs uppercase tracking-wider text-alice-muted border-b border-charcoal-border">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Subject</th>
                    <th className="py-3 px-4 font-semibold text-center">Total Sessions</th>
                    <th className="py-3 px-4 font-semibold text-center">Attended</th>
                    <th className="py-3 px-4 font-semibold text-center">Missed</th>
                    <th className="py-3 px-4 font-semibold text-center">Percentage</th>
                    <th className="py-3 px-4 font-semibold text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-border/50 text-xs">
                  {filteredSubjects.length > 0 ? (
                    filteredSubjects.map((s, idx) => {
                      const total = s.total || 0;
                      const attended = s.attended || 0;
                      const pct = s.percentage || 0;
                      const isEligible = pct >= 75;
                      const missed = Math.max(0, total - attended);

                      return (
                        <tr
                          key={s.subjectId || idx}
                          className="hover:bg-charcoal-elevated/40 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-medium">
                            <div className="font-bold text-alice">{s.subjectName || "Subject"}</div>
                            <div className="text-[11px] text-alice-dim font-mono">
                              {s.subjectCode}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-center font-mono">{total}</td>
                          <td className="py-3.5 px-4 text-center font-mono text-downy font-semibold">
                            {attended}
                          </td>
                          <td className="py-3.5 px-4 text-center font-mono text-rose-400">
                            {missed}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`font-mono font-bold ${
                                isEligible ? "text-downy" : "text-jonquil"
                              }`}
                            >
                              {total === 0 ? "N/A" : `${pct}%`}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <Badge variant={isEligible ? "downy" : "warning"}>
                              {isEligible ? "ELIGIBLE" : "SHORTAGE"}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-alice-muted">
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
