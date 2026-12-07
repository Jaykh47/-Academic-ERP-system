import React, { useState, useEffect, useMemo } from "react";
import { adminApi } from "../../api/adminApi";
import { useToast } from "../../context/ToastContext";
import { formatApiError } from "../../utils/errorHelper";
import { LoadingSpinner } from "../../components/common/LoadingSpinner";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import {
  Users,
  Search,
  Filter,
  Shield,
  GraduationCap,
  Briefcase,
  Building2,
  Eye,
  Pencil,
  Trash2,
  UserCheck,
  UserX,
  AlertTriangle,
} from "lucide-react";

export const UserManagementPage = () => {
  const { success, error } = useToast();

  const [loading, setLoading] = useState(true);
  const [departments, setDepartments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [students, setStudents] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [admins, setAdmins] = useState([]);

  // Department & Section selection
  const [selectedDeptId, setSelectedDeptId] = useState("all");
  const [activeSection, setActiveSection] = useState("staff"); // 'staff' | 'student' | 'admin'

  // Search & Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [semesterFilter, setSemesterFilter] = useState("");

  // Modals
  const [isFacultyModalOpen, setIsFacultyModalOpen] = useState(false);
  const [selectedUserDetail, setSelectedUserDetail] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // New Faculty Form State
  const [facultyForm, setFacultyForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "faculty",
    employeeId: "",
    designation: "Assistant Professor",
    departmentId: "",
  });

  // Fetch all core user and organizational data
  const fetchData = async () => {
    try {
      setLoading(true);
      const [deptRes, sessRes, studRes, facRes, adminRes] = await Promise.allSettled([
        adminApi.getDepartments(),
        adminApi.getSessions(),
        adminApi.getStudents({ limit: 1000 }),
        adminApi.getFaculty({ limit: 200 }),
        adminApi.getUsers({ role: "admin", limit: 50 }),
      ]);

      if (deptRes.status === "fulfilled") {
        setDepartments(deptRes.value?.data?.departments || []);
      }
      if (sessRes.status === "fulfilled") {
        setSessions(sessRes.value?.data?.sessions || []);
      }
      if (studRes.status === "fulfilled") {
        setStudents(studRes.value?.data?.students || []);
      }
      if (facRes.status === "fulfilled") {
        setFaculty(facRes.value?.data?.faculty || []);
      }
      if (adminRes.status === "fulfilled") {
        setAdmins(adminRes.value?.data?.users || []);
      }
    } catch (err) {
      error(formatApiError(err, "Failed to load user directory data"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Compute departmental staff/student count badges
  const currentStats = useMemo(() => {
    if (selectedDeptId === "all") {
      return {
        staff: faculty.length,
        students: students.length,
        admins: admins.length,
      };
    }
    const staffCount = faculty.filter(
      (f) => (f.departmentId?._id || f.departmentId) === selectedDeptId
    ).length;
    const studentCount = students.filter(
      (s) => (s.departmentId?._id || s.departmentId) === selectedDeptId
    ).length;
    return {
      staff: staffCount,
      students: studentCount,
      admins: admins.length,
    };
  }, [selectedDeptId, faculty, students, admins]);

  // Active department label for panel header
  const activeDepartment = useMemo(() => {
    if (activeSection === "admin") return { name: "System Administrators", code: "ADMIN" };
    if (selectedDeptId === "all") return { name: "All Academic Departments", code: "ALL" };
    return departments.find((d) => d._id === selectedDeptId) || { name: "Department", code: "DEPT" };
  }, [selectedDeptId, activeSection, departments]);

  // Filtered records
  const filteredRecords = useMemo(() => {
    let list = [];

    if (activeSection === "staff") {
      list = faculty.map((f) => ({
        ...f,
        _itemType: "faculty",
      }));
      if (selectedDeptId !== "all") {
        list = list.filter(
          (f) => (f.departmentId?._id || f.departmentId) === selectedDeptId
        );
      }
    } else if (activeSection === "student") {
      list = students.map((s) => ({
        ...s,
        _itemType: "student",
      }));
      if (selectedDeptId !== "all") {
        list = list.filter(
          (s) => (s.departmentId?._id || s.departmentId) === selectedDeptId
        );
      }
      if (semesterFilter) {
        list = list.filter((s) => Number(s.currentSemester) === Number(semesterFilter));
      }
    } else if (activeSection === "admin") {
      list = admins.map((a) => ({
        ...a,
        _itemType: "admin",
        userId: a,
      }));
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((item) => {
        const u = item.userId || item;
        const name = (u.name || "").toLowerCase();
        const email = (u.email || "").toLowerCase();
        const roll = (item.rollNumber || "").toLowerCase();
        const enroll = (item.enrollmentNumber || "").toLowerCase();
        const emp = (item.employeeId || "").toLowerCase();
        return (
          name.includes(q) ||
          email.includes(q) ||
          roll.includes(q) ||
          enroll.includes(q) ||
          emp.includes(q)
        );
      });
    }

    if (statusFilter !== "all") {
      const isAct = statusFilter === "active";
      list = list.filter((item) => {
        const u = item.userId || item;
        return u.isActive === isAct;
      });
    }

    return list;
  }, [faculty, students, admins, activeSection, selectedDeptId, search, statusFilter, semesterFilter]);

  // Toggle user active/inactive status
  const handleToggleStatus = async (targetUserId, e) => {
    if (e) e.stopPropagation();
    try {
      const res = await adminApi.toggleUserStatus(targetUserId);
      const updatedUser = res.data?.user;
      success(
        `User ${updatedUser?.name || "account"} is now ${
          updatedUser?.isActive ? "ACTIVE" : "INACTIVE"
        }`
      );

      const updateList = (list) =>
        list.map((item) => {
          if (item.userId && (item.userId._id === targetUserId || item.userId === targetUserId)) {
            return {
              ...item,
              userId: {
                ...(typeof item.userId === "object" ? item.userId : {}),
                isActive: updatedUser.isActive,
              },
            };
          }
          if (item._id === targetUserId) {
            return { ...item, isActive: updatedUser.isActive };
          }
          return item;
        });

      setStudents((prev) => updateList(prev));
      setFaculty((prev) => updateList(prev));
      setAdmins((prev) => updateList(prev));

      if (selectedUserDetail) {
        const curUserObj = selectedUserDetail.userId || selectedUserDetail;
        if (curUserObj._id === targetUserId) {
          setSelectedUserDetail((prev) => ({
            ...prev,
            userId: {
              ...(typeof prev.userId === "object" ? prev.userId : {}),
              isActive: updatedUser.isActive,
            },
            isActive: updatedUser.isActive,
          }));
        }
      }
    } catch (err) {
      error(formatApiError(err, "Failed to update account status"));
    }
  };

  // Open Add Faculty Modal
  const handleOpenFacultyModal = () => {
    const curDept = departments.find((d) => d._id === selectedDeptId) || departments[0];
    setFacultyForm({
      name: "",
      email: "",
      password: "",
      role: "faculty",
      employeeId: "",
      designation: "Assistant Professor",
      departmentId: curDept?._id || "",
    });
    setIsFacultyModalOpen(true);
  };

  // Submit Add Faculty
  const handleCreateFaculty = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      await adminApi.createFaculty(facultyForm);
      success(`Faculty member ${facultyForm.name} added successfully!`);
      setIsFacultyModalOpen(false);
      fetchData();
    } catch (err) {
      error(formatApiError(err, "Failed to add faculty account"));
    } finally {
      setSubmitting(false);
    }
  };

  // Open Edit Modal for any Student or Faculty
  const handleOpenEditModal = (item, e) => {
    if (e) e.stopPropagation();
    const userObj = item.userId || item;
    const role = userObj.role || (item.rollNumber ? "student" : "faculty");
    if (role === "admin") return;

    const isStudent = role === "student" || Boolean(item.rollNumber);
    setEditTarget({ ...item, _resolvedRole: role, _isStudent: isStudent, _userId: userObj._id });

    if (isStudent) {
      setEditForm({
        name: userObj.name || "",
        email: userObj.email || "",
        password: "",
        rollNumber: item.rollNumber || "",
        enrollmentNumber: item.enrollmentNumber || "",
        departmentId: item.departmentId?._id || item.departmentId || "",
        admissionSessionId: item.admissionSessionId?._id || item.admissionSessionId || "",
        currentSemester: item.currentSemester || 1,
        admissionYear: item.admissionYear || new Date().getFullYear(),
        phone: item.phone || "",
        guardianName: item.guardianName || "",
        status: item.status || "active",
      });
    } else {
      setEditForm({
        name: userObj.name || "",
        email: userObj.email || "",
        password: "",
        employeeId: item.employeeId || "",
        role: role,
        designation: item.designation || "Assistant Professor",
        departmentId: item.departmentId?._id || item.departmentId || "",
        phone: item.phone || "",
        qualification: item.qualification || "",
      });
    }
    setSelectedUserDetail(null);
  };

  const handleEditDepartmentChange = (newDeptId) => {
    if (!editTarget?._isStudent) {
      setEditForm((prev) => ({ ...prev, departmentId: newDeptId }));
      return;
    }
    const matchingSess = sessions.find(
      (s) => (s.departmentId?._id || s.departmentId) === newDeptId
    );
    setEditForm((prev) => ({
      ...prev,
      departmentId: newDeptId,
      admissionSessionId: matchingSess?._id || "",
    }));
  };

  const handleSaveEditUser = async (e) => {
    e.preventDefault();
    if (!editTarget || !editForm) return;
    try {
      setSubmitting(true);
      const payload = { ...editForm };
      if (!payload.password) delete payload.password;
      if (editTarget._isStudent) {
        payload.currentSemester = parseInt(payload.currentSemester, 10);
        payload.admissionYear = parseInt(payload.admissionYear, 10);
        if (!payload.admissionSessionId) delete payload.admissionSessionId;
      }

      await adminApi.updateUser(editTarget._userId, payload);
      success(`Updated ${payload.name} successfully!`);
      setEditTarget(null);
      setEditForm(null);
      fetchData();
    } catch (err) {
      error(formatApiError(err, "Failed to update user details"));
    } finally {
      setSubmitting(false);
    }
  };

  // Open Delete Confirmation Modal
  const handleOpenDeleteModal = (item, e) => {
    if (e) e.stopPropagation();
    const userObj = item.userId || item;
    const role = userObj.role || (item.rollNumber ? "student" : "faculty");
    if (role === "admin") return;

    setDeleteTarget({
      userId: userObj._id,
      name: userObj.name,
      email: userObj.email,
      role,
      identifier: item.rollNumber || item.employeeId || "",
    });
    setSelectedUserDetail(null);
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteTarget) return;
    try {
      setSubmitting(true);
      await adminApi.deleteUser(deleteTarget.userId);
      success(`User '${deleteTarget.name}' deleted permanently.`);
      setDeleteTarget(null);
      fetchData();
    } catch (err) {
      error(formatApiError(err, "Failed to delete user"));
    } finally {
      setSubmitting(false);
    }
  };

  // Sessions filtered by edit student's selected department
  const editStudentDeptSessions = useMemo(() => {
    if (!editForm?.departmentId) return sessions;
    return sessions.filter(
      (s) => (s.departmentId?._id || s.departmentId) === editForm.departmentId
    );
  }, [sessions, editForm?.departmentId]);

  return (
    <div className="space-y-6">
      {/* ── Top Header & Action Buttons ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-1 border-b border-slate-200 dark:border-white/[0.06]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-teal-600 dark:bg-teal-400" />
            <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500 dark:text-slate-400 font-semibold">
              ACADEMIC DIRECTORY
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            User Directory & Access Control
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Filter students and faculty by department, edit profiles, manage login access, or remove users.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start md:self-auto shrink-0">
          <button
            onClick={handleOpenFacultyModal}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-[#080B11] font-semibold text-xs transition-all shadow-sm dark:shadow-[0_1px_3px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.3)] hover:shadow-[0_0_16px_rgba(13,148,136,0.25)] dark:hover:shadow-[0_0_16px_rgba(45,212,191,0.35)] cursor-pointer active:scale-[0.98]"
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Add Faculty</span>
          </button>
        </div>
      </div>

      {/* ── DIRECTORY CONTAINER: SECTION SWITCHER, DEPARTMENT FILTER & ROSTER TABLE ── */}
      <div className="rounded-xl bg-[#EEF3F8] dark:bg-[#0D121D]/80 backdrop-blur-xl border border-slate-300/80 dark:border-white/[0.07] p-5 shadow-sm dark:shadow-[0_4px_24px_-2px_rgba(0,0,0,0.5)] space-y-5">
        {/* Section Header & Segmented Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-300/80 dark:border-white/[0.06] gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-teal-500/15 text-teal-800 dark:text-teal-300 border border-teal-600/25 dark:border-teal-500/20 font-bold">
                {activeDepartment?.code || "ALL"}
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                {activeDepartment?.name || "All Academic Departments"}
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Select a role category and filter members by department, semester, or status.
            </p>
          </div>

          {/* Segmented Switcher */}
          <div className="inline-flex flex-wrap items-center p-1 rounded-lg bg-[#DCE4F0] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setActiveSection("staff")}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer ${
                activeSection === "staff"
                  ? "bg-[#F4F7FB] dark:bg-[#151D2E] text-slate-900 dark:text-white shadow-sm border border-slate-300 dark:border-white/10 font-semibold"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <Briefcase className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Faculty & Staff</span>
              <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-[#E7E9FA] dark:bg-[#0A0E17] text-indigo-800 dark:text-indigo-300 border border-indigo-300/70 dark:border-white/[0.06]">
                {currentStats.staff}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("student")}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer ${
                activeSection === "student"
                  ? "bg-[#F4F7FB] dark:bg-[#151D2E] text-slate-900 dark:text-white shadow-sm border border-slate-300 dark:border-white/10 font-semibold"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Students</span>
              <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-[#F7EEDB] dark:bg-[#0A0E17] text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-white/[0.06]">
                {currentStats.students}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("admin")}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer ${
                activeSection === "admin"
                  ? "bg-[#F4F7FB] dark:bg-[#151D2E] text-slate-900 dark:text-white shadow-sm border border-slate-300 dark:border-white/10 font-semibold"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <Shield className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Administrators</span>
              <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-[#E1F1EE] dark:bg-[#0A0E17] text-teal-800 dark:text-teal-300 border border-teal-300/70 dark:border-white/[0.06]">
                {currentStats.admins}
              </span>
            </button>
          </div>
        </div>

        {/* Search & Department / Semester / Status Filters */}
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="relative w-full lg:w-80">
            <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                activeSection === "staff"
                  ? "Search faculty by name, email, employee ID..."
                  : activeSection === "student"
                  ? "Search students by name, roll no, enrollment..."
                  : "Search admins by name or email..."
              }
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50 transition-all placeholder:text-slate-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Department Filter */}
            {activeSection !== "admin" && (
              <div className="flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                <select
                  value={selectedDeptId}
                  onChange={(e) => setSelectedDeptId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-800 dark:text-slate-200 text-xs font-mono outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
                >
                  <option value="all">All Departments</option>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Semester Filter (Only for Students) */}
            {activeSection === "student" && (
              <select
                value={semesterFilter}
                onChange={(e) => setSemesterFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-800 dark:text-slate-200 text-xs font-mono outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
              >
                <option value="">All Semesters</option>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                  <option key={sem} value={sem}>
                    Semester {sem}
                  </option>
                ))}
              </select>
            )}

            {/* Status Filter */}
            <div className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-800 dark:text-slate-200 text-xs font-mono outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
              >
                <option value="all">All Status</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Only</option>
              </select>
            </div>

            <span className="text-[11px] text-slate-600 dark:text-slate-500 font-mono">
              {filteredRecords.length} record{filteredRecords.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        {/* ── Table Roster ── */}
        <div className="overflow-x-auto rounded-lg border border-slate-300/80 dark:border-white/[0.06]">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-200">
            <thead className="bg-[#DCE5F2] dark:bg-[#080C14] text-[10px] font-mono tracking-widest text-slate-600 dark:text-slate-400 uppercase border-b border-slate-300/80 dark:border-white/[0.06]">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Name & Email</th>
                {activeSection === "staff" && (
                  <>
                    <th className="py-2.5 px-4 font-semibold">Employee ID</th>
                    <th className="py-2.5 px-4 font-semibold">Designation</th>
                    <th className="py-2.5 px-4 font-semibold text-center">Department</th>
                  </>
                )}
                {activeSection === "student" && (
                  <>
                    <th className="py-2.5 px-4 font-semibold">Roll Number</th>
                    <th className="py-2.5 px-4 font-semibold text-center">Semester</th>
                    <th className="py-2.5 px-4 font-semibold text-center">Department</th>
                  </>
                )}
                {activeSection === "admin" && (
                  <>
                    <th className="py-2.5 px-4 font-semibold text-center">Role</th>
                    <th className="py-2.5 px-4 font-semibold text-center">Permissions</th>
                  </>
                )}
                <th className="py-2.5 px-4 font-semibold text-center">Status</th>
                <th className="py-2.5 px-4 font-semibold text-center">Login Access</th>
                <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.04]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    <LoadingSpinner label="Loading directory records..." />
                  </td>
                </tr>
              ) : filteredRecords.length > 0 ? (
                filteredRecords.map((item) => {
                  const userObj = item.userId || item;
                  const isActive = userObj.isActive;
                  const userId = userObj._id;
                  const role = userObj.role || (activeSection === "student" ? "student" : "faculty");

                  return (
                    <tr
                      key={item._id || userId}
                      onClick={() => setSelectedUserDetail(item)}
                      className="hover:bg-[#E4ECF7] dark:hover:bg-white/[0.02] transition-colors cursor-pointer group"
                    >
                      {/* Name & Email */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#D5DFEE] to-[#C4D1E4] dark:from-slate-800 dark:to-slate-900 border border-slate-300 dark:border-white/10 flex items-center justify-center font-mono font-bold text-xs text-slate-800 dark:text-slate-300 shrink-0">
                            {userObj.avatar ? (
                              <img
                                src={userObj.avatar}
                                alt={userObj.name}
                                className="w-full h-full object-cover rounded-lg"
                              />
                            ) : (
                              userObj.name?.charAt(0)?.toUpperCase() || "U"
                            )}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors flex items-center gap-1.5">
                              <span>{userObj.name}</span>
                              {role === "hod" && (
                                <span className="text-[9px] px-1 py-0.2 rounded bg-indigo-500/15 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-mono font-bold">
                                  HOD
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                              {userObj.email}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Staff Specific Columns */}
                      {activeSection === "staff" && (
                        <>
                          <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                            {item.employeeId || "FAC-N/A"}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300 font-medium">
                            {item.designation || "Faculty Member"}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#E1F1EE] dark:bg-[#080C14] text-teal-800 dark:text-teal-300 border border-teal-600/20 dark:border-white/[0.08]">
                              {item.departmentId?.code || "N/A"}
                            </span>
                          </td>
                        </>
                      )}

                      {/* Student Specific Columns */}
                      {activeSection === "student" && (
                        <>
                          <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                            {item.rollNumber}
                          </td>
                          <td className="py-3 px-4 text-center font-mono font-semibold text-amber-700 dark:text-amber-300">
                            Sem {item.currentSemester}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#E1F1EE] dark:bg-[#080C14] text-teal-800 dark:text-teal-300 border border-teal-600/20 dark:border-white/[0.08]">
                              {item.departmentId?.code || "N/A"}
                            </span>
                          </td>
                        </>
                      )}

                      {/* Admin Specific Columns */}
                      {activeSection === "admin" && (
                        <>
                          <td className="py-3 px-4 text-center">
                            <Badge variant="downy">ADMIN</Badge>
                          </td>
                          <td className="py-3 px-4 text-center text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                            Full Access
                          </td>
                        </>
                      )}

                      {/* Account Status Badge */}
                      <td className="py-3 px-4 text-center">
                        <Badge variant={isActive ? "success" : "danger"}>
                          {isActive ? "ACTIVE" : "INACTIVE"}
                        </Badge>
                      </td>

                      {/* Access Switch */}
                      <td className="py-3 px-4 text-center">
                        {role !== "admin" ? (
                          <button
                            type="button"
                            onClick={(e) => handleToggleStatus(userId, e)}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              isActive ? "bg-teal-600 dark:bg-teal-500" : "bg-slate-300 dark:bg-slate-700"
                            }`}
                            title={isActive ? "Disable Login Access" : "Enable Login Access"}
                          >
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out mt-0.5 ${
                                isActive ? "translate-x-4" : "translate-x-0.5"
                              }`}
                            />
                          </button>
                        ) : (
                          <span className="text-slate-500 text-[10px] font-mono">Protected</span>
                        )}
                      </td>

                      {/* Actions: View / Edit / Delete */}
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedUserDetail(item);
                            }}
                            title="View Profile"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#E1E9F4] hover:bg-[#D4DFEE] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-300/80 dark:border-white/10 text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white text-[11px] font-mono transition-all cursor-pointer"
                          >
                            <Eye className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                            <span>View</span>
                          </button>

                          {role !== "admin" && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => handleOpenEditModal(item, e)}
                                title="Edit User Details"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300 text-[11px] font-mono transition-all cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Edit</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => handleOpenDeleteModal(item, e)}
                                title="Delete User"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[11px] font-mono transition-all cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <Users className="w-7 h-7 text-slate-400 dark:text-slate-600" />
                      <p className="font-semibold text-slate-900 dark:text-white">No matching records found</p>
                      <p className="text-xs text-slate-500 max-w-sm">
                        No {activeSection === "staff" ? "faculty members" : activeSection === "student" ? "students" : "administrators"} matched the active filters.
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── USER PROFILE MODAL ── */}
      {selectedUserDetail && (
        <Modal
          isOpen={!!selectedUserDetail}
          onClose={() => setSelectedUserDetail(null)}
          title="User Profile"
          subtitle="Account and academic details"
          maxWidth="max-w-lg"
        >
          {(() => {
            const userObj = selectedUserDetail.userId || selectedUserDetail;
            const isStudent = !!selectedUserDetail.rollNumber;
            const isFaculty = !!selectedUserDetail.employeeId;
            const isActive = userObj.isActive;
            const role = userObj.role || (isStudent ? "student" : "faculty");

            return (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] flex items-center justify-between">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 border border-slate-300/70 dark:border-white/10 flex items-center justify-center font-mono font-bold text-lg text-teal-700 dark:text-teal-300 shrink-0">
                      {userObj.avatar ? (
                        <img
                          src={userObj.avatar}
                          alt={userObj.name}
                          className="w-full h-full object-cover rounded-xl"
                        />
                      ) : (
                        userObj.name?.charAt(0)?.toUpperCase() || "U"
                      )}
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">{userObj.name}</h3>
                      <p className="text-xs font-mono text-slate-600 dark:text-slate-400">{userObj.email}</p>
                      <div className="flex items-center gap-2 mt-1.5">
                        <Badge variant={role === "admin" ? "downy" : role === "faculty" || role === "hod" ? "melrose" : "jonquil"}>
                          {role.toUpperCase()}
                        </Badge>
                        <Badge variant={isActive ? "success" : "danger"}>
                          {isActive ? "ACTIVE" : "INACTIVE"}
                        </Badge>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.06]">
                    <span className="text-[10px] uppercase font-mono font-bold text-slate-500">Department</span>
                    <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {selectedUserDetail.departmentId?.name || "College Administration"}
                    </p>
                    {selectedUserDetail.departmentId?.code && (
                      <span className="text-[10px] font-mono text-teal-700 dark:text-teal-400">
                        Code: {selectedUserDetail.departmentId.code}
                      </span>
                    )}
                  </div>

                  <div className="p-3 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.06]">
                    <span className="text-[10px] uppercase font-mono font-bold text-slate-500">
                      {isStudent ? "Roll Number" : isFaculty ? "Employee ID" : "Account ID"}
                    </span>
                    <p className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                      {selectedUserDetail.rollNumber || selectedUserDetail.employeeId || "ADMIN-01"}
                    </p>
                  </div>

                  {isStudent && (
                    <>
                      <div className="p-3 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.06]">
                        <span className="text-[10px] uppercase font-mono font-bold text-slate-500">Current Semester</span>
                        <p className="font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                          Semester {selectedUserDetail.currentSemester}
                        </p>
                      </div>

                      <div className="p-3 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.06]">
                        <span className="text-[10px] uppercase font-mono font-bold text-slate-500">Enrollment No</span>
                        <p className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                          {selectedUserDetail.enrollmentNumber || "N/A"}
                        </p>
                      </div>

                      <div className="p-3 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.06]">
                        <span className="text-[10px] uppercase font-mono font-bold text-slate-500">Academic Session</span>
                        <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                          {selectedUserDetail.admissionSessionId?.label || "N/A"}
                        </p>
                      </div>

                      <div className="p-3 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.06]">
                        <span className="text-[10px] uppercase font-mono font-bold text-slate-500">Guardian / Phone</span>
                        <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                          {selectedUserDetail.guardianName || "Not provided"}
                          {selectedUserDetail.phone ? ` (${selectedUserDetail.phone})` : ""}
                        </p>
                      </div>
                    </>
                  )}

                  {isFaculty && (
                    <>
                      <div className="p-3 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.06]">
                        <span className="text-[10px] uppercase font-mono font-bold text-slate-500">Designation</span>
                        <p className="font-bold text-indigo-700 dark:text-indigo-300 mt-0.5">
                          {selectedUserDetail.designation || "Assistant Professor"}
                        </p>
                      </div>

                      <div className="p-3 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.06]">
                        <span className="text-[10px] uppercase font-mono font-bold text-slate-500">Role</span>
                        <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                          {userObj.role === "hod" ? "Head of Department (HOD)" : "Faculty Member"}
                        </p>
                      </div>
                    </>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="pt-3 border-t border-slate-200 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                  {role !== "admin" ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(userObj._id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                          isActive
                            ? "bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
                            : "bg-teal-500/10 border border-teal-500/30 text-teal-700 dark:text-teal-300 hover:bg-teal-500/20"
                        }`}
                      >
                        {isActive ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                        <span>{isActive ? "Deactivate" : "Activate"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(selectedUserDetail)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/25 text-xs font-semibold cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenDeleteModal(selectedUserDetail)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-500 font-mono">
                      Administrator account is protected.
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedUserDetail(null)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-800 dark:text-white text-xs font-medium cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            );
          })()}
        </Modal>
      )}

      {/* ── EDIT USER MODAL (STUDENT OR FACULTY) ── */}
      {editTarget && editForm && (
        <Modal
          isOpen={true}
          onClose={() => {
            setEditTarget(null);
            setEditForm(null);
          }}
          title={editTarget._isStudent ? "Edit Student Details" : "Edit Faculty Details"}
          subtitle={`${editForm.name} • ${editTarget._resolvedRole?.toUpperCase()}`}
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleSaveEditUser} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                New Password (Optional — leave blank to keep unchanged)
              </label>
              <input
                type="password"
                minLength={8}
                value={editForm.password}
                onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                placeholder="Min 8 chars only if resetting password"
                className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
              />
            </div>

            {editTarget._isStudent ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                      Roll Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={editForm.rollNumber}
                      onChange={(e) =>
                        setEditForm({ ...editForm, rollNumber: e.target.value.toUpperCase() })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs font-mono uppercase outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                      Enrollment Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={editForm.enrollmentNumber}
                      onChange={(e) =>
                        setEditForm({ ...editForm, enrollmentNumber: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs font-mono outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                      Department *
                    </label>
                    <select
                      value={editForm.departmentId}
                      onChange={(e) => handleEditDepartmentChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
                    >
                      {departments.map((d) => (
                        <option key={d._id} value={d._id}>
                          {d.name} ({d.code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                      Academic Session
                    </label>
                    <select
                      value={editForm.admissionSessionId}
                      onChange={(e) =>
                        setEditForm({ ...editForm, admissionSessionId: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
                    >
                      {editStudentDeptSessions.length === 0 ? (
                        <option value="">No sessions in this dept</option>
                      ) : (
                        editStudentDeptSessions.map((s) => (
                          <option key={s._id} value={s._id}>
                            {s.label} {s.isCurrent ? "(Current)" : ""}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                      Semester
                    </label>
                    <select
                      value={editForm.currentSemester}
                      onChange={(e) =>
                        setEditForm({ ...editForm, currentSemester: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                        <option key={sem} value={sem}>
                          Sem {sem}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                      Admission Year
                    </label>
                    <input
                      type="number"
                      min={2000}
                      max={new Date().getFullYear() + 1}
                      value={editForm.admissionYear}
                      onChange={(e) =>
                        setEditForm({ ...editForm, admissionYear: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                      Academic Status
                    </label>
                    <select
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
                    >
                      <option value="active">Active</option>
                      <option value="detained">Detained</option>
                      <option value="graduated">Graduated</option>
                      <option value="dropped">Dropped</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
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
                      value={editForm.guardianName}
                      onChange={(e) => setEditForm({ ...editForm, guardianName: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-teal-600 dark:focus:border-teal-400/50"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                      Employee ID *
                    </label>
                    <input
                      type="text"
                      required
                      value={editForm.employeeId}
                      onChange={(e) =>
                        setEditForm({ ...editForm, employeeId: e.target.value.toUpperCase() })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs font-mono uppercase outline-none focus:border-indigo-600 dark:focus:border-indigo-400/50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                      Role
                    </label>
                    <select
                      value={editForm.role}
                      onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-600 dark:focus:border-indigo-400/50"
                    >
                      <option value="faculty">Faculty Member</option>
                      <option value="hod">Head of Department (HOD)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                      Designation
                    </label>
                    <select
                      value={editForm.designation}
                      onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-600 dark:focus:border-indigo-400/50"
                    >
                      <option value="Assistant Professor">Assistant Professor</option>
                      <option value="Associate Professor">Associate Professor</option>
                      <option value="Professor">Professor</option>
                      <option value="Lecturer">Lecturer</option>
                      <option value="Lab Instructor">Lab Instructor</option>
                      <option value="Guest Faculty">Guest Faculty</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-1">
                    <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                      Department *
                    </label>
                    <select
                      value={editForm.departmentId}
                      onChange={(e) => handleEditDepartmentChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-600 dark:focus:border-indigo-400/50"
                    >
                      {departments.map((d) => (
                        <option key={d._id} value={d._id}>
                          {d.code} — {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      placeholder="10-digit phone"
                      className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-600 dark:focus:border-indigo-400/50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                      Qualification
                    </label>
                    <input
                      type="text"
                      value={editForm.qualification}
                      onChange={(e) => setEditForm({ ...editForm, qualification: e.target.value })}
                      placeholder="e.g. Ph.D, M.Tech"
                      className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-600 dark:focus:border-indigo-400/50"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-white/[0.06]">
              <button
                type="button"
                onClick={() => {
                  setEditTarget(null);
                  setEditForm(null);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[#DCE4F0] hover:bg-[#D0DAE8] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-slate-700 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-[#080B11] font-semibold text-xs cursor-pointer"
              >
                {submitting ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── DELETE USER CONFIRMATION MODAL ── */}
      {deleteTarget && (
        <Modal
          isOpen={true}
          onClose={() => setDeleteTarget(null)}
          title="Delete User Account"
          subtitle={`${deleteTarget.name} (${deleteTarget.role?.toUpperCase()})`}
        >
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-800 dark:text-rose-200 space-y-1.5">
              <div className="font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Permanent Account Deletion
              </div>
              <p className="leading-relaxed">
                Are you sure you want to delete <strong>{deleteTarget.name}</strong> (
                <span className="font-mono">{deleteTarget.email}</span>
                {deleteTarget.identifier ? ` • ${deleteTarget.identifier}` : ""})?
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                {deleteTarget.role === "student"
                  ? "This permanently deletes their user account, student profile, enrollments, attendance, and marks records."
                  : "This permanently deletes their faculty account and unassigns them from any subjects or department HOD role."}
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-charcoal-elevated text-alice-muted text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmDeleteUser}
                className="px-5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs uppercase cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Deleting..." : "Delete User"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── CREATE FACULTY MODAL ── */}
      <Modal
        isOpen={isFacultyModalOpen}
        onClose={() => setIsFacultyModalOpen(false)}
        title="Add New Faculty"
        subtitle="Create a new faculty account and assign their department"
      >
        <form onSubmit={handleCreateFaculty} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              value={facultyForm.name}
              onChange={(e) => setFacultyForm({ ...facultyForm, name: e.target.value })}
              placeholder="e.g. Dr. Rajesh Sharma"
              className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-600 dark:focus:border-indigo-400/50"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={facultyForm.email}
                onChange={(e) => setFacultyForm({ ...facultyForm, email: e.target.value })}
                placeholder="rajesh@faculty.college.com"
                className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-600 dark:focus:border-indigo-400/50"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={facultyForm.password}
                onChange={(e) => setFacultyForm({ ...facultyForm, password: e.target.value })}
                placeholder="Faculty@1234 (min 8 chars)"
                className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-600 dark:focus:border-indigo-400/50"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                Employee ID
              </label>
              <input
                type="text"
                required
                value={facultyForm.employeeId}
                onChange={(e) => setFacultyForm({ ...facultyForm, employeeId: e.target.value })}
                placeholder="FAC-2026-009"
                className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-600 dark:focus:border-indigo-400/50"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                Role
              </label>
              <select
                value={facultyForm.role}
                onChange={(e) => setFacultyForm({ ...facultyForm, role: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-600 dark:focus:border-indigo-400/50"
              >
                <option value="faculty">Faculty Member</option>
                <option value="hod">Head of Department (HOD)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                Designation
              </label>
              <select
                value={facultyForm.designation}
                onChange={(e) => setFacultyForm({ ...facultyForm, designation: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-600 dark:focus:border-indigo-400/50"
              >
                <option value="Assistant Professor">Assistant Professor</option>
                <option value="Associate Professor">Associate Professor</option>
                <option value="Professor">Professor</option>
                <option value="Lecturer">Lecturer</option>
                <option value="Lab Instructor">Lab Instructor</option>
                <option value="Guest Faculty">Guest Faculty</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
              Department
            </label>
            <select
              value={facultyForm.departmentId}
              onChange={(e) => setFacultyForm({ ...facultyForm, departmentId: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#E1E9F4] dark:bg-[#080C14] border border-slate-300/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-600 dark:focus:border-indigo-400/50"
            >
              {departments.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={() => setIsFacultyModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg bg-[#DCE4F0] hover:bg-[#D0DAE8] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-slate-700 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white font-semibold text-xs cursor-pointer shadow-sm transition-all"
            >
              {submitting ? "Saving..." : "Add Faculty"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
