// =========================================
// Admin Console (Connected to Live Backend)
// =========================================

let allStudents = [];
let allLecturers = [];
let allCourses = [];
let allDevices = [];
let allSessions = [];

const currentUser = protectPage(["admin"]);

if (currentUser) {
  hydrateUserProfile(currentUser, "System Admin • Full Access");
  setupTabs();
  setupForms();
  loadAllAdminData();
}

function setupTabs() {
  const buttons = document.querySelectorAll(".nav-item[data-tab]");
  const panels = document.querySelectorAll(".tab-panel");

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      buttons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      panels.forEach((panel) => {
        panel.classList.toggle("hidden", panel.id !== `tab-${target}`);
      });
    });
  });
}

// Fetches one endpoint safely with 1 automatic retry for serverless cold starts
async function safeFetchList(endpoint, key) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await apiRequest(endpoint);
      if (res && res.detail) {
        return { data: [], error: extractError(res.detail) };
      }
      return { data: toArray(res, key), error: null };
    } catch (err) {
      if (attempt === 2) {
        return { data: [], error: err.message };
      }
      await new Promise((r) => setTimeout(r, 400));
    }
  }
}

// Load sequentially so free-tier DB connection limits don't drop parallel requests
async function loadAllAdminData() {
  const tbody = document.getElementById("adminSessionsBody");
  tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:24px; color:#64748b;">Loading data from server...</td></tr>`;

  const studentsRes = await safeFetchList("/api/admin/students", "students");
  const lecturersRes = await safeFetchList("/api/admin/lecturers", "lecturers");
  const coursesRes = await safeFetchList("/api/admin/courses", "courses");
  const sessionsRes = await safeFetchList("/api/sessions", "sessions");

  allStudents = studentsRes.data;
  allLecturers = lecturersRes.data;
  allCourses = coursesRes.data;
  allSessions = sessionsRes.data;

  renderKPIs();
  renderStudentsTable(allStudents);
  renderLecturersTable();
  renderCoursesTable();
  populateDropdowns();
  if (window.adminExtrasRefresh) window.adminExtrasRefresh();
  loadDevicesDeferred();

  if (sessionsRes.error) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align:center; padding:24px; color:#991b1b;">
          Failed to load sessions: ${escapeHtml(sessionsRes.error)}
        </td>
      </tr>`;
  } else {
    renderSessionsTable();
  }
}

// Devices load after the first paint (and again on refresh); the page does not wait for them.
async function loadDevicesDeferred() {
  const res = await safeFetchList("/api/admin/devices", "devices");
  allDevices = res.data;
  renderDevicesTable();
  renderKPIs();
}

function renderKPIs() {
  document.getElementById("kpiStudents").textContent = allStudents.length;
  document.getElementById("kpiLecturers").textContent = allLecturers.length;
  document.getElementById("kpiCourses").textContent = allCourses.length;
  document.getElementById("kpiDevices").textContent = allDevices.length;
}

function renderSessionsTable() {
  const tbody = document.getElementById("adminSessionsBody");
  if (allSessions.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:24px; color:#64748b;">No lecture sessions recorded yet.</td></tr>`;
    return;
  }

  setPagerRedraw("sessions", renderSessionsTable);
  tbody.innerHTML = pageSlice("sessions", allSessions, "adminSessionsBody").map((s) => {
    const id = s.session_id ?? s.id ?? "--";
    const course =
      s.course_name ||
      findName(allCourses, "course_id", s.course_id, "course_name", `Course #${s.course_id ?? "--"}`);

    let lecturer =
      s.lecturer_name ||
      (s.lecturer && s.lecturer.full_name) ||
      s.instructor_name ||
      s.doctor_name;

    if (!lecturer && s.lecturer_id !== undefined && s.lecturer_id !== null) {
      lecturer = findName(allLecturers, "lecturer_id", s.lecturer_id, "full_name", `Lecturer #${s.lecturer_id}`);
    }
    if (!lecturer) lecturer = "Course Instructor";

    const started = formatUtcDateTime(s.started_at || s.start_time || s.created_at);
    const active = isSessionActive(s);

    return `
      <tr>
        <td><strong>#${escapeHtml(id)}</strong></td>
        <td>${escapeHtml(course)}</td>
        <td>${escapeHtml(lecturer)}</td>
        <td><span class="time-chip">${escapeHtml(started)}</span></td>
        <td>${active ? `<span class="badge badge-live">Live Active</span>` : `<span class="badge badge-ended">Ended</span>`}</td>
      </tr>
    `;
  }).join("");
}

function currentStudentFilter() {
  const q = document.getElementById("studentSearch").value.trim().toLowerCase();
  if (!q) return allStudents;
  return allStudents.filter((s) =>
    String(s.full_name || "").toLowerCase().includes(q) ||
    String(s.student_code || "").toLowerCase().includes(q) ||
    String(s.rfid_uid || "").toLowerCase().includes(q)
  );
}

function renderStudentsTable(list) {
  const tbody = document.getElementById("studentsBody");
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:24px; color:#64748b;">No matching students found.</td></tr>`;
    return;
  }

  setPagerRedraw("students", () => renderStudentsTable(currentStudentFilter()));
  tbody.innerHTML = pageSlice("students", list, "studentsBody").map((s) => `
    <tr>
      <td>#${escapeHtml(s.student_id ?? s.id ?? "--")}</td>
      <td><strong>${escapeHtml(s.student_code || "--")}</strong></td>
      <td>${escapeHtml(s.full_name || "--")}</td>
      <td>${escapeHtml(s.email || "--")}</td>
      <td><span class="time-chip">${escapeHtml(s.rfid_uid || "Unassigned")}</span></td>
      <td><button type="button" class="btn btn-outline btn-sm" data-edit="students" data-id="${escapeHtml(s.student_id ?? s.id)}">Edit</button></td>
    </tr>
  `).join("");
}

function renderLecturersTable() {
  const tbody = document.getElementById("lecturersBody");
  document.getElementById("lecturersMeta").textContent = `${allLecturers.length} Faculty Member(s)`;

  if (allLecturers.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:24px; color:#64748b;">No lecturers found.</td></tr>`;
    return;
  }

  tbody.innerHTML = allLecturers.map((l) => `
    <tr>
      <td>#${escapeHtml(l.lecturer_id ?? l.id ?? "--")}</td>
      <td><strong>${escapeHtml(l.full_name || "--")}</strong></td>
      <td>${escapeHtml(l.email || "--")}</td>
      <td>${escapeHtml(l.department || "Engineering")}</td>
      <td><button type="button" class="btn btn-outline btn-sm" data-edit="lecturers" data-id="${escapeHtml(l.lecturer_id ?? l.id)}">Edit</button></td>
    </tr>
  `).join("");
}

function renderCoursesTable() {
  const tbody = document.getElementById("coursesBody");
  if (allCourses.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:24px; color:#64748b;">No courses created yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = allCourses.map((c) => `
    <tr>
      <td>#${escapeHtml(c.course_id ?? c.id ?? "--")}</td>
      <td><strong>${escapeHtml(c.course_code || "--")}</strong></td>
      <td>${escapeHtml(c.course_name || c.name || "--")}</td>
      <td><button type="button" class="btn btn-outline btn-sm" data-edit="courses" data-id="${escapeHtml(c.course_id ?? c.id)}">Edit</button></td>
    </tr>
  `).join("");
}

function renderDevicesTable() {
  const tbody = document.getElementById("devicesBody");
  if (allDevices.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:24px; color:#64748b;">No NFC devices registered yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = allDevices.map((d) => `
    <tr>
      <td>#${escapeHtml(d.device_id ?? d.id ?? "--")}</td>
      <td><span class="time-chip">${escapeHtml(d.device_code || "--")}</span></td>
      <td>${escapeHtml(d.location || "--")}</td>
      <td><button type="button" class="btn btn-outline btn-sm" data-edit="devices" data-id="${escapeHtml(d.device_id ?? d.id)}">Edit</button></td>
    </tr>
  `).join("");
}

function populateDropdowns() {
  const courseOptions = allCourses.map((c) => {
    const id = c.course_id ?? c.id;
    return `<option value="${escapeHtml(id)}">${escapeHtml(c.course_code)} — ${escapeHtml(c.course_name)}</option>`;
  }).join("");

  const lecturerOptions = allLecturers.map((l) => {
    const id = l.lecturer_id ?? l.id;
    return `<option value="${escapeHtml(id)}">${escapeHtml(l.full_name)} (${escapeHtml(l.email)})</option>`;
  }).join("");

  const studentOptions = allStudents.map((s) => {
    const id = s.student_id ?? s.id;
    return `<option value="${escapeHtml(id)}">${escapeHtml(s.student_code)} — ${escapeHtml(s.full_name)}</option>`;
  }).join("");

  document.getElementById("assignLecturerSelect").innerHTML = lecturerOptions || `<option value="">No lecturers</option>`;
  document.getElementById("assignCourseSelect").innerHTML = courseOptions || `<option value="">No courses</option>`;
  document.getElementById("enrollCourseSelect").innerHTML = courseOptions || `<option value="">No courses</option>`;
}

function setupForms() {
  document.getElementById("refreshAllBtn").addEventListener("click", loadAllAdminData);

  document.getElementById("studentSearch").addEventListener("input", () => {
    resetPager("students");
    renderStudentsTable(currentStudentFilter());
  });

  document.getElementById("addStudentForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    await submitAdminForm("/api/admin/students", {
      full_name: document.getElementById("stName").value.trim(),
      email: document.getElementById("stEmail").value.trim(),
      password: document.getElementById("stPassword").value,
      student_code: document.getElementById("stCode").value.trim(),
      rfid_uid: document.getElementById("stRfid").value.trim()
    }, "studentAlert", "Student registered successfully!", e.target, true);
  });

  document.getElementById("addLecturerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    await submitAdminForm("/api/admin/lecturers", {
      full_name: document.getElementById("lecName").value.trim(),
      email: document.getElementById("lecEmail").value.trim(),
      password: document.getElementById("lecPassword").value,
      department: document.getElementById("lecDept").value.trim()
    }, "lecturerAlert", "Lecturer added successfully!", e.target, true);
  });

  document.getElementById("addCourseForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    await submitAdminForm("/api/admin/courses", {
      course_code: document.getElementById("crsCode").value.trim(),
      course_name: document.getElementById("crsName").value.trim()
    }, "courseAlert", "Course created successfully!", e.target, true);
  });

  document.getElementById("assignForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    await submitAdminForm("/api/admin/assign-lecturer", {
      lecturer_id: Number(document.getElementById("assignLecturerSelect").value),
      course_id: Number(document.getElementById("assignCourseSelect").value)
    }, "assignAlert", "Lecturer assigned to course!", e.target, false);
  });

  document.getElementById("addDeviceForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    await submitAdminForm("/api/admin/devices", {
      device_code: document.getElementById("devCode").value.trim(),
      location: document.getElementById("devLocation").value.trim(),
      api_key: document.getElementById("devApiKey").value.trim()
    }, "deviceAlert", "NFC device registered successfully!", e.target, true);
  });
}

async function submitAdminForm(endpoint, payload, alertId, successMsg, formEl, shouldReset) {
  const alertBox = document.getElementById(alertId);
  const submitBtn = formEl ? formEl.querySelector('button[type="submit"]') : null;
  const originalLabel = submitBtn ? submitBtn.textContent : "";

  alertBox.className = "alert-banner";
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "Saving...";
  }

  try {
    const res = await apiRequest(endpoint, {
      method: "POST",
      body: JSON.stringify(payload)
    });

    if (res.detail) {
      alertBox.className = "alert-banner error";
      alertBox.textContent = extractError(res.detail);
      return;
    }

    alertBox.className = "alert-banner success";
    alertBox.textContent = successMsg;
    if (formEl && shouldReset) formEl.reset();
    await loadAllAdminData();
  } catch (err) {
    alertBox.className = "alert-banner error";
    alertBox.textContent = "Request failed: " + err.message;
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = originalLabel;
    }
  }
}

function toArray(res, key) {
  if (Array.isArray(res)) return res;
  if (res && Array.isArray(res[key])) return res[key];
  if (res && Array.isArray(res.data)) return res.data;
  return [];
}

function findName(list, idKey, targetId, nameKey, fallback) {
  const item = list.find((x) => (x[idKey] ?? x.id) === targetId);
  return item ? item[nameKey] : fallback;
}

function isSessionActive(s) {
  if (typeof s.is_active === "boolean") return s.is_active;
  const st = String(s.status || "").toLowerCase();
  return st === "active" || st === "open" || st === "live" || s.ended_at === null;
}

function extractError(detail) {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((e) => e.msg || JSON.stringify(e)).join(" | ");
  return JSON.stringify(detail);
}