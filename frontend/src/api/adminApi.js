import axiosClient from "./axiosClient";

export const adminApi = {
  // Users list
  getUsers: async (params = {}) => {
    const res = await axiosClient.get("/admin/users", { params });
    return res.data;
  },

  getUserById: async (userId) => {
    const res = await axiosClient.get(`/admin/users/${userId}`);
    return res.data;
  },

  toggleUserStatus: async (userId) => {
    const res = await axiosClient.patch(`/admin/users/${userId}/toggle-status`);
    return res.data;
  },

  updateUser: async (userId, data) => {
    const res = await axiosClient.patch(`/admin/users/${userId}`, data);
    return res.data;
  },

  deleteUser: async (userId) => {
    const res = await axiosClient.delete(`/admin/users/${userId}`);
    return res.data;
  },

  // Student creation, Excel template, bulk upload & list
  createStudent: async (studentData) => {
    const res = await axiosClient.post("/admin/students", studentData);
    return res.data;
  },

  downloadStudentExcelTemplate: async ({ departmentId, academicSessionId } = {}) => {
    const res = await axiosClient.get("/admin/students/excel-template", {
      params: { departmentId, academicSessionId },
      responseType: "blob",
    });
    return res;
  },

  bulkUploadStudentsExcel: async ({ file, departmentId, academicSessionId }) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("departmentId", departmentId);
    formData.append("academicSessionId", academicSessionId);

    const res = await axiosClient.post("/admin/students/bulk-upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  },

  getStudents: async (params = {}) => {
    const res = await axiosClient.get("/admin/students", { params });
    return res.data;
  },

  updateStudent: async (studentId, data) => {
    const res = await axiosClient.patch(`/admin/students/${studentId}`, data);
    return res.data;
  },

  // Faculty creation & list
  createFaculty: async (facultyData) => {
    const res = await axiosClient.post("/admin/faculty", facultyData);
    return res.data;
  },

  getFaculty: async (params = {}) => {
    const res = await axiosClient.get("/admin/faculty", { params });
    return res.data;
  },

  // Departments
  getDepartments: async (params = {}) => {
    const res = await axiosClient.get("/admin/departments", { params });
    return res.data;
  },

  createDepartment: async (deptData) => {
    const res = await axiosClient.post("/admin/departments", deptData);
    return res.data;
  },

  // Academic Sessions (Department-scoped)
  getSessions: async (params = {}) => {
    const res = await axiosClient.get("/admin/sessions", { params });
    return res.data;
  },

  createSession: async (sessionData) => {
    const rawLabel = (sessionData.label || sessionData.name || "").trim().replace(/[\u2013\u2014\u2212]/g, "-");
    const payload = {
      ...sessionData,
      label: rawLabel,
      name: rawLabel,
    };
    const res = await axiosClient.post("/admin/sessions", payload);
    return res.data;
  },

  toggleSessionActive: async (sessionId) => {
    const res = await axiosClient.patch(`/admin/sessions/${sessionId}/toggle-active`);
    return res.data;
  },

  setSessionCurrent: async (sessionId) => {
    const res = await axiosClient.patch(`/admin/sessions/${sessionId}/set-current`);
    return res.data;
  },
};
