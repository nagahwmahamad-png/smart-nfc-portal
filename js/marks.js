// =========================================
// Doctor-only marks: per-course marks scheme, per-student session mark override,
// status correction, and separate extra (bonus) marks.
// Every route here may not exist on the backend yet. A 404/405/501 shows a short
// "waiting on the backend" line, never an empty box or an invented number.
// The server enforces ownership; the UI only ever lists the doctor's own courses.
// =========================================

const DEFAULT_SCHEME = { absent: 0, incomplete: 2, present: 5 };
let msSaved = null;       // last scheme loaded from the server (or null when unavailable)
let msAvailable = false;

function myCourseIds() {
  return lecturerCourses.map((c) => Number(c.course_id ?? c.id));
}

// ---------- marks scheme panel ----------
function initMarksPanel() {
  const section = document.getElementById("marksScheme");
  if (!section || lecturerCourses.length === 0) return;
  section.classList.remove("hidden");
  const sel = document.getElementById("msCourse");
  sel.innerHTML = lecturerCourses.map((c) => {
    const id = c.course_id ?? c.id;
    return `<option value="${escapeHtml(id)}">${escapeHtml(c.course_code || "CRS-" + id)} \u2014 ${escapeHtml(c.course_name || c.name || "Course")}</option>`;
  }).join("");
  sel.onchange = loadScheme;
  document.getElementById("msSave").onclick = saveScheme;
  document.getElementById("msRevert").onclick = () => fillScheme(msSaved || DEFAULT_SCHEME);
  document.getElementById("msDelete").onclick = deleteScheme;
  loadScheme();
}

function schemeCourseId() { return Number(document.getElementById("msCourse").value); }

function setMsStatus(html, kind) {
  const el = document.getElementById("msStatus");
  el.className = "ms-status" + (kind ? " " + kind : "");
  el.innerHTML = html;
}

function fillScheme(sc) {
  document.getElementById("msAbsent").value = sc.absent;
  document.getElementById("msIncomplete").value = sc.incomplete;
  document.getElementById("msPresent").value = sc.present;
}

function setMsEnabled(on) {
  ["msAbsent", "msIncomplete", "msPresent", "msSave", "msRevert", "msDelete"].forEach((id) => {
    document.getElementById(id).disabled = !on;
  });
}

function readScheme(res) {
  const o = res && (res.scheme || res.marks || res);
  if (!o) return null;
  const a = Number(o.absent), i = Number(o.incomplete), p = Number(o.present);
  if ([a, i, p].some((n) => !Number.isFinite(n)) || o.absent == null || o.incomplete == null || o.present == null) return null;
  return { absent: a, incomplete: i, present: p, custom: res.is_default === false || res.custom === true };
}

async function loadScheme() {
  const cid = schemeCourseId();
  if (!myCourseIds().includes(cid)) return;
  setMsStatus("Loading\u2026");
  setMsEnabled(false);
  let res;
  try { res = await apiRequest(`/api/courses/${cid}/marks-scheme`); }
  catch (e) { setMsStatus(escapeHtml(e.message), "error"); return; }
  if (isRouteMissing(res)) {
    msAvailable = false; msSaved = null;
    fillScheme(DEFAULT_SCHEME);
    setMsStatus(waitingNote("The marks scheme") + `<p class="muted">The numbers above are the planned defaults, not saved values.</p>`);
    return;
  }
  if (res.detail) { setMsStatus(escapeHtml(typeof res.detail === "string" ? res.detail : "Could not load the scheme."), "error"); return; }
  const sc = readScheme(res);
  msAvailable = true;
  msSaved = sc || DEFAULT_SCHEME;
  fillScheme(msSaved);
  setMsEnabled(true);
  setMsStatus(sc && sc.custom ? "Custom scheme for this course." : "Using the default scheme (0 / 2 / 5).");
}

function readSchemeInputs() {
  const v = (id) => document.getElementById(id).value.trim();
  const out = { absent: Number(v("msAbsent")), incomplete: Number(v("msIncomplete")), present: Number(v("msPresent")) };
  if (["msAbsent", "msIncomplete", "msPresent"].some((id) => v(id) === "") || Object.values(out).some((n) => !Number.isFinite(n))) return null;
  return out;
}

async function saveScheme() {
  const cid = schemeCourseId();
  if (!myCourseIds().includes(cid)) return;
  const body = readSchemeInputs();
  if (!body) { setMsStatus("Enter a number for absent, incomplete and present.", "error"); return; }
  setMsStatus("Saving\u2026");
  const res = await apiRequest(`/api/courses/${cid}/marks-scheme`, { method: "PUT", body: JSON.stringify(body) });
  if (isRouteMissing(res)) { setMsStatus(waitingNote("Saving the marks scheme")); return; }
  if (res.detail) { setMsStatus(escapeHtml(typeof res.detail === "string" ? res.detail : "Could not save."), "error"); return; }
  msSaved = readScheme(res) || body;
  fillScheme(msSaved);
  setMsStatus("Scheme saved for this course.", "ok");
}

async function deleteScheme() {
  const cid = schemeCourseId();
  if (!myCourseIds().includes(cid)) return;
  if (!confirm("Delete the custom scheme for this course? It goes back to 0 / 2 / 5.")) return;
  setMsStatus("Deleting\u2026");
  const res = await apiRequest(`/api/courses/${cid}/marks-scheme`, { method: "DELETE" });
  if (isRouteMissing(res)) { setMsStatus(waitingNote("Deleting the marks scheme")); return; }
  if (res.detail) { setMsStatus(escapeHtml(typeof res.detail === "string" ? res.detail : "Could not delete."), "error"); return; }
  msSaved = readScheme(res) || DEFAULT_SCHEME;
  fillScheme(msSaved);
  setMsStatus("Custom scheme deleted. Back to the defaults (0 / 2 / 5).", "ok");
}

// ---------- per-student dialog ----------
function openDialog(html) {
  const dlg = document.createElement("dialog");
  dlg.className = "modal-dialog";
  dlg.innerHTML = html;
  document.body.appendChild(dlg);
  dlg.addEventListener("close", () => dlg.remove());
  if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
  return dlg;
}

function say(box, html, kind) {
  box.className = "ms-status" + (kind ? " " + kind : "");
  box.innerHTML = html;
}
function errText(res, fallback) { return escapeHtml(typeof res.detail === "string" ? res.detail : fallback); }

async function openStudentMarksDialog(studentId, name, state) {
  const { sessionId, courseId, sessionOpen } = reportCtx;
  if (!sessionId || !studentId) return;
  const own = courseId != null && myCourseIds().includes(Number(courseId));
  if (!own) {
    openDialog(`<div class="modal-box"><h3>Marks: ${escapeHtml(name)}</h3><p class="muted">This session is not in one of your courses, so there is nothing to edit here.</p><div class="modal-actions"><button type="button" class="btn btn-primary" data-close>Close</button></div></div>`)
      .querySelector("[data-close]").onclick = (e) => e.target.closest("dialog").close();
    return;
  }
  const pending = sessionOpen || state === "pending";
  const dlg = openDialog(`<div class="modal-box marks-dialog">
    <h3>Marks: ${escapeHtml(name)}</h3>
    <p class="muted" style="margin-bottom:10px">Session #${escapeHtml(sessionId)} ${getStatusBadge(state)}</p>

    <fieldset class="md-sec"><legend>Attendance status</legend>
      ${pending ? `<p class="muted">The session is still open, so the status is pending and cannot be corrected yet.</p>` : `
      <div class="field"><label for="mdStatus">Correct the final status</label>
        <select id="mdStatus"><option value="present">Present</option><option value="incomplete">Incomplete</option><option value="absent">Absent</option></select></div>
      <div class="field"><label for="mdNote">Note (optional)</label><input id="mdNote" type="text" maxlength="200" /></div>
      <button type="button" class="btn btn-outline btn-sm" id="mdSaveStatus">Save status</button>`}
      <div id="mdStatusMsg" class="ms-status" role="status"></div>
    </fieldset>

    <fieldset class="md-sec"><legend>Mark for this session</legend>
      ${pending ? `<p class="muted">Pending sessions have no mark.</p>` : `
      <p class="muted" style="margin-bottom:8px">A manual mark replaces the automatic one for this student in this session. It stays until you remove it.</p>
      <div class="field"><label for="mdMark">Manual mark</label><input id="mdMark" type="number" step="any" /></div>
      <div class="actions-row"><button type="button" class="btn btn-outline btn-sm" id="mdSaveMark">Save manual mark</button>
      <button type="button" class="btn btn-outline btn-sm" id="mdDelMark">Remove manual mark</button></div>`}
      <div id="mdMarkMsg" class="ms-status" role="status"></div>
    </fieldset>

    <fieldset class="md-sec"><legend>Extra marks (bonus), separate from attendance</legend>
      <div id="mdExtra"><p class="muted">Loading\u2026</p></div>
      <div class="field"><label for="mdXVal">Value (can be negative)</label><input id="mdXVal" type="number" step="any" /></div>
      <div class="field"><label for="mdXNote">Note</label><input id="mdXNote" type="text" maxlength="200" /></div>
      <div class="actions-row"><button type="button" class="btn btn-outline btn-sm" id="mdXSave">Add extra mark</button>
      <button type="button" class="btn btn-outline btn-sm hidden" id="mdXCancel">Cancel edit</button></div>
      <div id="mdXMsg" class="ms-status" role="status"></div>
    </fieldset>

    <div class="modal-actions"><button type="button" class="btn btn-primary" data-close>Done</button></div>
  </div>`);

  const $ = (id) => dlg.querySelector("#" + id);
  dlg.querySelector("[data-close]").onclick = () => dlg.close();
  const base = `/api/sessions/${sessionId}/attendance/${encodeURIComponent(studentId)}`;
  const refresh = () => viewSessionReport(sessionId, document.getElementById("reportCourseName").textContent);

  if (!pending) {
    $("mdSaveStatus").onclick = async () => {
      const box = $("mdStatusMsg"); say(box, "Saving\u2026");
      const res = await apiRequest(base, { method: "PATCH", body: JSON.stringify({ status: $("mdStatus").value, note: $("mdNote").value.trim() || undefined }) });
      if (isRouteMissing(res)) return say(box, waitingNote("Status correction"));
      if (res.detail) return say(box, errText(res, "Could not save."), "error");
      say(box, "Status saved.", "ok"); refresh();
    };
    $("mdSaveMark").onclick = async () => {
      const box = $("mdMarkMsg"); const raw = $("mdMark").value.trim(); const n = Number(raw);
      if (raw === "" || !Number.isFinite(n)) return say(box, "Enter a number.", "error");
      say(box, "Saving\u2026");
      const res = await apiRequest(base + "/mark", { method: "PUT", body: JSON.stringify({ mark: n }) });
      if (isRouteMissing(res)) return say(box, waitingNote("Manual marks"));
      if (res.detail) return say(box, errText(res, "Could not save."), "error");
      say(box, "Manual mark saved.", "ok"); refresh();
    };
    $("mdDelMark").onclick = async () => {
      const box = $("mdMarkMsg"); say(box, "Removing\u2026");
      const res = await apiRequest(base + "/mark", { method: "DELETE" });
      if (isRouteMissing(res)) return say(box, waitingNote("Manual marks"));
      if (res.detail) return say(box, errText(res, "Could not remove."), "error");
      $("mdMark").value = ""; say(box, "Manual mark removed. The automatic mark applies again.", "ok"); refresh();
    };
  }

  // extra marks
  let editId = null;
  const resetForm = () => { editId = null; $("mdXVal").value = ""; $("mdXNote").value = ""; $("mdXSave").textContent = "Add extra mark"; $("mdXCancel").classList.add("hidden"); };
  $("mdXCancel").onclick = resetForm;
  async function loadExtras() {
    const box = $("mdExtra");
    const res = await apiRequest(`/api/students/${encodeURIComponent(studentId)}/attendance`);
    if (isRouteMissing(res) || res.detail) {
      box.innerHTML = isRouteMissing(res) ? waitingNote("Extra marks") : `<p class="ms-status error">${errText(res, "Could not load extra marks.")}</p>`;
      return;
    }
    const sum = (Array.isArray(res.courses) ? res.courses : []).find((c) => Number(c.course_id) === Number(courseId));
    if (!sum || (sum.extra_marks === undefined && sum.attendance_marks_total === undefined && sum.total === undefined)) {
      box.innerHTML = waitingNote("Marks totals");
      return;
    }
    const extras = Array.isArray(sum.extra_marks) ? sum.extra_marks : [];
    const extraSum = extras.reduce((a, m) => a + (Number(m.value) || 0), 0);
    box.innerHTML = `
      <div class="marks-lines">
        <div class="marks-line"><span>Attendance marks total</span><strong>${escapeHtml(sum.attendance_marks_total ?? "\u2014")}</strong></div>
        <div class="marks-line marks-extra"><span>Extra marks (own line)</span><strong>${extras.length ? escapeHtml(extraSum) : "\u2014"}</strong></div>
        <div class="marks-line marks-total"><span>Total (from server)</span><strong>${escapeHtml(sum.total ?? "\u2014")}</strong></div>
      </div>
      ${extras.length ? `<ul class="extra-list">${extras.map((m) => {
        const id = m.mark_id ?? m.id;
        return `<li><div><strong>${escapeHtml(m.value)}</strong> ${m.note ? `<span class="muted">${escapeHtml(m.note)}</span>` : ""}
          <div class="muted small">${escapeHtml(m.created_by_name || m.created_by || "")} ${escapeHtml(m.created_at ? formatUtcTime(m.created_at) : "")}</div></div>
          <div class="actions-row"><button type="button" class="btn btn-outline btn-sm" data-x-edit="${escapeHtml(id)}" data-v="${escapeHtml(m.value)}" data-n="${escapeHtml(m.note || "")}">Edit</button>
          <button type="button" class="btn btn-outline btn-sm" data-x-del="${escapeHtml(id)}">Delete</button></div></li>`;
      }).join("")}</ul>` : `<p class="muted">No extra marks yet.</p>`}`;
    box.querySelectorAll("[data-x-edit]").forEach((b) => b.onclick = () => {
      editId = b.dataset.xEdit; $("mdXVal").value = b.dataset.v; $("mdXNote").value = b.dataset.n;
      $("mdXSave").textContent = "Save change"; $("mdXCancel").classList.remove("hidden"); $("mdXVal").focus();
    });
    box.querySelectorAll("[data-x-del]").forEach((b) => b.onclick = async () => {
      if (!confirm("Delete this extra mark?")) return;
      const out = $("mdXMsg"); say(out, "Deleting\u2026");
      const r = await apiRequest(`/api/marks/${encodeURIComponent(b.dataset.xDel)}`, { method: "DELETE" });
      if (isRouteMissing(r)) return say(out, waitingNote("Deleting an extra mark"));
      if (r.detail) return say(out, errText(r, "Could not delete."), "error");
      say(out, "Extra mark deleted.", "ok"); resetForm(); loadExtras();
    });
  }
  $("mdXSave").onclick = async () => {
    const out = $("mdXMsg"); const raw = $("mdXVal").value.trim(); const n = Number(raw);
    if (raw === "" || !Number.isFinite(n)) return say(out, "Enter a number (negative is allowed for a correction).", "error");
    const note = $("mdXNote").value.trim();
    say(out, "Saving\u2026");
    const res = editId
      ? await apiRequest(`/api/marks/${encodeURIComponent(editId)}`, { method: "PATCH", body: JSON.stringify({ value: n, note }) })
      : await apiRequest(`/api/courses/${courseId}/students/${encodeURIComponent(studentId)}/marks`, { method: "POST", body: JSON.stringify({ value: n, note }) });
    if (isRouteMissing(res)) return say(out, waitingNote("Extra marks"));
    if (res.detail) return say(out, errText(res, "Could not save."), "error");
    say(out, editId ? "Extra mark updated." : "Extra mark added.", "ok"); resetForm(); loadExtras();
  };
  loadExtras();
}
