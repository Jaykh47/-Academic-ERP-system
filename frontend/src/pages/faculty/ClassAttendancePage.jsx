import React, { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { academicApi } from "../../api/academicApi";
import { attendanceApi } from "../../api/attendanceApi";
import { useToast } from "../../context/ToastContext";
import { formatApiError } from "../../utils/errorHelper";
import { LoadingSpinner } from "../../components/common/LoadingSpinner";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import {
  Calendar,
  Lock,
  Unlock,
  Plus,
  Save,
  Clock,
  Pencil,
  X,
  CalendarPlus,
} from "lucide-react";

const PERIOD_TIMES = {
  "1": { start: "09:00", end: "10:00", label: "Period 1 (09:00 - 10:00)" },
  "2": { start: "10:00", end: "11:00", label: "Period 2 (10:00 - 11:00)" },
  "3": { start: "11:15", end: "12:15", label: "Period 3 (11:15 - 12:15)" },
  "4": { start: "12:15", end: "13:15", label: "Period 4 (12:15 - 13:15)" },
  "5": { start: "14:00", end: "15:00", label: "Period 5 (14:00 - 15:00)" },
};

const EDIT_WINDOW_MS = 48 * 60 * 60 * 1000;

const getRemainingEditTime = (session, nowMs) => {
  if (!session?.isAttendanceSubmitted) return { canEdit: false, remainingText: "" };
  const submittedAt = session.attendanceSubmittedAt || session.updatedAt;
  if (!submittedAt) return { canEdit: false, remainingText: "" };
  const expiresAt = new Date(submittedAt).getTime() + EDIT_WINDOW_MS;
  const remaining = expiresAt - nowMs;
  if (remaining <= 0) return { canEdit: false, remainingText: "Expired" };

  const hours = Math.floor(remaining / (1000 * 60 * 60));
  const mins = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
  return { canEdit: true, remainingText: `${hours}h ${mins}m left` };
};

export const ClassAttendancePage = () => {
  const [searchParams] = useSearchParams();
  const initialSubjectId = searchParams.get("subjectId");
  const { success, error, warning } = useToast();

  const [loading, setLoading] = useState(true);
  const [subjects, setSubjects] = useState([]);
  const [academicSessions, setAcademicSessions] = useState([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState(initialSubjectId || "");
  const [sessions, setSessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState(null);
  const [students, setStudents] = useState([]);
  const [attendanceMap, setAttendanceMap] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // 48h Edit mode for closed sessions
  const [isEditingAttendance, setIsEditingAttendance] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // New session modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTopic, setNewTopic] = useState("");
  const [newDate, setNewDate] = useState(new Date().toISOString().split("T")[0]);
  const [newPeriod, setNewPeriod] = useState("1");
  const [newRoom, setNewRoom] = useState("LH-101");

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  // Load subjects & academic sessions
  useEffect(() => {
    const fetchInit = async () => {
      try {
        setLoading(true);
        const [subsRes, sessRes] = await Promise.allSettled([
          academicApi.getMyAssignedSubjects(),
          academicApi.getSessions(),
        ]);

        if (subsRes.status === "fulfilled") {
          const subs = subsRes.value?.data?.subjects || [];
          setSubjects(subs);
          if (!selectedSubjectId && subs.length > 0) {
            setSelectedSubjectId(subs[0]._id);
          }
        }

        if (sessRes.status === "fulfilled") {
          setAcademicSessions(sessRes.value?.data?.sessions || []);
        }
      } catch (err) {
        error(formatApiError(err, "Failed to load subjects"));
      } finally {
        setLoading(false);
      }
    };
    fetchInit();
  }, []);

  const resetDefaultAttendanceMap = useCallback((enrolledList) => {
    const initialMap = {};
    enrolledList.forEach((item) => {
      const sId =
        (item.studentId && typeof item.studentId === "object" ? item.studentId._id : item.studentId) ||
        item.student?._id ||
        item.student?.id ||
        item._id;
      if (sId) {
        initialMap[sId] = "present";
      }
    });
    return initialMap;
  }, []);

  // When subject changes, fetch schedules & enrolled students
  useEffect(() => {
    if (!selectedSubjectId) {
      setSessions([]);
      setSelectedSession(null);
      setStudents([]);
      setAttendanceMap({});
      setIsEditingAttendance(false);
      return;
    }

    const fetchSubjectData = async () => {
      try {
        setIsEditingAttendance(false);
        const [sessRes, enrollRes] = await Promise.all([
          attendanceApi.getClassSessions({ subjectId: selectedSubjectId }),
          academicApi.getEnrolledStudents(selectedSubjectId),
        ]);

        const sessionList = sessRes?.data?.sessions || [];
        setSessions(sessionList);

        // Prefer an open (unsubmitted) class schedule if one exists, else latest
        const openSession = sessionList.find((s) => !s.isAttendanceSubmitted);
        setSelectedSession(openSession || sessionList[0] || null);

        const enrolled = enrollRes?.data?.enrollments || [];
        setStudents(enrolled);
        setAttendanceMap(resetDefaultAttendanceMap(enrolled));
      } catch {
        // Tolerant
      }
    };

    fetchSubjectData();
  }, [selectedSubjectId, resetDefaultAttendanceMap]);

  // Load existing attendance records when a closed/submitted session is selected
  const loadSubmittedSessionRecords = useCallback(async (sessionId, enrolledList) => {
    try {
      const res = await attendanceApi.getClassSessionById(sessionId);
      const records = res?.data?.attendanceRecords || [];
      const base = resetDefaultAttendanceMap(enrolledList);
      records.forEach((r) => {
        const sid =
          r.studentId?._id ||
          (typeof r.studentId === "string" ? r.studentId : null) ||
          r.student?._id;
        if (sid) {
          base[sid] = r.status;
        }
      });
      setAttendanceMap(base);
    } catch {
      // Tolerant
    }
  }, [resetDefaultAttendanceMap]);

  useEffect(() => {
    setIsEditingAttendance(false);
    if (!selectedSession?._id) return;
    if (selectedSession.isAttendanceSubmitted) {
      loadSubmittedSessionRecords(selectedSession._id, students);
    } else {
      setAttendanceMap(resetDefaultAttendanceMap(students));
    }
  }, [selectedSession?._id, selectedSession?.isAttendanceSubmitted, students, loadSubmittedSessionRecords, resetDefaultAttendanceMap]);

  const handleCreateSession = async (e) => {
    e.preventDefault();
    if (!selectedSubjectId) {
      warning("Please select a course first.");
      return;
    }
    if (!newTopic.trim()) {
      warning("Please enter a lecture topic.");
      return;
    }

    const selectedSub = subjects.find((s) => s._id === selectedSubjectId);
    const subjectSessId =
      selectedSub?.academicSessionId?._id || selectedSub?.academicSessionId;
    const deptSess =
      academicSessions.find(
        (s) =>
          (s.departmentId?._id || s.departmentId) ===
            (selectedSub?.departmentId?._id || selectedSub?.departmentId) &&
          s.isCurrent
      ) ||
      academicSessions.find((s) => s.isCurrent) ||
      academicSessions[0];
    const resolvedSessionId = subjectSessId || deptSess?._id;
    if (!resolvedSessionId) {
      warning("No academic session available. Please configure an academic session first.");
      return;
    }

    const times = PERIOD_TIMES[newPeriod] || PERIOD_TIMES["1"];

    try {
      setSubmitting(true);
      const res = await attendanceApi.createClassSession({
        subjectId: selectedSubjectId,
        academicSessionId: resolvedSessionId,
        date: newDate,
        startTime: times.start,
        endTime: times.end,
        sessionType: "lecture",
        topic: newTopic.trim(),
        room: newRoom || "LH-101",
      });

      success("Class schedule created! You can now mark attendance.");
      setIsModalOpen(false);
      setNewTopic("");

      const created = res?.data?.session;
      if (created) {
        setSessions((prev) => [created, ...prev]);
        setSelectedSession(created);
        setIsEditingAttendance(false);
      }
    } catch (err) {
      error(formatApiError(err, "Failed to schedule class session"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkAll = (status) => {
    const updated = {};
    students.forEach((item) => {
      const sId =
        (item.studentId && typeof item.studentId === "object" ? item.studentId._id : item.studentId) ||
        item.student?._id ||
        item.student?.id ||
        item._id;
      if (sId) {
        updated[sId] = status;
      }
    });
    setAttendanceMap(updated);
  };

  const handleToggleStatus = (studentId, status) => {
    setAttendanceMap((prev) => ({
      ...prev,
      [studentId]: status,
    }));
  };

  const buildRecordsPayload = () =>
    Object.entries(attendanceMap).map(([studentId, status]) => ({
      studentId,
      status: status === "excused" ? "absent" : status,
    }));

  const handleSubmitAttendance = async () => {
    if (!selectedSession) {
      warning("Please schedule a class session first.");
      return;
    }

    try {
      setSubmitting(true);
      const res = await attendanceApi.submitAttendance(selectedSession._id, buildRecordsPayload());
      const updatedSess = res?.data?.session || {
        ...selectedSession,
        isAttendanceSubmitted: true,
        status: "completed",
        attendanceSubmittedAt: new Date().toISOString(),
      };
      setSelectedSession(updatedSess);
      setSessions((prev) => prev.map((s) => (s._id === updatedSess._id ? { ...s, ...updatedSess } : s)));
      setIsEditingAttendance(false);
      success("Attendance submitted & class schedule closed (editable for 48 hours).");
    } catch (err) {
      error(formatApiError(err, "Failed to submit attendance"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEditedAttendance = async () => {
    if (!selectedSession) return;
    try {
      setSubmitting(true);
      const res = await attendanceApi.updateSessionAttendance(selectedSession._id, buildRecordsPayload());
      const updatedSess = res?.data?.session || {
        ...selectedSession,
        lastAttendanceEditedAt: new Date().toISOString(),
      };
      setSelectedSession(updatedSess);
      setSessions((prev) => prev.map((s) => (s._id === updatedSess._id ? { ...s, ...updatedSess } : s)));
      setIsEditingAttendance(false);
      success("Attendance changes saved!");
    } catch (err) {
      error(formatApiError(err, "Failed to update attendance"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelEdit = () => {
    setIsEditingAttendance(false);
    if (selectedSession?._id) {
      loadSubmittedSessionRecords(selectedSession._id, students);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading attendance management system..." />;
  }

  // Tally calculations
  const totalEnrolled = students.length;
  const presentCount = Object.values(attendanceMap).filter((s) => s === "present").length;
  const absentCount = Object.values(attendanceMap).filter((s) => s === "absent").length;
  const attendanceRate = totalEnrolled > 0 ? Math.round((presentCount / totalEnrolled) * 100) : 0;

  const isClosed = Boolean(selectedSession?.isAttendanceSubmitted);
  const editWindow = getRemainingEditTime(selectedSession, nowTick);
  const canToggleControls = Boolean(selectedSession) && (!isClosed || isEditingAttendance);

  return (
    <div className="space-y-6">
      {/* Top Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-alice tracking-tight">
            Class Session Attendance Roster
          </h1>
          <p className="text-xs text-alice-muted mt-1">
            Schedule a class session first, submit roll call to close it, and edit within 48 hours if needed.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          disabled={!selectedSubjectId}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-downy text-charcoal font-bold text-xs uppercase tracking-wider hover:bg-downy-hover shadow-lg shadow-downy/20 transition-all cursor-pointer self-start md:self-auto disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule New Class</span>
        </button>
      </div>

      {/* Selectors Bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-charcoal-card border border-charcoal-border space-y-1.5">
          <label className="text-xs font-semibold text-alice-muted uppercase tracking-wider">
            Select Course / Module
          </label>
          <select
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-charcoal-elevated border border-charcoal-border text-alice text-sm font-medium outline-none focus:border-downy"
          >
            {subjects.length === 0 ? (
              <option value="">No assigned courses found</option>
            ) : (
              subjects.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.code} — {s.name} (Sem {s.semester})
                </option>
              ))
            )}
          </select>
        </div>

        <div className="p-4 rounded-2xl bg-charcoal-card border border-charcoal-border space-y-1.5">
          <label className="text-xs font-semibold text-alice-muted uppercase tracking-wider">
            Select Scheduled Class
          </label>
          <select
            value={selectedSession?._id || ""}
            onChange={(e) => {
              const sess = sessions.find((s) => s._id === e.target.value);
              setSelectedSession(sess || null);
            }}
            className="w-full px-3.5 py-2.5 rounded-xl bg-charcoal-elevated border border-charcoal-border text-alice text-sm font-medium outline-none focus:border-downy"
          >
            {sessions.length > 0 ? (
              sessions.map((sess) => (
                <option key={sess._id} value={sess._id}>
                  {new Date(sess.date).toLocaleDateString()} — {sess.topic || "Class Lecture"} ({sess.startTime} - {sess.endTime}){" "}
                  {sess.isAttendanceSubmitted ? "[CLOSED]" : "[OPEN]"}
                </option>
              ))
            ) : (
              <option value="">No class schedules created yet</option>
            )}
          </select>
        </div>
      </div>

      {/* Strictly Gate Attendance Taking Behind an Existing Class Schedule */}
      {!selectedSession ? (
        <div className="rounded-3xl bg-charcoal-card border border-dashed border-charcoal-border p-12 text-center space-y-4">
          <CalendarPlus className="w-10 h-10 text-teal-600 dark:text-teal-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {selectedSubjectId ? "No Class Schedule Created Yet" : "No Courses Assigned"}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              {selectedSubjectId
                ? "Attendance cannot be taken until a class schedule is created for this course. Schedule a class session first to mark student attendance."
                : "You do not have any assigned subjects yet."}
            </p>
          </div>
          {selectedSubjectId && (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-downy text-charcoal font-bold text-xs uppercase tracking-wider hover:bg-downy-hover shadow-lg shadow-downy/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Schedule Class Session</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Session Details, Closed State & 48h Edit Controls */}
          <div className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-alice">
                  {selectedSession.topic || "Lecture Session"}
                </span>
                <Badge variant={isClosed ? "neutral" : "warning"}>
                  {isClosed ? (
                    <span className="flex items-center gap-1 text-teal-700 dark:text-teal-300">
                      <Lock className="w-3 h-3" /> SCHEDULE CLOSED • SUBMITTED
                    </span>
                  ) : (
                    <span className="flex items-center gap-1">
                      <Unlock className="w-3 h-3" /> OPEN FOR ATTENDANCE
                    </span>
                  )}
                </Badge>

                {isClosed && (
                  <Badge variant={editWindow.canEdit ? "melrose" : "danger"}>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {editWindow.canEdit
                        ? `Edit Window: ${editWindow.remainingText}`
                        : "48h Edit Window Expired (Locked)"}
                    </span>
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-alice-dim">
                <span>Date: {new Date(selectedSession.date).toLocaleDateString()}</span>
                <span>•</span>
                <span>Time: {selectedSession.startTime} - {selectedSession.endTime}</span>
                <span>•</span>
                <span>Room: {selectedSession.room || "LH-101"}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canToggleControls && (
                <>
                  <span className="text-xs text-alice-muted font-medium">Quick Mark:</span>
                  <button
                    onClick={() => handleMarkAll("present")}
                    className="px-3 py-1.5 rounded-lg bg-downy/15 text-downy border border-downy/30 hover:bg-downy/25 text-xs font-bold transition-all cursor-pointer"
                  >
                    All Present
                  </button>
                  <button
                    onClick={() => handleMarkAll("absent")}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 hover:bg-rose-500/25 text-xs font-bold transition-all cursor-pointer"
                  >
                    All Absent
                  </button>
                </>
              )}

              {isClosed && !isEditingAttendance && editWindow.canEdit && (
                <button
                  type="button"
                  onClick={() => setIsEditingAttendance(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-melrose text-charcoal font-bold text-xs uppercase tracking-wider hover:bg-melrose-light shadow-md shadow-melrose/20 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Attendance (48h)</span>
                </button>
              )}
            </div>
          </div>

          {/* Real-time Tally Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-charcoal-card border border-charcoal-border text-center">
              <div className="text-[11px] text-alice-muted uppercase font-semibold">Total Students</div>
              <div className="text-xl font-bold text-alice mt-0.5">{totalEnrolled}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-charcoal-card border border-downy/30 text-center">
              <div className="text-[11px] text-downy uppercase font-semibold">Present</div>
              <div className="text-xl font-bold text-downy mt-0.5">{presentCount}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-charcoal-card border border-rose-500/30 text-center">
              <div className="text-[11px] text-rose-700 dark:text-rose-400 uppercase font-semibold">Absent</div>
              <div className="text-xl font-bold text-rose-700 dark:text-rose-400 mt-0.5">{absentCount}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-charcoal-card border border-jonquil/30 text-center">
              <div className="text-[11px] text-jonquil uppercase font-semibold">Session Rate</div>
              <div className="text-xl font-bold text-jonquil mt-0.5">{attendanceRate}%</div>
            </div>
          </div>

          {/* Student Roster Table */}
          <div className="rounded-3xl bg-charcoal-card border border-charcoal-border p-6 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-alice">Enrolled Students Attendance Roster</h3>

              {!isClosed && (
                <button
                  onClick={handleSubmitAttendance}
                  disabled={submitting || totalEnrolled === 0}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-downy text-charcoal font-bold text-xs uppercase tracking-wider hover:bg-downy-hover shadow-lg shadow-downy/20 transition-all cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{submitting ? "Submitting..." : "Submit & Close Schedule"}</span>
                </button>
              )}

              {isClosed && isEditingAttendance && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-charcoal-elevated text-alice-muted hover:text-alice text-xs font-bold cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEditedAttendance}
                    disabled={submitting || totalEnrolled === 0}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-melrose text-charcoal font-bold text-xs uppercase tracking-wider hover:bg-melrose-light shadow-lg shadow-melrose/20 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{submitting ? "Saving..." : "Save Edited Attendance"}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-alice">
                <thead className="bg-charcoal-elevated/70 text-xs uppercase tracking-wider text-alice-muted border-b border-charcoal-border">
                  <tr>
                    <th className="py-3 px-4 font-semibold">#</th>
                    <th className="py-3 px-4 font-semibold">Roll Number</th>
                    <th className="py-3 px-4 font-semibold">Student Name</th>
                    <th className="py-3 px-4 font-semibold text-center">Attendance Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-border/50 text-xs">
                  {students.length > 0 ? (
                    students.map((item, idx) => {
                      const sId =
                        (item.studentId && typeof item.studentId === "object" ? item.studentId._id : item.studentId) ||
                        item.student?._id ||
                        item.student?.id ||
                        item._id;
                      const studentObj =
                        (item.student && typeof item.student === "object" ? item.student : null) ||
                        (item.studentId && typeof item.studentId === "object" ? item.studentId : null) ||
                        item;
                      const currentStatus = attendanceMap[sId] || "present";
                      const studentName =
                        item.studentName ||
                        studentObj?.name ||
                        studentObj?.userId?.name ||
                        studentObj?.user?.name ||
                        item.name ||
                        "Student";
                      const rollNumber =
                        item.rollNumber ||
                        studentObj?.rollNumber ||
                        item.student?.rollNumber ||
                        "—";

                      return (
                        <tr key={sId || idx} className="hover:bg-charcoal-elevated/40 transition-colors">
                          <td className="py-3.5 px-4 font-mono text-alice-dim">{idx + 1}</td>
                          <td className="py-3.5 px-4 font-mono text-downy font-semibold">
                            {rollNumber}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-alice">{studentName}</td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-center gap-2">
                              {["present", "absent", "late"].map((st) => {
                                const isSelected = currentStatus === st;
                                let style = "bg-charcoal text-alice-dim hover:text-alice";
                                if (isSelected) {
                                  if (st === "present") style = "bg-downy text-charcoal font-bold shadow-sm shadow-downy/30";
                                  else if (st === "absent") style = "bg-rose-500 text-white font-bold shadow-sm shadow-rose-500/30";
                                  else if (st === "late") style = "bg-jonquil text-charcoal font-bold shadow-sm shadow-jonquil/30";
                                }

                                return (
                                  <button
                                    key={st}
                                    disabled={!canToggleControls}
                                    onClick={() => handleToggleStatus(sId, st)}
                                    className={`px-3 py-1 rounded-lg text-xs uppercase tracking-wider transition-all disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer ${style}`}
                                  >
                                    {st}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-alice-muted">
                        No enrolled students found for this subject.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Schedule Class Session Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Schedule New Class Session"
        subtitle="Create a class schedule before taking attendance"
      >
        <form onSubmit={handleCreateSession} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-alice-muted uppercase mb-1">
              Lecture Topic
            </label>
            <input
              type="text"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="e.g. Relational Normalization & 3NF"
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-charcoal-elevated border border-charcoal-border text-alice text-sm outline-none focus:border-downy"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-alice-muted uppercase mb-1">
                Session Date
              </label>
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-charcoal-elevated border border-charcoal-border text-alice text-sm outline-none focus:border-downy"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-alice-muted uppercase mb-1">
                Period Slot
              </label>
              <select
                value={newPeriod}
                onChange={(e) => setNewPeriod(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-charcoal-elevated border border-charcoal-border text-alice text-sm outline-none focus:border-downy"
              >
                {Object.entries(PERIOD_TIMES).map(([num, val]) => (
                  <option key={num} value={num}>
                    {val.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-alice-muted uppercase mb-1">
              Lecture Hall / Lab
            </label>
            <input
              type="text"
              value={newRoom}
              onChange={(e) => setNewRoom(e.target.value)}
              placeholder="LH-101 or Computer Lab 2"
              className="w-full px-3.5 py-2.5 rounded-xl bg-charcoal-elevated border border-charcoal-border text-alice text-sm outline-none focus:border-downy"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-charcoal-elevated text-alice-muted hover:text-alice text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-downy text-charcoal font-bold text-xs uppercase hover:bg-downy-hover shadow-md shadow-downy/20 cursor-pointer"
            >
              {submitting ? "Creating..." : "Create Session"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
