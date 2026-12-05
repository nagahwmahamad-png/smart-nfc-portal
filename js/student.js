// =========================================
// Student Portal (Connected to Live Backend)
// =========================================

let activeRecords = [];
let attendanceSummary = {};

const currentUser = protectPage(["student"]);

if (currentUser) {
  hydrateUserProfile(currentUser, "Student • Read-Only");
  setupSidebarNav();
  loadStudentPortal();
}

function setupSidebarNav() {
  document.documentElement.style.scrollBehavior = "smooth";
  const navLinks = document.querySelectorAll(".nav-item");
  navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.forEach((item) => item.classList.remove("active"));
      link.classList.add("active");
    });
  });
}

async function loadStudentPortal() {
  const coursesMeta = document.querySelector("#courses .section-header span");
  if (coursesMeta) coursesMeta.textContent = "Syncing with server...";

  try {
    const meData = await apiRequest("/api/me");
    const studentId = meData.student_id;

    const attendanceRes = await apiRequest(`/api/students/${studentId}/attendance`);

    const rolePill = document.getElementById("userRole");
    if (rolePill && attendanceRes.student_code) {
      rolePill.textContent = `Student ID: ${attendanceRes.student_code} • Read-Only`;
    }

    activeRecords = (attendanceRes.attendance || []).map(normalizeRecord);
    attendanceSummary = attendanceRes;

    renderDashboard(activeRecords);
  } catch (err) {
    document.getElementById("coursesGrid").innerHTML = `
      <div class="card" style="grid-column: 1 / -1; color: #991b1b; background: #fee2e2;">
        <strong>Connection Error:</strong> ${escapeHtml(err.message)}
      </div>
    `;
  }
}

function normalizeRecord(item) {
  const checkIn = item.check_in_time || item.check_in || item.checkin_time;
  const checkOut = item.check_out_time || item.check_out || item.checkout_time;
  const open = item.session_open === true || item.is_active === true || item.session_status === "open";
  const mark = item.mark ?? item.marks ?? null;
  return {
    date: formatDateOnly(item.session_date || item.date || item.started_at || item.created_at),
    course_id: item.course_id ?? null,
    course_code: item.course_code || "COURSE",
    course_name: item.course_name || item.course || "Academic Course",
    lecturer_name: item.lecturer_name || item.instructor || "Course Instructor",
    check_in: formatUtcTime(checkIn),
    check_out: formatUtcTime(checkOut),
    status: attState(item.status, { checkIn, checkOut, open }),
    mark: typeof mark === "number" ? mark : null,
    mark_manual: item.mark_source === "manual" || item.mark_manual === true
  };
}

function formatDateOnly(val) {
  if (!val) return "--";
  const d = parseUtcDate(val);
  if (d) return d.toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });
  return String(val).slice(0, 10);
}

// Percent = present / sessions held. Pending sessions (still open) are not held yet.
function pctOf(present, held) { return held > 0 ? Math.max(0, Math.min(100, (present / held) * 100)) : null; }

function summaryFor(rec) {
  const list = Array.isArray(attendanceSummary.courses) ? attendanceSummary.courses : [];
  return list.find((c) => (rec.course_id != null && c.course_id === rec.course_id) || (c.course_code && c.course_code === rec.course_code)) || null;
}

function marksBlock(sum) {
  if (!sum || (sum.attendance_marks_total === undefined && sum.extra_marks === undefined && sum.total === undefined)) {
    return `<p class="waiting-note">Marks are waiting on the backend.</p>`;
  }
  const extras = Array.isArray(sum.extra_marks) ? sum.extra_marks : [];
  const extraSum = extras.reduce((a, m) => a + (Number(m.value) || 0), 0);
  const extraRows = extras.map((m) => `<li>${escapeHtml(String(m.value))}${m.note ? ` <span class="muted">${escapeHtml(m.note)}</span>` : ""}</li>`).join("");
  return `<div class="marks-lines">
      <div class="marks-line"><span>Attendance marks</span><strong>${sum.attendance_marks_total ?? "\u2014"}</strong></div>
      <div class="marks-line marks-extra"><span>Extra marks (separate)</span><strong>${extras.length ? extraSum : "\u2014"}</strong></div>
      ${extraRows ? `<ul class="marks-extra-list">${extraRows}</ul>` : ""}
      <div class="marks-line marks-total"><span>Total</span><strong>${sum.total ?? "\u2014"}</strong></div>
    </div>`;
}

function renderDashboard(records) {
  const coursesMeta = document.querySelector("#courses .section-header span");

  const presentCount = records.filter((r) => r.status === "present").length;
  const incompleteCount = records.filter((r) => r.status === "incomplete").length;
  const absentCount = records.filter((r) => r.status === "absent").length;
  const pendingCount = records.filter((r) => r.status === "pending").length;
  const heldCount = presentCount + incompleteCount + absentCount;
  let overallPercent = pctOf(presentCount, heldCount);
  if (Object.prototype.hasOwnProperty.call(attendanceSummary, "overall_percentage")) {
    const v = attendanceSummary.overall_percentage;
    overallPercent = v === null ? null : Number(v);
  }

  document.getElementById("overallRingContainer").innerHTML = overallPercent === null
    ? `<div class="ring-na" style="width:130px;height:130px">No closed sessions yet</div>`
    : createCircularRing(overallPercent, 130);
  document.getElementById("kpiPresent").textContent = presentCount;
  document.getElementById("kpiIncomplete").textContent = incompleteCount;
  document.getElementById("kpiAbsent").textContent = absentCount;
  const pn = document.getElementById("pendingNote");
  if (pn) {
    pn.textContent = pendingCount > 0 ? `${pendingCount} pending (session still open)` : "No pending sessions";
    pn.classList.toggle("hidden", false);
  }

  const courseMap = {};
  records.forEach((rec) => {
    if (!courseMap[rec.course_name]) {
      courseMap[rec.course_name] = {
        code: rec.course_code,
        name: rec.course_name,
        instructor: rec.lecturer_name,
        rec,
        present: 0,
        held: 0,
        pending: 0
      };
    }
    const c = courseMap[rec.course_name];
    if (rec.status === "pending") c.pending += 1;
    else {
      c.held += 1;
      if (rec.status === "present") c.present += 1;
    }
  });

  const coursesList = Object.values(courseMap);
  const grid = document.getElementById("coursesGrid");

  if (coursesList.length === 0) {
    if (coursesMeta) coursesMeta.textContent = "Live Server Data \u2022 0 Sessions Logged Yet";
    grid.innerHTML = `
      <div class="card" style="grid-column: 1 / -1; text-align: center; padding: 36px 24px;">
        <h3 style="margin-bottom: 8px; color: #0f172a;">No Attendance Records Yet</h3>
        <p style="color: #64748b; font-size: 0.92rem; margin-bottom: 18px;">
          Connected live to the backend. Once an instructor starts a session and you tap your NFC card, your course circles will appear here automatically.
        </p>
      </div>
    `;
  } else {
    if (coursesMeta) {
      coursesMeta.textContent = `${coursesList.length} Active Course(s) \u2022 Live Synced`;
    }

    grid.innerHTML = coursesList.map((course) => {
      const sum = summaryFor(course.rec);
      let percent = pctOf(course.present, course.held);
      if (sum && Object.prototype.hasOwnProperty.call(sum, "percentage")) percent = sum.percentage === null ? null : Number(sum.percentage);
      const warning = percent !== null && percent < 75 ? `<span style="color:#ef4444;"> \u2022 Below 75%</span>` : "";
      const pend = course.pending ? `<span class="muted"> \u2022 ${course.pending} pending</span>` : "";
      const stats = course.held > 0
        ? `${course.present} / ${course.held} Lectures${warning}${pend}`
        : `No closed sessions yet${pend}`;
      return `
        <article class="card course-card course-card-tall">
          <div class="course-card-top">
            <div>
              <div class="course-code">${escapeHtml(course.code)}</div>
              <h3 class="course-title">${escapeHtml(course.name)}</h3>
              <p class="course-instructor">${escapeHtml(course.instructor)}</p>
              <div class="course-stats">${stats}</div>
            </div>
            ${percent === null ? `<div class="ring-na" style="width:86px;height:86px">\u2014</div>` : createCircularRing(percent, 86)}
          </div>
          ${marksBlock(sum)}
        </article>
      `;
    }).join("");
  }

  const lg = document.getElementById("attLegendHost");
  if (lg) lg.innerHTML = attLegend();
  populateFilter(coursesList);
  renderHistory(records, "all");
}

function populateFilter(coursesList) {
  const select = document.getElementById("courseFilter");
  select.innerHTML = `<option value="all">All Courses</option>`;

  coursesList.forEach((course) => {
    const option = document.createElement("option");
    option.value = course.name;
    option.textContent = course.name;
    select.appendChild(option);
  });

  select.onchange = (e) => renderHistory(activeRecords, e.target.value);
}

function renderHistory(records, selectedCourse) {
  const tbody = document.getElementById("historyBody");
  const rows = selectedCourse === "all"
    ? records
    : records.filter((r) => r.course_name === selectedCourse);

  if (rows.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align:center; color:#64748b; padding:24px;">
          No NFC scan history available yet.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = rows.map((row) => `
    <tr>
      <td>${escapeHtml(row.date)}</td>
      <td><strong>${escapeHtml(row.course_name)}</strong></td>
      <td>${escapeHtml(row.lecturer_name)}</td>
      <td><span class="time-chip">${escapeHtml(row.check_in)}</span></td>
      <td><span class="time-chip">${escapeHtml(row.check_out)}</span></td>
      <td>${getStatusBadge(row.status)}${row.mark !== null ? ` <span class="tag mark-tag">Mark: ${escapeHtml(String(row.mark))}${row.mark_manual ? " (manual)" : ""}</span>` : ""}</td>
    </tr>
  `).join("");
}