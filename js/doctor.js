// =========================================
// Instructor Portal (Connected to Live Backend)
// =========================================

let lecturerId = null;
let lecturerCourses = [];
let allLecturerSessions = [];
let selectedFilterCourseId = null;
let currentReportSessionId = null;
let reportCtx = { sessionId: null, courseId: null, sessionOpen: false };

// The same page powers the doctor portal and the TA portal (ta.html sets data-role="ta").
const IS_TA = document.body.dataset.role === "ta";
let allDevices = [];
let myTas = [];
let softScoped = false; // true when the server already returns only my sessions

const currentUser = protectPage(IS_TA ? ["ta"] : ["lecturer", "doctor", "instructor"]);

if (currentUser) {
  hydrateUserProfile(currentUser, IS_TA ? "Teaching Assistant • Assigned courses only" : "Lecturer • Course-Scoped");
  setupSidebarNav();
  setupEventListeners();
  initDoctorDashboard();
}

function setupSidebarNav() {
  document.documentElement.style.scrollBehavior = "smooth";
  const navLinks = document.querySelectorAll(".nav-item");
  navLinks.forEach((link) => {
    link.addEventListener("click", (e) => {
      navLinks.forEach((item) => item.classList.remove("active"));
      link.classList.add("active");

      if (link.getAttribute("href") === "#reportSection") {
        const section = document.getElementById("reportSection");
        if (section.classList.contains("hidden")) {
          e.preventDefault();
          section.classList.remove("hidden");
          document.getElementById("reportTitle").textContent = "Session Attendance Report";
          document.getElementById("reportCourseName").textContent = "No Session Selected Yet";
          document.getElementById("reportMetaText").textContent =
            "Click 'View Report' on any lecture session in the history table above to load its attendance analytics.";
          document.getElementById("reportRingContainer").innerHTML = createCircularRing(0, 110);
          document.getElementById("reportBody").innerHTML = `
            <tr>
              <td colspan="5" style="text-align:center; color:#64748b; padding:24px;">
                Select a session from the table above to inspect student check-in and check-out logs.
              </td>
            </tr>`;
          section.scrollIntoView({ behavior: "smooth" });
        }
      }
    });
  });
}

// Buttons rendered from API data use data-* attributes instead of inline onclick.
function handleActionClick(e) {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const id = Number(btn.dataset.id);
  switch (btn.dataset.action) {
    case "select-course": selectCourseForSession(id); break;
    case "clear-filter": clearCourseFilter(); break;
    case "end-session": endSession(id, btn); break;
    case "view-report": viewSessionReport(id, btn.dataset.course || ""); break;
    case "download-csv": downloadSessionCsv(id); break;
    case "mark": openManualMark(btn.dataset.student, btn.dataset.name); break;
    case "marks": if (typeof openStudentMarksDialog === "function") openStudentMarksDialog(btn.dataset.student, btn.dataset.name, btn.dataset.state); break;
  }
}

function setupEventListeners() {
  document.addEventListener("click", handleActionClick);
  document.getElementById("startSessionForm").addEventListener("submit", handleStartSession);
  document.getElementById("refreshSessionsBtn").addEventListener("click", loadSessions);

  // Filter sessions table whenever the instructor changes the selected course
  document.getElementById("courseSelect").addEventListener("change", (e) => {
    const val = e.target.value;
    selectedFilterCourseId = val ? Number(val) : null;
    renderSessionsTable();
  });

  document.getElementById("reportDownloadCsvBtn").addEventListener("click", () => {
    if (currentReportSessionId) {
      downloadSessionCsv(currentReportSessionId);
    } else {
      showAlert("error", "Select a session report first before downloading CSV.");
    }
  });
}

async function initDoctorDashboard() {
  try {
    const meData = await apiRequest("/api/me");
    lecturerId = IS_TA
      ? (meData.ta_id || meData.user_id || currentUser.user_id)
      : (meData.lecturer_id || meData.user_id || currentUser.user_id);

    if (meData.department && !IS_TA) {
      document.getElementById("userRole").textContent = `Lecturer • ${meData.department}`;
    }

    await loadCourses();
    await loadDevices();
    await loadSessions();
    if (!IS_TA) await loadMyTas();
    if (!IS_TA && typeof initMarksPanel === "function") initMarksPanel();
  } catch (err) {
    showAlert("error", "Failed to load instructor data: " + err.message);
  }
}

async function loadCourses() {
  const grid = document.getElementById("lecturerCoursesGrid");
  const select = document.getElementById("courseSelect");
  const countText = document.getElementById("coursesCountText");

  try {
    const res = await apiRequest(IS_TA ? `/api/tas/${lecturerId}/courses` : `/api/lecturers/${lecturerId}/courses`);
    const list = Array.isArray(res) ? res : (res.courses || res.data || []);
    lecturerCourses = list;

    countText.textContent = `${list.length} Assigned Course(s)`;

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="card" style="grid-column: 1 / -1; color:#64748b;">
          No courses assigned to your account yet. Ask the Admin to assign your courses.
        </div>`;
      select.innerHTML = `<option value="">No courses available</option>`;
      return;
    }

    grid.innerHTML = list.map((c) => {
      const id = c.course_id ?? c.id;
      const code = c.course_code || `CRS-${id}`;
      const name = c.course_name || c.name || "Untitled Course";
      return `
        <article class="card course-card">
          <div>
            <div class="course-code">${escapeHtml(code)}</div>
            <h3 class="course-title">${escapeHtml(name)}</h3>
            <p class="course-instructor" style="margin-bottom:0;">Course ID: #${escapeHtml(id)}</p>
          </div>
          <button type="button" class="btn btn-outline btn-sm" data-action="select-course" data-id="${escapeHtml(id)}">
            Select
          </button>
        </article>
      `;
    }).join("");

    const startable = IS_TA ? list.filter((c) => c.can_start_sessions) : list;
    const startForm = document.getElementById("sessionControl");
    if (startForm) startForm.classList.toggle("hidden", startable.length === 0);
    select.innerHTML = startable.map((c) => {
      const id = c.course_id ?? c.id;
      const code = c.course_code || `CRS-${id}`;
      const name = c.course_name || c.name || "Untitled Course";
      return `<option value="${escapeHtml(id)}">${escapeHtml(code)} — ${escapeHtml(name)}</option>`;
    }).join("");
  } catch (err) {
    countText.textContent = "Error loading courses";
    grid.innerHTML = `<div class="card" style="color:#991b1b;">${escapeHtml(err.message)}</div>`;
  }
}

function selectCourseForSession(courseId) {
  const select = document.getElementById("courseSelect");
  select.value = String(courseId);
  selectedFilterCourseId = Number(courseId);
  renderSessionsTable();
  document.getElementById("sessionControl").scrollIntoView({ behavior: "smooth" });
}

function clearCourseFilter() {
  selectedFilterCourseId = null;
  renderSessionsTable();
}

function updateFilterToggleButton() {
  const refreshBtn = document.getElementById("refreshSessionsBtn");
  if (!refreshBtn || !refreshBtn.parentElement) return;

  let showAllBtn = document.getElementById("showAllCoursesBtn");
  if (!showAllBtn) {
    showAllBtn = document.createElement("button");
    showAllBtn.id = "showAllCoursesBtn";
    showAllBtn.type = "button";
    showAllBtn.className = "btn btn-outline btn-sm";
    showAllBtn.style.marginRight = "8px";
    showAllBtn.addEventListener("click", clearCourseFilter);
    refreshBtn.parentElement.insertBefore(showAllBtn, refreshBtn);
  }

  if (selectedFilterCourseId) {
    showAllBtn.textContent = `Show All Courses (${allLecturerSessions.length})`;
    showAllBtn.classList.remove("hidden");
  } else {
    showAllBtn.classList.add("hidden");
  }
}

async function handleStartSession(event) {
  event.preventDefault();
  const btn = document.getElementById("startSessionBtn");

  const payload = {
    course_id: Number(document.getElementById("courseSelect").value),
    ...(IS_TA ? {} : { lecturer_id: Number(lecturerId) }),
    device_id: Number(document.getElementById("deviceIdInput").value),
    late_after_minutes: Number(document.getElementById("lateAfterInput").value),
    min_checkout_minutes: Number(document.getElementById("minCheckoutInput").value)
  };

  if (!payload.course_id) {
    showAlert("error", "Please select a course first.");
    return;
  }

  btn.disabled = true;
  btn.textContent = "Starting...";
  hideAlert();

  try {
    const res = await apiRequest("/api/sessions/start", {
      method: "POST",
      body: JSON.stringify(payload)
    });

    if (res.detail) {
      const msg = typeof res.detail === "string" ? res.detail : JSON.stringify(res.detail);
      showAlert("error", "Could not start session: " + msg);
    } else {
      const newId = res.session_id ?? res.id ?? "";
      showAlert("success", `NFC Session ${newId ? "#" + newId : ""} started! Students can now tap their NFC cards.`);
      await loadSessions();
    }
  } catch (err) {
    showAlert("error", "Error starting session: " + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Start Session";
  }
}

async function loadSessions() {
  const tbody = document.getElementById("sessionsBody");

  try {
    // Preferred: the server returns only my sessions. Fallback (route not built yet):
    // the global list filtered in the browser. The fallback is NOT a security control.
    let res = await apiRequest(IS_TA ? `/api/tas/${lecturerId}/sessions` : `/api/lecturers/${lecturerId}/sessions`);
    softScoped = !res.detail;
    if (res.detail) res = await apiRequest("/api/sessions");
    if (res.detail) throw new Error(typeof res.detail === "string" ? res.detail : "Could not load sessions");
    const sessions = Array.isArray(res) ? res : (res.sessions || res.data || []);

    // Strictly scope sessions to this lecturer's assigned courses
    const myCourseIds = new Set(lecturerCourses.map((c) => Number(c.course_id ?? c.id)));
    const myCourseNames = new Set(
      lecturerCourses.map((c) => String(c.course_name || c.name || "").trim().toLowerCase())
    );

    allLecturerSessions = softScoped ? sessions : sessions.filter((s) => {
      const sCourseId = Number(s.course_id);
      const sCourseName = String(s.course_name || "").trim().toLowerCase();
      const sLecturerId = s.lecturer_id !== undefined && s.lecturer_id !== null ? Number(s.lecturer_id) : null;

      if (myCourseIds.size > 0 && myCourseIds.has(sCourseId)) return true;
      if (sCourseName && myCourseNames.has(sCourseName)) return true;
      if (sLecturerId !== null && sLecturerId === Number(lecturerId)) return true;
      return false;
    });

    renderSessionsTable();
  } catch (err) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align:center; color:#991b1b; padding:24px;">
          Failed to load sessions: ${escapeHtml(err.message)}
        </td>
      </tr>`;
  }
}

function renderSessionsTable() {
  const tbody = document.getElementById("sessionsBody");
  updateFilterToggleButton();

  let sessionsToShow = allLecturerSessions;

  if (selectedFilterCourseId) {
    const targetCourse = lecturerCourses.find(
      (c) => Number(c.course_id ?? c.id) === Number(selectedFilterCourseId)
    );
    const targetName = targetCourse
      ? String(targetCourse.course_name || targetCourse.name || "").trim().toLowerCase()
      : "";

    sessionsToShow = allLecturerSessions.filter((s) => {
      const matchId = Number(s.course_id) === Number(selectedFilterCourseId);
      const matchName = targetName && String(s.course_name || "").trim().toLowerCase() === targetName;
      return matchId || matchName;
    });
  }

  if (sessionsToShow.length === 0) {
    const courseLabel = selectedFilterCourseId ? findCourseName(selectedFilterCourseId) : "";
    tbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align:center; color:#64748b; padding:24px;">
          ${
            selectedFilterCourseId
              ? `No lecture sessions recorded for <strong>${escapeHtml(courseLabel)}</strong> yet.
                 <button type="button" data-action="clear-filter" style="background:none;border:none;color:#2563eb;font-weight:700;cursor:pointer;text-decoration:underline;margin-left:6px;">
                   Show all my courses
                 </button>`
              : "No lecture sessions yet. Use the form above to start your first NFC session."
          }
        </td>
      </tr>`;
    return;
  }

  tbody.innerHTML = sessionsToShow.map((s) => {
    const id = s.session_id ?? s.id;
    const courseName = s.course_name || findCourseName(s.course_id);
    const startedAt = formatUtcDateTime(s.started_at || s.start_time || s.created_at);
    const isActive = isSessionActive(s);

    const statusBadge = isActive
      ? `<span class="badge badge-live">Live Active</span>`
      : `<span class="badge badge-ended">Ended</span>`;

    const crs = lecturerCourses.find((c) => Number(c.course_id ?? c.id) === Number(s.course_id));
    const canEnd = !IS_TA || (crs && crs.can_start_sessions);
    const endBtn = isActive && canEnd
      ? `<button type="button" class="btn btn-danger btn-sm" data-action="end-session" data-id="${escapeHtml(id)}">End Session</button>`
      : "";

    return `
      <tr>
        <td><strong>#${escapeHtml(id)}</strong></td>
        <td>${escapeHtml(courseName)}</td>
        <td><span class="time-chip">${escapeHtml(startedAt)}</span></td>
        <td>${statusBadge}</td>
        <td>
          <div class="actions-row">
            ${endBtn}
            <button type="button" class="btn btn-primary btn-sm" data-action="view-report" data-id="${escapeHtml(id)}" data-course="${escapeHtml(courseName)}">
              View Report
            </button>
            <button type="button" class="btn btn-outline btn-sm" data-action="download-csv" data-id="${escapeHtml(id)}">
              CSV
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

async function endSession(sessionId, btnEl) {
  if (!confirm(`End NFC Session #${sessionId}? Students will no longer be able to scan.`)) {
    return;
  }

  btnEl.disabled = true;
  btnEl.textContent = "Ending...";

  try {
    const res = await apiRequest(`/api/sessions/${sessionId}/end`, { method: "POST" });

    if (res.detail) {
      showAlert("error", typeof res.detail === "string" ? res.detail : JSON.stringify(res.detail));
      btnEl.disabled = false;
      btnEl.textContent = "End Session";
    } else {
      showAlert("success", `Session #${sessionId} ended successfully.`);
      await loadSessions();
    }
  } catch (err) {
    showAlert("error", "Error ending session: " + err.message);
    btnEl.disabled = false;
    btnEl.textContent = "End Session";
  }
}

async function viewSessionReport(sessionId, fallbackCourseName) {
  currentReportSessionId = sessionId;
  const section = document.getElementById("reportSection");
  const tbody = document.getElementById("reportBody");

  section.classList.remove("hidden");
  document.getElementById("reportTitle").textContent = `Session #${sessionId} Attendance Report`;
  document.getElementById("reportCourseName").textContent = fallbackCourseName;
  document.getElementById("reportMetaText").textContent = "Loading live report from server...";
  tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:20px;">Loading...</td></tr>`;
  section.scrollIntoView({ behavior: "smooth" });

  try {
    const res = await apiRequest(`/api/sessions/${sessionId}/report`);

    const rows = Array.isArray(res)
      ? res
      : (res.records || res.attendance || res.students || res.report || []);

    const sessRec = allLecturerSessions.find((x) => Number(x.session_id ?? x.id) === Number(sessionId));
    const sessionOpen = sessRec ? isSessionActive(sessRec) : (res.session_open === true);
    const courseId = res.course_id ?? (sessRec ? (sessRec.course_id ?? null) : null);
    reportCtx = { sessionId, courseId, sessionOpen };
    rows.forEach((r) => {
      r._state = attState(r.status, {
        checkIn: r.check_in_time || r.check_in || r.checkin_time,
        checkOut: r.check_out_time || r.check_out || r.checkout_time,
        open: sessionOpen
      });
    });
    const count = (k) => rows.filter((r) => r._state === k).length;
    const presentCount = count("present");
    const incompleteCount = count("incomplete");
    const absentCount = count("absent");
    const pendingCount = count("pending");

    const total = rows.length;
    const held = presentCount + incompleteCount + absentCount;
    const rate = !sessionOpen && held > 0 ? (presentCount / held) * 100 : null;

    document.getElementById("reportRingContainer").innerHTML = rate === null
      ? `<div class="ring-na" style="width:110px;height:110px">${sessionOpen ? "Session open" : "\u2014"}</div>`
      : createCircularRing(rate, 110);
    document.getElementById("reportCourseName").textContent = res.course_name || fallbackCourseName;
    document.getElementById("reportMetaText").textContent = sessionOpen
      ? `${total} Enrolled Student(s) \u2022 Session #${sessionId} is still open: results are pending`
      : `${total} Enrolled Student(s) \u2022 Session #${sessionId}`;
    document.getElementById("reportPresentPill").textContent = `${presentCount} Present`;
    document.getElementById("reportIncompletePill").textContent = `${incompleteCount} Incomplete`;
    document.getElementById("reportAbsentPill").textContent = `${absentCount} Absent`;
    const pp = document.getElementById("reportPendingPill");
    if (pp) pp.textContent = `${pendingCount} Pending`;
    const lg = document.getElementById("reportLegendHost");
    if (lg) lg.innerHTML = attLegend();

    if (rows.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align:center; color:#64748b; padding:24px;">
            No student records found for this session yet.
          </td>
        </tr>`;
      return;
    }

    tbody.innerHTML = rows.map((r) => {
      const nm = r.full_name || r.student_name || "Student";
      const markCell = IS_TA ? "" : `<td>${typeof r.mark === "number" ? `<strong>${escapeHtml(String(r.mark))}</strong>${r.mark_source === "manual" ? ` <span class="tag manual-flag">manual</span>` : ""}` : `<span class="muted">${r._state === "pending" ? "No mark yet" : "\u2014"}</span>`}</td>`;
      const btn = IS_TA
        ? `<button type="button" class="btn btn-outline btn-sm" data-action="mark" data-student="${escapeHtml(r.student_id ?? "")}" data-name="${escapeHtml(nm)}">Mark</button>`
        : `<button type="button" class="btn btn-outline btn-sm" data-action="marks" data-student="${escapeHtml(r.student_id ?? "")}" data-name="${escapeHtml(nm)}" data-state="${r._state}">Marks</button>`;
      return `
      <tr>
        <td><strong>${escapeHtml(r.student_code || r.student_id || "--")}</strong></td>
        <td>${escapeHtml(nm)}</td>
        <td><span class="time-chip">${escapeHtml(formatUtcTime(r.check_in_time || r.check_in || r.checkin_time))}</span></td>
        <td><span class="time-chip">${escapeHtml(formatUtcTime(r.check_out_time || r.check_out || r.checkout_time))}</span></td>
        <td>${getStatusBadge(r._state)}${r.marked_by_role ? ` <span class="tag manual-flag">manual: ${escapeHtml(String(r.marked_by_role).toUpperCase())}</span>` : ""}</td>
        ${markCell}
        <td>${btn}</td>
      </tr>`;
    }).join("");
  } catch (err) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align:center; color:#991b1b; padding:24px;">
          Failed to load report: ${escapeHtml(err.message)}
        </td>
      </tr>`;
  }
}

async function downloadSessionCsv(sessionId) {
  try {
    const token = localStorage.getItem("nfc_token");
    const response = await fetch(`${API_BASE}/api/sessions/${sessionId}/report/csv`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (response.status === 401 || response.status === 403) {
      redirectToLogin("Your session is not valid for that action. Please sign in again.");
      return;
    }

    if (!response.ok) {
      throw new Error(`Server returned status ${response.status}`);
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `session_${sessionId}_attendance.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    showAlert("error", "Could not download CSV: " + err.message);
  }
}

// Helpers
function isSessionActive(s) {
  if (typeof s.is_active === "boolean") return s.is_active;
  const st = String(s.status || "").toLowerCase();
  if (st === "active" || st === "open" || st === "live") return true;
  if (s.ended_at === null && st !== "ended" && st !== "closed") return true;
  return false;
}

function findCourseName(courseId) {
  const found = lecturerCourses.find((c) => Number(c.course_id ?? c.id) === Number(courseId));
  return found ? (found.course_name || found.name) : `Course #${courseId}`;
}

function showAlert(type, msg) {
  const box = document.getElementById("sessionAlert");
  box.className = `alert-banner ${type}`;
  box.textContent = msg;
}

function hideAlert() {
  const box = document.getElementById("sessionAlert");
  box.className = "alert-banner";
}

// ---- Devices (read-only list for the dropdown; falls back to a typed id) ----
async function loadDevices() {
  const input = document.getElementById("deviceIdInput");
  if (!input) return;
  try {
    const res = await apiRequest("/api/devices");
    if (res.detail) return;
    allDevices = Array.isArray(res) ? res : (res.devices || res.data || []);
    if (!allDevices.length) return;
    const sel = document.createElement("select");
    sel.id = "deviceIdInput";
    sel.required = true;
    sel.innerHTML = allDevices.map((v) =>
      `<option value="${escapeHtml(v.device_id ?? v.id)}">${escapeHtml(v.device_code || "Device")} - ${escapeHtml(v.location || "no location")}</option>`
    ).join("");
    input.replaceWith(sel);
  } catch {}
}

// ---- Doctor: my TAs ----
async function loadMyTas() {
  const section = document.getElementById("myTas");
  if (!section) return;
  const res = await apiRequest(`/api/lecturers/${lecturerId}/tas`).catch((e) => ({ detail: e.message }));
  const body = document.getElementById("myTasBody");
  if (res.detail) {
    section.classList.add("hidden");
    return;
  }
  section.classList.remove("hidden");
  myTas = Array.isArray(res) ? res : (res.tas || res.data || []);
  document.getElementById("myTasCount").textContent = `${myTas.length} TA(s)`;
  body.innerHTML = myTas.length ? myTas.map((t) => {
    const id = t.ta_id ?? t.id;
    const rows = (t.assignments || []).map((a) => `
      <label class="picker-row" style="border:0;min-height:36px;display:flex;align-items:center;gap:8px;width:100%"><input type="checkbox" data-ta="${escapeHtml(id)}" data-course="${escapeHtml(a.course_id)}" ${a.can_start_sessions ? "checked" : ""}/>
      <span style="white-space:normal;flex:1;min-width:0;line-height:1.3">${escapeHtml(a.course_code || "Course #" + a.course_id)}: may start/end sessions</span></label>`).join("") || "None";
    const rowsWrap = `<div style="display:flex;flex-direction:column;gap:4px;flex:1;min-width:0;align-items:stretch">${rows}</div>`;
    return `<tr><td><strong>${escapeHtml(t.full_name)}</strong></td><td>${escapeHtml(t.email)}</td><td>${rowsWrap}</td></tr>`;
  }).join("") : `<tr><td colspan="3" style="text-align:center;color:#64748b;padding:24px">No teaching assistants are linked to you yet. The admin assigns them.</td></tr>`;
  if (window.labelTables) window.labelTables();
}

document.addEventListener("change", async (e) => {
  const cb = e.target.closest("input[data-ta]");
  if (!cb || IS_TA) return;
  const res = await apiRequest(`/api/lecturers/${lecturerId}/tas/${encodeURIComponent(cb.dataset.ta)}/permissions`, {
    method: "PUT",
    body: JSON.stringify({ course_id: Number(cb.dataset.course), can_start_sessions: cb.checked })
  });
  if (res.detail) {
    cb.checked = !cb.checked;
    showAlert("error", "Could not change TA permission: " + (typeof res.detail === "string" ? res.detail : "failed"));
  }
});

// ---- Manual attendance mark (doctor and TA; the server records who did it) ----
function openManualMark(studentId, name) {
  if (!currentReportSessionId || !studentId) return;
  const back = document.createElement("div");
  back.className = "modal-backdrop";
  back.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true"><h3>Manual mark: ${escapeHtml(name)}</h3>
    <p style="color:#64748b;font-size:.85rem;margin-bottom:12px">This is recorded as a manual mark by you (${IS_TA ? "TA" : "doctor"}) and shows in the report.</p>
    <div class="field" style="margin-bottom:12px"><label for="mmStatus">Status</label>
      <select id="mmStatus"><option value="present">Present</option><option value="late">Late</option><option value="excused">Excused</option></select></div>
    <div class="field"><label for="mmReason">Reason (required)</label><input id="mmReason" type="text" maxlength="200" /></div>
    <div id="mmAlert" class="alert-banner"></div>
    <div class="modal-actions"><button type="button" class="btn btn-outline" id="mmCancel">Cancel</button><button type="button" class="btn btn-primary" id="mmSave">Save mark</button></div></div>`;
  document.body.appendChild(back);
  back.querySelector("#mmCancel").onclick = () => back.remove();
  back.querySelector("#mmSave").onclick = async () => {
    const reason = back.querySelector("#mmReason").value.trim();
    const alertBox = back.querySelector("#mmAlert");
    if (!reason) { alertBox.className = "alert-banner error"; alertBox.textContent = "Please give a reason."; return; }
    const res = await apiRequest(`/api/sessions/${currentReportSessionId}/attendance/manual`, {
      method: "POST",
      body: JSON.stringify({ student_id: Number(studentId), status: back.querySelector("#mmStatus").value, reason })
    });
    if (res.detail) { alertBox.className = "alert-banner error"; alertBox.textContent = typeof res.detail === "string" ? res.detail : "Not allowed"; return; }
    back.remove();
    viewSessionReport(currentReportSessionId, document.getElementById("reportCourseName").textContent);
  };
}
