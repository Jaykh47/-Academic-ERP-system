import React, { useState, useEffect, useMemo } from "react";
import { adminApi } from "../../api/adminApi";
import { academicApi } from "../../api/academicApi";
import { useToast } from "../../context/ToastContext";
import { formatApiError } from "../../utils/errorHelper";
import { LoadingSpinner } from "../../components/common/LoadingSpinner";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import {
  BookOpen,
  Calendar,
  Building2,
  Users,
  Plus,
  UserCheck,
  CheckCircle,
  Layers,
  ChevronRight,
  ArrowLeft,
  GraduationCap,
  FileSpreadsheet,
  Download,
  Upload,
  Search,
  AlertTriangle,
  XCircle,
  Trash2,
} from "lucide-react";

const INITIAL_STUDENT_FORM = (year) => ({
  name: "",
  email: "",
  password: "",
  rollNumber: "",
  enrollmentNumber: "",
  admissionYear: year || new Date().getFullYear(),
  phone: "",
  guardianName: "",
});

const INITIAL_SUBJECT_FORM = {
  code: "",
  name: "",
  credits: 4,
  subjectType: "theory",
  description: "",
};

export const AcademicSetupPage = () => {
  const { success, error, warning } = useToast();

  // Navigation hierarchy state
  const [selectedDept, setSelectedDept] = useState(null);
  const [selectedSession, setSelectedSession] = useState(null);

  // Core data states
  const [loading, setLoading] = useState(true);
  const [sessionWorkspaceLoading, setSessionWorkspaceLoading] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [sessionStudents, setSessionStudents] = useState([]);
  const [sessionBatches, setSessionBatches] = useState([]);
  const [facultyList, setFacultyList] = useState([]);
  const [studentSearch, setStudentSearch] = useState("");

  // Active modals: 'dept' | 'session' | 'manualStudent' | 'excelUpload' | 'batch' | 'assignFaculty' | null
  const [modalType, setModalType] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Level 1 & 2 Forms
  const [deptForm, setDeptForm] = useState({ name: "", code: "", description: "" });
  const [sessionForm, setSessionForm] = useState({
    label: "2026-2027",
    startDate: "2026-07-01",
    endDate: "2027-06-30",
    isCurrent: true,
  });

  // Level 3 Student Forms (Manual & Excel)
  const [studentForm, setStudentForm] = useState(() => INITIAL_STUDENT_FORM(2026));
  const [excelFile, setExcelFile] = useState(null);
  const [excelSummary, setExcelSummary] = useState(null);
  const [isDraggingExcel, setIsDraggingExcel] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

  // Level 3 Batch Setup Modal State
  const [batchSemester, setBatchSemester] = useState(1);
  const [activeBatch, setActiveBatch] = useState(null); // Created or selected Batch doc inside modal
  const [showAddSubjectBox, setShowAddSubjectBox] = useState(false);
  const [subjectForm, setSubjectForm] = useState(INITIAL_SUBJECT_FORM);
  const [createdBatchSubjects, setCreatedBatchSubjects] = useState([]);
  const [batchToDelete, setBatchToDelete] = useState(null);

  // Assign Faculty Modal State
  const [assignTargetSubject, setAssignTargetSubject] = useState(null);
  const [assignFacultyId, setAssignFacultyId] = useState("");

  // Load initial Departments + Faculty
  const loadDepartmentsAndFaculty = async () => {
    try {
      setLoading(true);
      const [deptRes, facRes] = await Promise.allSettled([
        adminApi.getDepartments(),
        adminApi.getFaculty({ limit: 200 }),
      ]);
      if (deptRes.status === "fulfilled") {
        setDepartments(deptRes.value?.data?.departments || []);
      }
      if (facRes.status === "fulfilled") {
        setFacultyList(facRes.value?.data?.faculty || []);
      }
    } catch {
      error("Failed to load academic setup data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDepartmentsAndFaculty();
  }, []);

  // Load Department-scoped Sessions
  const loadDepartmentSessions = async (deptId) => {
    try {
      setLoading(true);
      const res = await adminApi.getSessions({ departmentId: deptId });
      setSessions(res?.data?.sessions || []);
    } catch (err) {
      error(formatApiError(err, "Failed to load sessions for this department"));
    } finally {
      setLoading(false);
    }
  };

  // Load Selected Session Workspace (Students + Batches)
  const loadSessionWorkspace = async (deptId, sessionId) => {
    try {
      setSessionWorkspaceLoading(true);
      const [studRes, batchRes] = await Promise.all([
        adminApi.getStudents({ departmentId: deptId, academicSessionId: sessionId, limit: 500 }),
        academicApi.getBatches({ departmentId: deptId, academicSessionId: sessionId }),
      ]);
      setSessionStudents(studRes?.data?.students || []);
      setSessionBatches(batchRes?.data?.batches || []);
    } catch (err) {
      error(formatApiError(err, "Failed to load session workspace"));
    } finally {
      setSessionWorkspaceLoading(false);
    }
  };

  // Drill-down handlers
  const handleSelectDept = (dept) => {
    setSelectedDept(dept);
    setSelectedSession(null);
    setSessionStudents([]);
    setSessionBatches([]);
    loadDepartmentSessions(dept._id);
  };

  const handleSelectSession = (sess) => {
    setSelectedSession(sess);
    setStudentSearch("");
    loadSessionWorkspace(selectedDept._id, sess._id);
  };

  const handleBackToDepts = () => {
    setSelectedDept(null);
    setSelectedSession(null);
    setSessions([]);
    loadDepartmentsAndFaculty();
  };

  const handleBackToSessions = () => {
    setSelectedSession(null);
    setSessionStudents([]);
    setSessionBatches([]);
    if (selectedDept) loadDepartmentSessions(selectedDept._id);
  };

  // Create Department
  const handleCreateDept = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      await adminApi.createDepartment(deptForm);
      success("Department created successfully!");
      setModalType(null);
      setDeptForm({ name: "", code: "", description: "" });
      await loadDepartmentsAndFaculty();
    } catch (err) {
      error(formatApiError(err, "Failed to create department"));
    } finally {
      setSubmitting(false);
    }
  };

  // Create Session under Selected Department
  const handleCreateSession = async (e) => {
    e.preventDefault();
    if (!selectedDept) return;
    try {
      setSubmitting(true);
      const normalizedLabel = (sessionForm.label || "")
        .trim()
        .replace(/[\u2013\u2014\u2212]/g, "-");
      await adminApi.createSession({
        ...sessionForm,
        departmentId: selectedDept._id,
        label: normalizedLabel,
        name: normalizedLabel,
      });
      success(`Academic session ${normalizedLabel} created under ${selectedDept.code}!`);
      setModalType(null);
      await loadDepartmentSessions(selectedDept._id);
    } catch (err) {
      error(formatApiError(err, "Failed to create academic session"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleSessionActive = async (sessionId, e) => {
    e.stopPropagation();
    try {
      await adminApi.toggleSessionActive(sessionId);
      success("Session status updated!");
      if (selectedDept) await loadDepartmentSessions(selectedDept._id);
    } catch (err) {
      error(formatApiError(err, "Failed to update session status"));
    }
  };

  const handleSetCurrentSession = async (sessionId, e) => {
    e.stopPropagation();
    try {
      await adminApi.setSessionCurrent(sessionId);
      success("Current term updated for this department!");
      if (selectedDept) await loadDepartmentSessions(selectedDept._id);
    } catch (err) {
      error(formatApiError(err, "Failed to set current session"));
    }
  };

  // Open Manual Add Student Modal
  const handleOpenManualStudent = () => {
    const startYr = selectedSession?.startDate
      ? new Date(selectedSession.startDate).getFullYear()
      : new Date().getFullYear();
    setStudentForm(INITIAL_STUDENT_FORM(startYr));
    setModalType("manualStudent");
  };

  // Submit Manual Add Student
  const handleCreateStudent = async (e) => {
    e.preventDefault();
    if (!selectedDept || !selectedSession) return;
    try {
      setSubmitting(true);
      await adminApi.createStudent({
        ...studentForm,
        admissionYear: parseInt(studentForm.admissionYear, 10),
        departmentId: selectedDept._id,
        admissionSessionId: selectedSession._id,
        currentSemester: 1,
      });
      success(`Student ${studentForm.name} added to Semester 1!`);
      setModalType(null);
      await loadSessionWorkspace(selectedDept._id, selectedSession._id);
    } catch (err) {
      error(formatApiError(err, "Failed to add student"));
    } finally {
      setSubmitting(false);
    }
  };

  // Download Excel Template
  const handleDownloadTemplate = async () => {
    if (!selectedDept || !selectedSession) return;
    try {
      setDownloadingTemplate(true);
      const res = await adminApi.downloadStudentExcelTemplate({
        departmentId: selectedDept._id,
        academicSessionId: selectedSession._id,
      });
      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `Student_Import_Template_${selectedDept.code}_${selectedSession.label}.xlsx`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      success("Excel template downloaded!");
    } catch (err) {
      error(formatApiError(err, "Failed to download Excel template"));
    } finally {
      setDownloadingTemplate(false);
    }
  };

  // Open Excel Upload Modal
  const handleOpenExcelModal = () => {
    setExcelFile(null);
    setExcelSummary(null);
    setIsDraggingExcel(false);
    setModalType("excelUpload");
  };

  const handleSelectExcelFile = (file) => {
    if (!file) return;
    const lower = (file.name || "").toLowerCase();
    if (!lower.endsWith(".xlsx") && !lower.endsWith(".xls")) {
      error("Unsupported file format. Please select or drop an .xlsx or .xls Excel file.");
      return;
    }
    setExcelFile(file);
    setExcelSummary(null);
  };

  // Submit Excel Bulk Upload
  const handleBulkExcelUpload = async (e) => {
    e.preventDefault();
    if (!excelFile) {
      warning("Please select an .xlsx or .xls file to upload.");
      return;
    }
    try {
      setSubmitting(true);
      setExcelSummary(null);
      const res = await adminApi.bulkUploadStudentsExcel({
        file: excelFile,
        departmentId: selectedDept._id,
        academicSessionId: selectedSession._id,
      });
      setExcelSummary(res?.data || null);
      success(res?.message || "Students imported successfully!");
      await loadSessionWorkspace(selectedDept._id, selectedSession._id);
    } catch (err) {
      const serverData = err?.response?.data?.data;
      if (serverData && typeof serverData.totalRecords === "number") {
        setExcelSummary(serverData);
        error(err?.response?.data?.message || "Bulk import aborted due to errors.");
      } else {
        error(formatApiError(err, "Excel import failed"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Batch Modal Handlers
  const handleOpenBatchModal = (existingBatch = null) => {
    if (existingBatch) {
      setBatchSemester(existingBatch.semester);
      setActiveBatch(existingBatch);
      setCreatedBatchSubjects(existingBatch.subjects || []);
      setShowAddSubjectBox(true);
    } else {
      if (sessionBatches.length >= 1) {
        warning(
          `Only one batch is allowed at a time under ${selectedSession?.label}. Delete the existing Semester ${sessionBatches[0].semester} batch first.`
        );
        return;
      }
      setBatchSemester(1);
      setActiveBatch(null);
      setCreatedBatchSubjects([]);
      setShowAddSubjectBox(false);
    }
    setSubjectForm(INITIAL_SUBJECT_FORM);
    setModalType("batch");
  };

  const handleDeleteBatchConfirm = async () => {
    if (!batchToDelete || !selectedDept || !selectedSession) return;
    try {
      setSubmitting(true);
      const res = await academicApi.deleteBatch(batchToDelete._id);
      success(res?.message || `Semester ${batchToDelete.semester} batch deleted.`);
      setBatchToDelete(null);
      setModalType(null);
      await loadSessionWorkspace(selectedDept._id, selectedSession._id);
    } catch (err) {
      error(formatApiError(err, "Failed to delete batch"));
    } finally {
      setSubmitting(false);
    }
  };

  // Click "Add Subjects" inside Batch Modal: creates the Batch first if needed, then reveals Subject form
  const handleInitiateAddSubjects = async () => {
    if (!selectedDept || !selectedSession) return;
    if (activeBatch) {
      setShowAddSubjectBox(true);
      return;
    }

    // Check if batch for selected semester already exists in this session
    const existing = sessionBatches.find((b) => b.semester === Number(batchSemester));
    if (existing) {
      setActiveBatch(existing);
      setCreatedBatchSubjects(existing.subjects || []);
      setShowAddSubjectBox(true);
      return;
    }

    try {
      setSubmitting(true);
      const res = await academicApi.createBatch({
        departmentId: selectedDept._id,
        academicSessionId: selectedSession._id,
        semester: Number(batchSemester),
      });
      const created = res?.data?.batch;
      setActiveBatch(created);
      setCreatedBatchSubjects(created?.subjects || []);
      setShowAddSubjectBox(true);
      success(res?.message || `Semester ${batchSemester} batch initialized!`);
      await loadSessionWorkspace(selectedDept._id, selectedSession._id);
    } catch (err) {
      error(formatApiError(err, "Failed to create batch"));
    } finally {
      setSubmitting(false);
    }
  };

  // Confirm & Add Subject inside Batch Modal (keeps modal open for adding more subjects)
  const handleConfirmBatchSubject = async (e) => {
    e.preventDefault();
    if (!activeBatch || !selectedDept || !selectedSession) return;
    try {
      setSubmitting(true);
      const res = await academicApi.createSubject({
        ...subjectForm,
        credits: parseInt(subjectForm.credits, 10),
        departmentId: selectedDept._id,
        academicSessionId: selectedSession._id,
        batchId: activeBatch._id,
        semester: activeBatch.semester,
      });
      const newSub = res?.data?.subject;
      if (newSub) {
        setCreatedBatchSubjects((prev) => [...prev, newSub]);
      }
      setSubjectForm(INITIAL_SUBJECT_FORM);
      success(res?.message || "Subject added to batch!");
      await loadSessionWorkspace(selectedDept._id, selectedSession._id);
    } catch (err) {
      error(formatApiError(err, "Failed to add subject to batch"));
    } finally {
      setSubmitting(false);
    }
  };

  // Open Assign Faculty Modal for a Subject inside a Batch
  const handleOpenAssignFaculty = (subject) => {
    setAssignTargetSubject(subject);
    const deptFac = facultyList.filter(
      (f) => (f.departmentId?._id || f.departmentId) === selectedDept?._id
    );
    const defaultFac = subject.assignedFaculty?._id || deptFac[0]?._id || facultyList[0]?._id || "";
    setAssignFacultyId(defaultFac);
    setModalType("assignFaculty");
  };

  const handleAssignFacultySubmit = async (e) => {
    e.preventDefault();
    if (!assignTargetSubject || !assignFacultyId) return;
    try {
      setSubmitting(true);
      await academicApi.assignFaculty(assignTargetSubject._id, assignFacultyId);
      success(`Faculty assigned to ${assignTargetSubject.code}!`);
      setModalType(null);
      if (selectedDept && selectedSession) {
        await loadSessionWorkspace(selectedDept._id, selectedSession._id);
      }
    } catch (err) {
      error(formatApiError(err, "Failed to assign faculty"));
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered session students
  const filteredSessionStudents = useMemo(() => {
    if (!studentSearch.trim()) return sessionStudents;
    const q = studentSearch.trim().toLowerCase();
    return sessionStudents.filter((s) => {
      const name = (s.userId?.name || "").toLowerCase();
      const email = (s.userId?.email || "").toLowerCase();
      const roll = (s.rollNumber || "").toLowerCase();
      const enroll = (s.enrollmentNumber || "").toLowerCase();
      return name.includes(q) || email.includes(q) || roll.includes(q) || enroll.includes(q);
    });
  }, [sessionStudents, studentSearch]);

  // Faculty sorted with current department's faculty on top
  const sortedFacultyOptions = useMemo(() => {
    if (!selectedDept) return facultyList;
    return [...facultyList].sort((a, b) => {
      const aMatch = (a.departmentId?._id || a.departmentId) === selectedDept._id ? 0 : 1;
      const bMatch = (b.departmentId?._id || b.departmentId) === selectedDept._id ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [facultyList, selectedDept]);

  if (loading) {
    return <LoadingSpinner label="Loading academic setup..." />;
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-white/[0.06]">
        <div className="flex items-center flex-wrap gap-2 text-xs font-mono">
          <button
            type="button"
            onClick={handleBackToDepts}
            className={`cursor-pointer transition-colors ${
              !selectedDept ? "text-teal-700 dark:text-teal-400 font-bold" : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            Departments
          </button>

          {selectedDept && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600" />
              <button
                type="button"
                onClick={handleBackToSessions}
                className={`cursor-pointer transition-colors ${
                  !selectedSession ? "text-teal-700 dark:text-teal-400 font-bold" : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {selectedDept.name} ({selectedDept.code})
              </button>
            </>
          )}

          {selectedSession && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600" />
              <span className="text-teal-700 dark:text-teal-400 font-bold">Session {selectedSession.label}</span>
            </>
          )}
        </div>

        {(selectedDept || selectedSession) && (
          <button
            type="button"
            onClick={selectedSession ? handleBackToSessions : handleBackToDepts}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#DCE5F2] hover:bg-[#D0DBE9] dark:bg-[#111726] border border-slate-300/90 dark:border-white/[0.08] hover:border-slate-400 dark:hover:border-white/20 text-xs text-slate-800 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer transition-all"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{selectedSession ? "Back to Sessions" : "Back to Departments"}</span>
          </button>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* LEVEL 1: DEPARTMENTS GRID                                              */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {!selectedDept && (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-alice tracking-tight">
                Academic Setup — Departments
              </h1>
              <p className="text-xs text-alice-muted mt-1">
                Create a department or click an existing department to manage its academic sessions, students, and semester batches.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalType("dept")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-downy text-charcoal font-bold text-xs uppercase tracking-wider hover:bg-downy-hover shadow-md shadow-downy/20 cursor-pointer self-start"
            >
              <Plus className="w-4 h-4" /> Add Department
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {departments.map((dept) => (
              <div
                key={dept._id}
                onClick={() => handleSelectDept(dept)}
                className="group p-5 rounded-2xl bg-charcoal-card border border-charcoal-border hover:border-downy/50 transition-all space-y-3 shadow-lg cursor-pointer"
              >
                <div className="flex items-start justify-between">
                  <span className="font-mono text-xs px-2.5 py-0.5 rounded bg-charcoal text-downy font-bold border border-downy/20">
                    {dept.code}
                  </span>
                  <Badge variant={dept.isActive ? "success" : "neutral"}>
                    {dept.isActive ? "ACTIVE" : "INACTIVE"}
                  </Badge>
                </div>
                <div>
                  <h3 className="text-base font-bold text-alice group-hover:text-downy transition-colors">
                    {dept.name}
                  </h3>
                  <p className="text-xs text-alice-dim mt-1">
                    HOD: {dept.hod?.userId?.name || "Not Assigned"}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-white/[0.05] flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    Manage Sessions & Batches
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-teal-600 dark:group-hover:text-teal-400 group-hover:translate-x-0.5 transition-all" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* LEVEL 2: ACADEMIC SESSIONS FOR SELECTED DEPARTMENT                     */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {selectedDept && !selectedSession && (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30 font-bold">
                  {selectedDept.code}
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400">Department Sessions</span>
              </div>
              <h1 className="text-2xl font-extrabold text-alice tracking-tight">
                {selectedDept.name}
              </h1>
              <p className="text-xs text-alice-muted mt-1">
                Create academic sessions under {selectedDept.code}, or click a session to enroll students and configure semester batches.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalType("session")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-downy text-charcoal font-bold text-xs uppercase tracking-wider hover:bg-downy-hover shadow-md shadow-downy/20 cursor-pointer self-start"
            >
              <Plus className="w-4 h-4" /> Add Session
            </button>
          </div>

          {sessions.length === 0 ? (
            <div className="rounded-2xl bg-charcoal-card border border-charcoal-border p-12 text-center space-y-3">
              <Calendar className="w-10 h-10 text-slate-400 dark:text-slate-600 mx-auto" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">No Academic Sessions Yet</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Create the first academic session for {selectedDept.name} to start admitting Semester 1 students and setting up batches.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {sessions.map((sess) => (
                <div
                  key={sess._id}
                  onClick={() => handleSelectSession(sess)}
                  className="group p-5 rounded-2xl bg-charcoal-card border border-charcoal-border hover:border-downy/50 transition-all space-y-4 shadow-lg flex flex-col justify-between cursor-pointer"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-lg font-bold text-alice group-hover:text-downy transition-colors font-mono">
                          {sess.label}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          {sess.isCurrent && <Badge variant="downy">CURRENT TERM</Badge>}
                          <Badge variant={sess.isActive ? "success" : "neutral"}>
                            {sess.isActive ? "ACTIVE" : "ARCHIVED"}
                          </Badge>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-downy mt-1" />
                    </div>
                    <div className="text-xs text-alice-muted">
                      Academic Year: {new Date(sess.startDate).toLocaleDateString()} —{" "}
                      {new Date(sess.endDate).toLocaleDateString()}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-charcoal-border/50 grid grid-cols-2 gap-2">
                    {!sess.isCurrent ? (
                      <button
                        type="button"
                        onClick={(e) => handleSetCurrentSession(sess._id, e)}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-charcoal-elevated border border-charcoal-border hover:border-downy text-downy font-bold text-[11px] cursor-pointer transition-all"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> Set Current
                      </button>
                    ) : (
                      <div className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-downy/10 border border-downy/30 text-downy font-bold text-[11px]">
                        Ongoing Year
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={(e) => handleToggleSessionActive(sess._id, e)}
                      className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-charcoal-elevated border border-charcoal-border font-bold text-[11px] cursor-pointer transition-all ${
                        sess.isActive
                          ? "hover:border-warning/50 text-alice-muted hover:text-warning"
                          : "hover:border-success/50 text-success"
                      }`}
                    >
                      {sess.isActive ? "Archive" : "Activate"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* LEVEL 3: SELECTED SESSION WORKSPACE (STUDENTS + BATCHES)               */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {selectedDept && selectedSession && (
        <div className="space-y-6">
          {/* Session Overview Header */}
          <div className="rounded-2xl bg-gradient-to-r from-[#E2F1EF] via-[#EAEFFA] to-[#F6EFE0] dark:bg-none dark:bg-[#0D121D]/85 border border-indigo-500/25 dark:border-white/[0.08] p-5 shadow-sm dark:shadow-none flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-teal-500/15 text-teal-800 dark:text-teal-300 border border-teal-600/30 dark:border-teal-500/30 font-bold">
                  {selectedDept.code}
                </span>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 border border-indigo-600/30 dark:border-indigo-500/30 font-bold">
                  {selectedSession.label}
                </span>
                {selectedSession.isCurrent && <Badge variant="downy">CURRENT TERM</Badge>}
              </div>
              <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {selectedDept.name} — Session {selectedSession.label}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Admit Semester 1 students manually or via Excel, configure semester batches (1–8), add batch subjects, and assign faculty.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-mono shrink-0">
              <div className="px-3.5 py-2 rounded-xl bg-[#F7EEDB] dark:bg-[#080C14] border border-amber-500/25 dark:border-white/[0.06]">
                <div className="text-amber-800/80 dark:text-slate-500 text-[10px] uppercase">Session Students</div>
                <div className="text-lg font-bold text-amber-800 dark:text-amber-300">{sessionStudents.length}</div>
              </div>
              <div className="px-3.5 py-2 rounded-xl bg-[#E1F1EE] dark:bg-[#080C14] border border-teal-600/25 dark:border-white/[0.06]">
                <div className="text-teal-800/80 dark:text-slate-500 text-[10px] uppercase">Batches</div>
                <div className="text-lg font-bold text-teal-800 dark:text-teal-300">{sessionBatches.length}</div>
              </div>
            </div>
          </div>

          {sessionWorkspaceLoading ? (
            <LoadingSpinner label="Loading session students and batches..." />
          ) : (
            <>
              {/* ── SECTION A: STUDENTS INTAKE & ROSTER ── */}
              <div className="rounded-2xl bg-charcoal-card border border-charcoal-border p-5 space-y-4 shadow-sm dark:shadow-xl">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-slate-300/80 dark:border-white/[0.06]">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <GraduationCap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      Session Students ({sessionStudents.length})
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      New students added here are automatically linked to {selectedDept.code}, Session {selectedSession.label}, and Semester 1.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadTemplate}
                      disabled={downloadingTemplate}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DCE5F2] hover:bg-[#D0DBE9] dark:bg-[#080C14] border border-slate-300/90 dark:border-white/[0.1] hover:border-teal-600/40 dark:hover:border-teal-400/50 text-slate-800 hover:text-teal-800 dark:text-slate-200 dark:hover:text-teal-300 font-semibold text-xs cursor-pointer transition-all disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                      <span>{downloadingTemplate ? "Preparing..." : "Download Excel Template"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenExcelModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E7E9FA] dark:bg-indigo-500/15 border border-indigo-500/35 hover:bg-[#DBE0F8] dark:hover:bg-indigo-500/25 text-indigo-800 dark:text-indigo-200 font-bold text-xs cursor-pointer transition-all"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-300" />
                      <span>Bulk Upload Excel</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenManualStudent}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-downy hover:bg-downy-hover text-charcoal font-bold text-xs cursor-pointer shadow-md shadow-downy/20 transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Student</span>
                    </button>
                  </div>
                </div>

                {/* Search Box */}
                {sessionStudents.length > 0 && (
                  <div className="relative w-full sm:w-80">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Search by name, roll no, enrollment no..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
                    />
                  </div>
                )}

                {filteredSessionStudents.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-600 dark:text-slate-400">
                    No students found in {selectedDept.code} ({selectedSession.label}). Use{" "}
                    <span className="text-teal-700 dark:text-teal-300 font-semibold">Add Student</span> or{" "}
                    <span className="text-indigo-700 dark:text-indigo-300 font-semibold">Bulk Upload Excel</span> above.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-300/80 dark:border-white/[0.06]">
                    <table className="w-full text-left text-xs text-slate-700 dark:text-slate-200">
                      <thead className="bg-[#DCE5F2] dark:bg-[#080C14] text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400 border-b border-slate-300/80 dark:border-white/[0.06]">
                        <tr>
                          <th className="py-2.5 px-4">Student Name & Email</th>
                          <th className="py-2.5 px-4">Roll Number</th>
                          <th className="py-2.5 px-4">Enrollment No</th>
                          <th className="py-2.5 px-4 text-center">Semester</th>
                          <th className="py-2.5 px-4">Phone / Guardian</th>
                          <th className="py-2.5 px-4 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.04]">
                        {filteredSessionStudents.map((stu) => (
                          <tr key={stu._id} className="hover:bg-[#E4ECF7] dark:hover:bg-white/[0.02]">
                            <td className="py-2.5 px-4">
                              <div className="font-semibold text-slate-900 dark:text-white">{stu.userId?.name || "Student"}</div>
                              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{stu.userId?.email}</div>
                            </td>
                            <td className="py-2.5 px-4 font-mono font-bold text-teal-700 dark:text-teal-300">{stu.rollNumber}</td>
                            <td className="py-2.5 px-4 font-mono text-slate-700 dark:text-slate-300">{stu.enrollmentNumber}</td>
                            <td className="py-2.5 px-4 text-center font-mono font-semibold text-amber-700 dark:text-amber-300">
                              Sem {stu.currentSemester}
                            </td>
                            <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                              <div>{stu.phone || "—"}</div>
                              {stu.guardianName && (
                                <div className="text-[10px] text-slate-500">Guardian: {stu.guardianName}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-center">
                              <Badge variant={stu.status === "active" ? "success" : "neutral"}>
                                {(stu.status || "active").toUpperCase()}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* ── SECTION B: BATCH SETUP & SUBJECTS ── */}
              <div className="rounded-2xl bg-charcoal-card border border-charcoal-border p-5 space-y-5 shadow-sm dark:shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-white/[0.06]">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Layers className="w-4 h-4 text-jonquil" />
                      Batch Setup & Curriculum ({sessionBatches.length}/1)
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Only one active batch is allowed at a time in {selectedSession.label}. Delete the existing batch before creating a new semester batch.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={sessionBatches.length >= 1}
                    onClick={() => handleOpenBatchModal(null)}
                    title={
                      sessionBatches.length >= 1
                        ? "Delete the existing batch first to create a new one"
                        : "Create Semester Batch"
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-jonquil text-charcoal font-bold text-xs uppercase tracking-wider hover:bg-jonquil-light shadow-md shadow-jonquil/20 cursor-pointer self-start disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-4 h-4" /> Create Batch
                  </button>
                </div>

                {sessionBatches.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-600 dark:text-slate-400">
                    No batch created for Session {selectedSession.label} yet. Click{" "}
                    <span className="text-jonquil font-semibold">Create Batch</span> to configure Semester 1 subjects.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {sessionBatches.map((batch) => (
                      <div
                        key={batch._id}
                        className="rounded-xl bg-[#F5EFE2] dark:bg-[#080C14] border border-amber-600/25 dark:border-white/[0.07] p-4 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="px-2.5 py-1 rounded-lg bg-jonquil/15 border border-jonquil/30 text-jonquil font-mono font-bold text-xs">
                              SEMESTER {batch.semester} BATCH
                            </span>
                            <span className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                              {batch.subjects?.length || 0} Subject(s) • {batch.sessionStudentCount || sessionStudents.length} Session Student(s)
                            </span>
                          </div>
                          <div className="flex items-center gap-2 self-start">
                            <button
                              type="button"
                              onClick={() => handleOpenBatchModal(batch)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-downy/15 border border-downy/30 hover:bg-downy/25 text-downy text-xs font-bold cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add Subjects
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setBatchToDelete(batch);
                                setModalType("confirmDeleteBatch");
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete Batch
                            </button>
                          </div>
                        </div>

                        {(!batch.subjects || batch.subjects.length === 0) ? (
                          <div className="text-xs text-slate-500 py-3">
                            No subjects added to Semester {batch.semester} batch yet.
                          </div>
                        ) : (
                          <div className="overflow-x-auto rounded-lg border border-slate-300/80 dark:border-white/[0.05] bg-[#EEF3F8] dark:bg-transparent">
                            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-200">
                              <thead className="bg-[#DCE5F2] dark:bg-[#0D121D] text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400 border-b border-slate-300/80 dark:border-white/[0.05]">
                                <tr>
                                  <th className="py-2 px-3">Code</th>
                                  <th className="py-2 px-3">Subject Name</th>
                                  <th className="py-2 px-3 text-center">Type</th>
                                  <th className="py-2 px-3 text-center">Credits</th>
                                  <th className="py-2 px-3">Assigned Faculty</th>
                                  <th className="py-2 px-3 text-right">Faculty Assignment</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.04]">
                                {batch.subjects.map((sub) => (
                                  <tr key={sub._id} className="hover:bg-[#E4ECF7] dark:hover:bg-white/[0.02]">
                                    <td className="py-2.5 px-3 font-mono font-bold text-downy">{sub.code}</td>
                                    <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">{sub.name}</td>
                                    <td className="py-2.5 px-3 text-center capitalize text-slate-600 dark:text-slate-400">
                                      {sub.subjectType || "theory"}
                                    </td>
                                    <td className="py-2.5 px-3 text-center">
                                      <Badge variant="melrose">{sub.credits} Cr</Badge>
                                    </td>
                                    <td className="py-2.5 px-3">
                                      {sub.assignedFaculty?.userId?.name ? (
                                        <span className="text-slate-900 dark:text-white font-medium">
                                          {sub.assignedFaculty.userId.name}
                                        </span>
                                      ) : (
                                        <span className="text-slate-500 italic">Unassigned</span>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 text-right">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenAssignFaculty(sub)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-melrose/15 border border-melrose/30 hover:bg-melrose/25 text-melrose text-[11px] font-semibold cursor-pointer transition-all"
                                      >
                                        <UserCheck className="w-3 h-3" />
                                        {sub.assignedFaculty ? "Change Faculty" : "Assign Faculty"}
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 1: CREATE DEPARTMENT                                             */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <Modal
        isOpen={modalType === "dept"}
        onClose={() => setModalType(null)}
        title="Create Department"
        subtitle="Register a new academic department (e.g. BCA, BBA, B.Tech)"
      >
        <form onSubmit={handleCreateDept} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-alice-muted uppercase mb-1">
              Department Name
            </label>
            <input
              type="text"
              required
              value={deptForm.name}
              onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
              placeholder="e.g. Bachelor of Computer Applications"
              className="w-full px-3.5 py-2.5 rounded-xl bg-charcoal-elevated border border-charcoal-border text-alice text-sm outline-none focus:border-downy"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-alice-muted uppercase mb-1">
              Department Code
            </label>
            <input
              type="text"
              required
              value={deptForm.code}
              onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value.toUpperCase() })}
              placeholder="e.g. BCA"
              className="w-full px-3.5 py-2.5 rounded-xl bg-charcoal-elevated border border-charcoal-border text-alice text-sm outline-none focus:border-downy uppercase font-mono"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalType(null)}
              className="px-4 py-2 rounded-xl bg-charcoal-elevated text-alice-muted text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-downy text-charcoal font-bold text-xs uppercase hover:bg-downy-hover cursor-pointer"
            >
              {submitting ? "Saving..." : "Save Department"}
            </button>
          </div>
        </form>
      </Modal>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 2: CREATE ACADEMIC SESSION (UNDER SELECTED DEPT)                 */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <Modal
        isOpen={modalType === "session"}
        onClose={() => setModalType(null)}
        title="Add Academic Session"
        subtitle={selectedDept ? `Create session under ${selectedDept.name} (${selectedDept.code})` : ""}
      >
        <form onSubmit={handleCreateSession} className="space-y-4">
          <div className="px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.07] text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>
              Department: <strong className="text-slate-900 dark:text-white">{selectedDept?.name}</strong> ({selectedDept?.code})
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-alice-muted uppercase mb-1">
              Session Label (YYYY-YYYY, e.g. 2026-2027)
            </label>
            <input
              type="text"
              required
              value={sessionForm.label}
              onChange={(e) =>
                setSessionForm({
                  ...sessionForm,
                  label: e.target.value.replace(/[\u2013\u2014\u2212]/g, "-"),
                })
              }
              placeholder="e.g. 2026-2027"
              className="w-full px-3.5 py-2.5 rounded-xl bg-charcoal-elevated border border-charcoal-border text-alice text-sm outline-none focus:border-downy font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-alice-muted uppercase mb-1">Start Date</label>
              <input
                type="date"
                required
                value={sessionForm.startDate}
                onChange={(e) => setSessionForm({ ...sessionForm, startDate: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-charcoal-elevated border border-charcoal-border text-alice text-sm outline-none focus:border-downy"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-alice-muted uppercase mb-1">End Date</label>
              <input
                type="date"
                required
                value={sessionForm.endDate}
                onChange={(e) => setSessionForm({ ...sessionForm, endDate: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-charcoal-elevated border border-charcoal-border text-alice text-sm outline-none focus:border-downy"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="isCurrentSess"
              checked={sessionForm.isCurrent}
              onChange={(e) => setSessionForm({ ...sessionForm, isCurrent: e.target.checked })}
              className="w-4 h-4 rounded bg-charcoal accent-downy cursor-pointer"
            />
            <label htmlFor="isCurrentSess" className="text-xs text-alice font-medium cursor-pointer">
              Set as current active term for {selectedDept?.code}
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalType(null)}
              className="px-4 py-2 rounded-xl bg-charcoal-elevated text-alice-muted text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-downy text-charcoal font-bold text-xs uppercase hover:bg-downy-hover cursor-pointer"
            >
              {submitting ? "Saving..." : "Save Session"}
            </button>
          </div>
        </form>
      </Modal>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 3: OPTION A — ADD STUDENT MANUALLY                               */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <Modal
        isOpen={modalType === "manualStudent"}
        onClose={() => setModalType(null)}
        title="Add Student (Semester 1 Intake)"
        subtitle="Uses identical validation & columns as the Bulk Excel Template"
      >
        <form onSubmit={handleCreateStudent} className="space-y-3.5">
          <div className="px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.07] text-[11px] font-mono text-slate-700 dark:text-slate-300 flex flex-wrap items-center gap-2">
            <span className="text-teal-700 dark:text-teal-300 font-bold">{selectedDept?.code}</span>
            <span>•</span>
            <span className="text-indigo-700 dark:text-indigo-300 font-bold">{selectedSession?.label}</span>
            <span>•</span>
            <span className="text-amber-700 dark:text-amber-300 font-bold">1st Semester</span>
          </div>

          <div>
            <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={studentForm.name}
              onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })}
              placeholder="e.g. Aarav Sharma"
              className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                Email *
              </label>
              <input
                type="email"
                required
                value={studentForm.email}
                onChange={(e) => setStudentForm({ ...studentForm, email: e.target.value })}
                placeholder="aarav@student.college.com"
                className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                Password *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={studentForm.password}
                onChange={(e) => setStudentForm({ ...studentForm, password: e.target.value })}
                placeholder="Min 8 characters"
                className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                Roll Number *
              </label>
              <input
                type="text"
                required
                value={studentForm.rollNumber}
                onChange={(e) => setStudentForm({ ...studentForm, rollNumber: e.target.value })}
                placeholder="e.g. BCA-2026-001"
                className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                Enrollment Number *
              </label>
              <input
                type="text"
                required
                value={studentForm.enrollmentNumber}
                onChange={(e) => setStudentForm({ ...studentForm, enrollmentNumber: e.target.value })}
                placeholder="e.g. EN20260001"
                className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                Admission Year *
              </label>
              <input
                type="number"
                min={2000}
                max={new Date().getFullYear() + 1}
                required
                value={studentForm.admissionYear}
                onChange={(e) => setStudentForm({ ...studentForm, admissionYear: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={studentForm.phone}
                onChange={(e) => setStudentForm({ ...studentForm, phone: e.target.value })}
                placeholder="10-digit phone"
                className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                Guardian Name
              </label>
              <input
                type="text"
                value={studentForm.guardianName}
                onChange={(e) => setStudentForm({ ...studentForm, guardianName: e.target.value })}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={() => setModalType(null)}
              className="px-3.5 py-1.5 rounded-lg bg-[#DCE4F0] hover:bg-[#D0DAE8] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-slate-700 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-[#080B11] font-semibold text-xs cursor-pointer"
            >
              {submitting ? "Saving..." : "Add Student"}
            </button>
          </div>
        </form>
      </Modal>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 4: OPTION B — BULK EXCEL UPLOAD (ALL-OR-NOTHING)                 */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <Modal
        isOpen={modalType === "excelUpload"}
        onClose={() => setModalType(null)}
        title="Bulk Upload Students via Excel"
        subtitle="Strict All-or-Nothing import into Semester 1"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
              <div>
                Target: <strong className="text-teal-700 dark:text-teal-300">{selectedDept?.code}</strong> •{" "}
                <strong className="text-indigo-700 dark:text-indigo-300">{selectedSession?.label}</strong> •{" "}
                <strong className="text-amber-700 dark:text-amber-300">Semester 1</strong>
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">
                If any row fails validation or contains duplicates, zero records are imported.
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              disabled={downloadingTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-500/15 border border-teal-500/30 hover:bg-teal-500/25 text-teal-700 dark:text-teal-300 font-semibold text-xs cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Template</span>
            </button>
          </div>

          <form onSubmit={handleBulkExcelUpload} className="space-y-4">
            <div
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingExcel(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
                if (!isDraggingExcel) setIsDraggingExcel(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!e.currentTarget.contains(e.relatedTarget)) {
                  setIsDraggingExcel(false);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingExcel(false);
                const droppedFile = e.dataTransfer?.files?.[0];
                if (droppedFile) {
                  handleSelectExcelFile(droppedFile);
                }
              }}
              className={`border-2 border-dashed rounded-xl p-6 text-center transition-all ${
                isDraggingExcel
                  ? "border-indigo-500 dark:border-indigo-400 bg-indigo-500/15 shadow-[0_0_20px_rgba(99,102,241,0.2)]"
                  : "border-slate-300 dark:border-white/[0.12] hover:border-indigo-500 dark:hover:border-indigo-400/60 bg-slate-50/80 dark:bg-[#080C14]/60"
              }`}
            >
              <label className="block cursor-pointer">
                <Upload className={`w-7 h-7 mx-auto mb-2 ${isDraggingExcel ? "text-indigo-700 dark:text-indigo-300 scale-110" : "text-indigo-600 dark:text-indigo-400"} transition-transform`} />
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {excelFile ? (
                    <span className="text-teal-700 dark:text-teal-300">
                      {excelFile.name} ({Math.max(1, Math.round(excelFile.size / 1024))} KB)
                    </span>
                  ) : isDraggingExcel ? (
                    <span className="text-indigo-700 dark:text-indigo-300">Drop your Excel file here...</span>
                  ) : (
                    "Drag & drop Excel file here, or click to browse (.xlsx or .xls)"
                  )}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Required columns: Full Name, Email, Password, Roll Number, Enrollment Number, Admission Year (+ optional Phone Number, Guardian Name)
                </div>
                <input
                  type="file"
                  accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    if (picked) handleSelectExcelFile(picked);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
              </label>

              {excelFile && (
                <button
                  type="button"
                  onClick={() => {
                    setExcelFile(null);
                    setExcelSummary(null);
                  }}
                  className="mt-2.5 text-[11px] font-mono text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 underline cursor-pointer"
                >
                  Clear selected file
                </button>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="px-4 py-2 rounded-xl bg-charcoal-elevated text-alice-muted text-xs font-bold cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting || !excelFile}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white font-bold text-xs uppercase cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Validating & Importing..." : "Validate & Import Excel"}
              </button>
            </div>
          </form>

          {/* Import Summary Report */}
          {excelSummary && (
            <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                {excelSummary.imported ? (
                  <>
                    <CheckCircle className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <span className="text-teal-700 dark:text-teal-300">Import Summary — Completed</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    <span className="text-rose-700 dark:text-rose-300">Import Aborted — Fix Errors & Re-Upload</span>
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="p-2.5 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.06]">
                  <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 uppercase">Total Found</div>
                  <div className="text-base font-bold text-slate-900 dark:text-white">{excelSummary.totalRecords}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#080C14] border border-teal-500/25 dark:border-teal-500/20">
                  <div className="text-[10px] font-mono text-teal-700 dark:text-teal-400 uppercase">Imported</div>
                  <div className="text-base font-bold text-teal-700 dark:text-teal-300">{excelSummary.importedCount}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#080C14] border border-rose-500/25 dark:border-rose-500/20">
                  <div className="text-[10px] font-mono text-rose-700 dark:text-rose-400 uppercase">Failed</div>
                  <div className="text-base font-bold text-rose-700 dark:text-rose-300">{excelSummary.failedCount}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#080C14] border border-amber-500/25 dark:border-amber-500/20">
                  <div className="text-[10px] font-mono text-amber-700 dark:text-amber-400 uppercase">Duplicates</div>
                  <div className="text-base font-bold text-amber-700 dark:text-amber-300">{excelSummary.duplicateCount}</div>
                </div>
              </div>

              {excelSummary.errors?.length > 0 && (
                <div className="max-h-56 overflow-y-auto rounded-lg border border-rose-500/25 bg-slate-50 dark:bg-[#080C14]">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-rose-500/10 text-rose-700 dark:text-rose-300 font-mono uppercase border-b border-rose-500/20 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Row</th>
                        <th className="py-2 px-3">Student / ID</th>
                        <th className="py-2 px-3">Errors</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-white/[0.05]">
                      {excelSummary.errors.map((errItem, idx) => (
                        <tr key={idx}>
                          <td className="py-2 px-3 font-mono font-bold text-rose-700 dark:text-rose-300 align-top">
                            #{errItem.row}
                          </td>
                          <td className="py-2 px-3 text-slate-700 dark:text-slate-300 align-top">
                            <div className="font-semibold text-slate-900 dark:text-white">{errItem.name}</div>
                            <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {errItem.rollNumber} • {errItem.email}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-rose-700 dark:text-rose-200 align-top">
                            <ul className="list-disc list-inside space-y-0.5">
                              {errItem.reasons.map((r, i) => (
                                <li key={i}>{r}</li>
                              ))}
                            </ul>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 5: BATCH SETUP (4 PARTS + INLINE ADD SUBJECTS + CREATED LIST)    */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <Modal
        isOpen={modalType === "batch"}
        onClose={() => setModalType(null)}
        title={activeBatch ? `Batch Setup — Semester ${activeBatch.semester}` : "Create Batch & Add Subjects"}
        subtitle="Includes all students under the selected academic session"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          {/* Fields 1, 2, 3 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                1. Department
              </label>
              <div className="px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-xs font-semibold text-teal-700 dark:text-teal-300 truncate">
                {selectedDept?.name} ({selectedDept?.code})
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                2. Academic Year
              </label>
              <div className="px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-xs font-mono font-bold text-indigo-700 dark:text-indigo-300">
                {selectedSession?.label}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                3. Semester (1–8)
              </label>
              <select
                value={batchSemester}
                disabled={Boolean(activeBatch)}
                onChange={(e) => setBatchSemester(parseInt(e.target.value, 10))}
                className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-jonquil disabled:opacity-60"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                  <option key={sem} value={sem}>
                    Semester {sem}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              All {sessionStudents.length} active student(s) in {selectedSession?.label} will be set to Semester {activeBatch?.semester || batchSemester} and automatically enrolled in every subject added below.
            </span>
          </div>

          {/* Field 4: Add Subjects Button / Inline Add Subject Box */}
          {!showAddSubjectBox ? (
            <div className="pt-1">
              <button
                type="button"
                onClick={handleInitiateAddSubjects}
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-downy text-charcoal font-bold text-xs uppercase hover:bg-downy-hover cursor-pointer shadow-md shadow-downy/20"
              >
                <Plus className="w-4 h-4" />
                <span>{submitting ? "Creating Batch..." : "4. Add Subjects"}</span>
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleConfirmBatchSubject}
              className="p-4 rounded-xl bg-slate-50 dark:bg-[#080C14] border border-downy/30 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-downy uppercase tracking-wider flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  Add Subject to Semester {activeBatch?.semester} Batch
                </h4>
                <span className="text-[10px] font-mono text-slate-600 dark:text-slate-400">
                  {selectedDept?.code} • Sem {activeBatch?.semester}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-600 dark:text-slate-400 mb-1">
                    Subject Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={subjectForm.code}
                    onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value.toUpperCase() })}
                    placeholder="e.g. BCA-101"
                    className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#0D121D] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs font-mono uppercase outline-none focus:border-downy"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-600 dark:text-slate-400 mb-1">
                    Credits *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    required
                    value={subjectForm.credits}
                    onChange={(e) => setSubjectForm({ ...subjectForm, credits: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#0D121D] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-downy"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-600 dark:text-slate-400 mb-1">
                    Subject Type *
                  </label>
                  <select
                    value={subjectForm.subjectType}
                    onChange={(e) => setSubjectForm({ ...subjectForm, subjectType: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#0D121D] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-downy"
                  >
                    <option value="theory">Theory</option>
                    <option value="practical">Practical</option>
                    <option value="project">Project</option>
                    <option value="seminar">Seminar</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-slate-600 dark:text-slate-400 mb-1">
                  Course Title *
                </label>
                <input
                  type="text"
                  required
                  value={subjectForm.name}
                  onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                  placeholder="e.g. Database Management Systems"
                  className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#0D121D] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-downy"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-downy text-charcoal font-bold text-xs uppercase hover:bg-downy-hover cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{submitting ? "Adding..." : "Confirm & Add Subject"}</span>
                </button>
              </div>
            </form>
          )}

          {/* Created Subject List Shown Live Below */}
          {createdBatchSubjects.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Created Subjects in Semester {activeBatch?.semester} Batch ({createdBatchSubjects.length})
              </div>
              <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 dark:border-white/[0.06] divide-y divide-slate-200/80 dark:divide-white/[0.05] bg-slate-50 dark:bg-[#080C14]">
                {createdBatchSubjects.map((sub) => (
                  <div key={sub._id} className="px-3 py-2 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-bold text-downy">{sub.code}</span>
                      <span className="font-semibold text-slate-900 dark:text-white">{sub.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] capitalize text-slate-500 dark:text-slate-400">{sub.subjectType}</span>
                      <Badge variant="melrose">{sub.credits} Cr</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={() => setModalType(null)}
              className="px-4 py-2 rounded-xl bg-charcoal-elevated text-alice text-xs font-bold cursor-pointer hover:bg-slate-200 dark:hover:bg-white/[0.1]"
            >
              Done
            </button>
          </div>
        </div>
      </Modal>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 6: ASSIGN FACULTY TO BATCH SUBJECT                               */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <Modal
        isOpen={modalType === "assignFaculty"}
        onClose={() => setModalType(null)}
        title="Assign Faculty to Subject"
        subtitle={
          assignTargetSubject
            ? `${assignTargetSubject.code} — ${assignTargetSubject.name} (Sem ${assignTargetSubject.semester})`
            : ""
        }
      >
        <form onSubmit={handleAssignFacultySubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-alice-muted uppercase mb-1">
              Select Faculty Instructor
            </label>
            <select
              value={assignFacultyId}
              onChange={(e) => setAssignFacultyId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-charcoal-elevated border border-charcoal-border text-alice text-sm outline-none focus:border-melrose"
            >
              {sortedFacultyOptions.map((f) => (
                <option key={f._id} value={f._id}>
                  {f.userId?.name || f.name} ({f.departmentId?.code || "DEPT"} • {f.designation})
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalType(null)}
              className="px-4 py-2 rounded-xl bg-charcoal-elevated text-alice-muted text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-melrose text-charcoal font-bold text-xs uppercase hover:bg-melrose-light cursor-pointer"
            >
              {submitting ? "Assigning..." : "Confirm Faculty Assignment"}
            </button>
          </div>
        </form>
      </Modal>
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 7: CONFIRM DELETE BATCH                                          */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <Modal
        isOpen={modalType === "confirmDeleteBatch" && Boolean(batchToDelete)}
        onClose={() => {
          setModalType(null);
          setBatchToDelete(null);
        }}
        title="Delete Existing Batch"
        subtitle={
          batchToDelete
            ? `${selectedDept?.code} • ${selectedSession?.label} • Semester ${batchToDelete.semester}`
            : ""
        }
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-800 dark:text-rose-200 space-y-1.5">
            <div className="font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              Confirm Batch Deletion
            </div>
            <p className="leading-relaxed">
              Deleting <strong>Semester {batchToDelete?.semester} Batch</strong> will remove the batch, its{" "}
              <strong>{batchToDelete?.subjects?.length || 0} subject(s)</strong>, and their course enrollments/records so you can create a new batch under{" "}
              <strong>{selectedSession?.label}</strong>.
            </p>
            <p className="text-teal-700 dark:text-teal-300 font-medium">
              All {sessionStudents.length} student account(s) under {selectedSession?.label} will remain safe in the session.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setModalType(null);
                setBatchToDelete(null);
              }}
              className="px-4 py-2 rounded-xl bg-charcoal-elevated text-alice-muted text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleDeleteBatchConfirm}
              className="px-5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs uppercase cursor-pointer disabled:opacity-50"
            >
              {submitting ? "Deleting..." : "Delete Batch"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
