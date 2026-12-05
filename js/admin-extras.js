// Admin extras: edit dialogs, duplicate pre-checks, bulk enrollment, teaching assistants.
// Endpoint contract (backend owner must match):
//   PATCH /api/admin/{students|lecturers|courses|devices}/{id}
//   GET   /api/admin/courses/{id}/students            -> [{student_id,...}]
//   POST  /api/admin/enroll/bulk {course_id, student_ids[]} -> {added[], already_enrolled[], invalid[]}
//   GET   /api/admin/tas ; POST /api/admin/tas ; PATCH /api/admin/tas/{id}
//   PUT   /api/admin/tas/{id}/assignments {assignments:[{course_id, doctor_id, can_start_sessions}]}
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = escapeHtml;
  let allTas = [];
  let enrolledIds = new Set();
  let picked = new Set();

  const SCHEMAS = {
    students: { title: "Edit student", list: () => allStudents, idKey: "student_id", fields: [
      ["full_name", "Full name", "text", true], ["email", "University email", "email", true],
      ["student_code", "Student code", "text", true], ["rfid_uid", "NFC / RFID card UID", "text", false],
      ["password", "New password (leave empty to keep)", "password", false]] },
    lecturers: { title: "Edit doctor", list: () => allLecturers, idKey: "lecturer_id", fields: [
      ["full_name", "Full name", "text", true], ["email", "University email", "email", true],
      ["department", "Department", "text", false], ["password", "New password (leave empty to keep)", "password", false]] },
    courses: { title: "Edit course", list: () => allCourses, idKey: "course_id", fields: [
      ["course_code", "Course code", "text", true], ["course_name", "Course name", "text", true]] },
    devices: { title: "Edit NFC device", list: () => allDevices, idKey: "device_id", fields: [
      ["device_code", "Device code", "text", true], ["location", "Location", "text", false],
      ["api_key", "New API key (leave empty to keep)", "password", false]] },
    tas: { title: "Edit teaching assistant", list: () => allTas, idKey: "ta_id", fields: [
      ["full_name", "Full name", "text", true], ["email", "University email", "email", true],
      ["password", "New password (leave empty to keep)", "password", false]] }
  };

  function norm(v) { return String(v ?? "").trim().toLowerCase(); }
  function err(res) { return typeof extractError === "function" ? extractError(res.detail) : String(res.detail); }
  function rowId(kind, r) { return r[SCHEMAS[kind].idKey] ?? r.id; }

  // ---- generic modal ----
  function openModal(html) {
    const back = document.createElement("div");
    back.className = "modal-backdrop";
    back.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(back);
    back.addEventListener("mousedown", (e) => { if (e.target === back) back.remove(); });
    return back;
  }

  function openEdit(kind, id) {
    const sc = SCHEMAS[kind];
    const rec = sc.list().find((r) => String(rowId(kind, r)) === String(id));
    if (!rec) return;
    const fields = sc.fields.map(([k, label, type, req]) => `
      <div class="field" style="margin-bottom:12px"><label for="ed_${k}">${esc(label)}</label>
      <input id="ed_${k}" type="${type}" ${req ? "required" : ""} autocomplete="${type === "password" ? "new-password" : "off"}"
        value="${type === "password" ? "" : esc(rec[k] ?? "")}" /></div>`).join("");
    const m = openModal(`<h3>${esc(sc.title)}</h3><form id="editForm">${fields}
      <div id="editAlert" class="alert-banner"></div>
      <div class="modal-actions"><button type="button" class="btn btn-outline" id="editCancel">Cancel</button>
      <button type="submit" class="btn btn-primary">Save changes</button></div></form>`);
    m.querySelector("#editCancel").onclick = () => m.remove();
    m.querySelector("#editForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = {}; const alertBox = m.querySelector("#editAlert");
      sc.fields.forEach(([k, , type]) => {
        const v = m.querySelector("#ed_" + k).value.trim();
        if (type === "password") { if (v) body[k] = m.querySelector("#ed_" + k).value; }
        else if (v !== String(rec[k] ?? "")) body[k] = v;
      });
      if (!Object.keys(body).length) { alertBox.className = "alert-banner error"; alertBox.textContent = "Nothing was changed."; return; }
      const dup = findDuplicate(kind, body, id);
      if (dup) { alertBox.className = "alert-banner error"; alertBox.textContent = dup; return; }
      const btn = e.target.querySelector('button[type="submit"]'); btn.disabled = true;
      try {
        const res = await apiRequest(`/api/admin/${kind}/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) });
        if (res.detail) { alertBox.className = "alert-banner error"; alertBox.textContent = err(res); btn.disabled = false; return; }
        m.remove();
        if (kind === "tas") await loadTas(); else await loadAllAdminData();
      } catch (ex) { alertBox.className = "alert-banner error"; alertBox.textContent = ex.message; btn.disabled = false; }
    });
  }

  // ---- duplicate pre-checks (the API must repeat these and return 409) ----
  const UNIQUE = {
    students: ["email", "student_code", "rfid_uid"], lecturers: ["email"],
    courses: ["course_code"], devices: ["device_code"], tas: ["email"]
  };
  const LABEL = { email: "email", student_code: "student code", rfid_uid: "card UID", course_code: "course code", device_code: "device code" };
  function findDuplicate(kind, body, selfId) {
    const pools = kind === "students" || kind === "lecturers" || kind === "tas"
      ? [["students", allStudents], ["doctors", allLecturers], ["TAs", allTas]] : [[kind, SCHEMAS[kind].list()]];
    for (const key of UNIQUE[kind]) {
      if (!body[key]) continue;
      for (const [name, list] of pools) {
        const k = name === "students" ? "students" : name === "doctors" ? "lecturers" : name === "TAs" ? "tas" : kind;
        const hit = list.find((r) => norm(r[key]) === norm(body[key]) && !(k === kind && String(rowId(k, r)) === String(selfId)));
        if (hit) return `This ${LABEL[key]} is already registered${name !== kind ? " (" + name + ")" : ""}. Nothing was added.`;
      }
    }
    return "";
  }
  function guardForm(formId, kind, getBody, alertId) {
    const f = $(formId); if (!f) return;
    f.addEventListener("submit", (e) => {
      const dup = findDuplicate(kind, getBody(), null);
      if (dup) { e.preventDefault(); e.stopImmediatePropagation(); const a = $(alertId); a.className = "alert-banner error"; a.textContent = dup; }
    }, true);
  }
  guardForm("addStudentForm", "students", () => ({ email: $("stEmail").value, student_code: $("stCode").value, rfid_uid: $("stRfid").value }), "studentAlert");
  guardForm("addLecturerForm", "lecturers", () => ({ email: $("lecEmail").value }), "lecturerAlert");
  guardForm("addCourseForm", "courses", () => ({ course_code: $("crsCode").value }), "courseAlert");
  guardForm("addDeviceForm", "devices", () => ({ device_code: $("devCode").value }), "deviceAlert");
  guardForm("addTaForm", "tas", () => ({ email: $("taEmail").value }), "taAlert");

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-edit]");
    if (b) openEdit(b.dataset.edit, b.dataset.id);
    const a = e.target.closest("[data-ta-assign]");
    if (a) openAssignments(a.dataset.taAssign);
  });

  // ---- bulk enrollment ----
  async function loadEnrolled() {
    const cid = $("enrollCourseSelect").value; enrolledIds = new Set(); picked = new Set();
    if (cid) {
      try {
        const res = await apiRequest(`/api/admin/courses/${encodeURIComponent(cid)}/students`);
        const list = Array.isArray(res) ? res : (res.students || res.data || []);
        list.forEach((s) => enrolledIds.add(String(s.student_id ?? s.id)));
      } catch {}
    }
    renderPicker();
  }
  function shown() {
    const q = norm($("enrollSearch").value);
    return allStudents.filter((s) => !q || norm(s.full_name).includes(q) || norm(s.student_code).includes(q));
  }
  function renderPicker() {
    const box = $("enrollPicker"); if (!box) return;
    const list = shown();
    box.innerHTML = list.length ? list.map((s) => {
      const id = String(s.student_id ?? s.id), done = enrolledIds.has(id);
      return `<label class="picker-row ${done ? "disabled" : ""}"><input type="checkbox" data-sid="${esc(id)}" ${done ? "disabled checked" : ""} ${picked.has(id) ? "checked" : ""}/>
        <span><strong>${esc(s.student_code)}</strong> ${esc(s.full_name)}${done ? ' <span class="tag">already enrolled</span>' : ""}</span></label>`;
    }).join("") : '<div style="padding:16px;color:#64748b">No matching students.</div>';
    $("enrollCount").textContent = `${picked.size} selected`;
  }
  function setupEnroll() {
    if (!$("enrollPicker")) return;
    $("enrollPicker").addEventListener("change", (e) => {
      const id = e.target.dataset.sid; if (!id) return;
      e.target.checked ? picked.add(id) : picked.delete(id);
      $("enrollCount").textContent = `${picked.size} selected`;
    });
    $("enrollSearch").addEventListener("input", renderPicker);
    $("enrollCourseSelect").addEventListener("change", loadEnrolled);
    $("enrollSelectVisible").onclick = () => { shown().forEach((s) => { const id = String(s.student_id ?? s.id); if (!enrolledIds.has(id)) picked.add(id); }); renderPicker(); };
    $("enrollClear").onclick = () => { picked.clear(); renderPicker(); };
    $("enrollSubmit").onclick = submitEnroll;
  }
  async function submitEnroll() {
    const box = $("enrollAlert"), cid = Number($("enrollCourseSelect").value), ids = Array.from(picked).map(Number);
    if (!cid) { box.className = "alert-banner error"; box.textContent = "Pick a course first."; return; }
    if (!ids.length) { box.className = "alert-banner error"; box.textContent = "Select at least one student."; return; }
    const btn = $("enrollSubmit"); btn.disabled = true; btn.textContent = "Enrolling...";
    try {
      let res = await apiRequest("/api/admin/enroll/bulk", { method: "POST", body: JSON.stringify({ course_id: cid, student_ids: ids }) });
      let msg;
      if (res.detail && /not found|method not allowed/i.test(String(res.detail))) {
        // Fallback until the bulk route exists: one request per student, with a result per row.
        let ok = 0, fail = 0;
        for (const sid of ids) {
          const r = await apiRequest("/api/admin/enroll", { method: "POST", body: JSON.stringify({ student_id: sid, course_id: cid }) });
          r.detail ? fail++ : ok++;
        }
        msg = `${ok} enrolled, ${fail} failed or already enrolled.`;
      } else if (res.detail) {
        box.className = "alert-banner error"; box.textContent = err(res); return;
      } else {
        const n = (a) => (Array.isArray(a) ? a.length : Number(a) || 0);
        msg = `${n(res.added)} enrolled, ${n(res.already_enrolled)} already enrolled, ${n(res.invalid)} invalid.`;
      }
      box.className = "alert-banner success"; box.textContent = msg;
      await loadEnrolled();
    } catch (ex) { box.className = "alert-banner error"; box.textContent = ex.message; }
    finally { btn.disabled = false; btn.textContent = "Enroll selected students"; }
  }

  // ---- teaching assistants ----
  async function loadTas() {
    const body = $("tasBody"); if (!body) return;
    const r = await apiRequest("/api/admin/tas").catch((e) => ({ detail: e.message }));
    if (r.detail) {
      allTas = [];
      body.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:24px;color:#991b1b">Teaching assistants are not available yet (${esc(err(r))}).</td></tr>`;
      $("taMeta").textContent = ""; return;
    }
    allTas = Array.isArray(r) ? r : (r.tas || r.data || []);
    $("taMeta").textContent = `${allTas.length} TA(s)`;
    body.innerHTML = allTas.length ? allTas.map((t) => {
      const id = t.ta_id ?? t.id;
      const tags = (t.assignments || []).map((a) => `<span class="tag">${esc(a.course_code || "Course #" + a.course_id)} / ${esc(a.doctor_name || "Doctor #" + a.doctor_id)}</span>`).join("") || '<span style="color:#64748b">None</span>';
      return `<tr><td>#${esc(id)}</td><td><strong>${esc(t.full_name)}</strong></td><td>${esc(t.email)}</td><td>${tags}</td>
        <td><div class="actions-row"><button type="button" class="btn btn-outline btn-sm" data-edit="tas" data-id="${esc(id)}">Edit</button>
        <button type="button" class="btn btn-primary btn-sm" data-ta-assign="${esc(id)}">Assignments</button></div></td></tr>`;
    }).join("") : '<tr><td colspan="5" style="text-align:center;padding:24px;color:#64748b">No teaching assistants yet.</td></tr>';
    if (window.labelTables) window.labelTables();
  }
  function openAssignments(taId) {
    const ta = allTas.find((t) => String(t.ta_id ?? t.id) === String(taId)); if (!ta) return;
    const rows = (ta.assignments || []).map((a) => ({ course_id: a.course_id, doctor_id: a.doctor_id, can_start_sessions: !!a.can_start_sessions }));
    const copts = allCourses.map((c) => `<option value="${esc(c.course_id ?? c.id)}">${esc(c.course_code)} ${esc(c.course_name)}</option>`).join("");
    const dopts = allLecturers.map((l) => `<option value="${esc(l.lecturer_id ?? l.id)}">${esc(l.full_name)}</option>`).join("");
    const m = openModal(`<h3>Assignments for ${esc(ta.full_name)}</h3>
      <p style="color:#64748b;font-size:.85rem;margin-bottom:10px">Each row links this TA to one doctor in one course. Add as many rows as needed.</p>
      <div id="asRows"></div>
      <div class="picker-toolbar"><select id="asCourse" class="select-input">${copts}</select><select id="asDoctor" class="select-input">${dopts}</select>
      <button type="button" class="btn btn-outline btn-sm" id="asAdd">Add</button></div>
      <div id="asAlert" class="alert-banner"></div>
      <div class="modal-actions"><button type="button" class="btn btn-outline" id="asCancel">Cancel</button><button type="button" class="btn btn-primary" id="asSave">Save assignments</button></div>`);
    const draw = () => {
      m.querySelector("#asRows").innerHTML = rows.length ? rows.map((r, i) => {
        const c = allCourses.find((x) => String(x.course_id ?? x.id) === String(r.course_id)), d = allLecturers.find((x) => String(x.lecturer_id ?? x.id) === String(r.doctor_id));
        return `<div class="picker-row"><span style="flex:1">${esc(c ? c.course_code : "Course #" + r.course_id)} with ${esc(d ? d.full_name : "Doctor #" + r.doctor_id)}</span>
          <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-as-start="${i}" ${r.can_start_sessions ? "checked" : ""}/> can start sessions</label>
          <button type="button" class="btn btn-outline btn-sm" data-as-del="${i}">Remove</button></div>`;
      }).join("") : '<div style="color:#64748b;padding:8px 0">No assignments.</div>';
    };
    draw();
    m.addEventListener("click", (e) => { const d = e.target.closest("[data-as-del]"); if (d) { rows.splice(Number(d.dataset.asDel), 1); draw(); } });
    m.addEventListener("change", (e) => { if (e.target.dataset.asStart !== undefined) rows[Number(e.target.dataset.asStart)].can_start_sessions = e.target.checked; });
    m.querySelector("#asAdd").onclick = () => {
      const r = { course_id: Number(m.querySelector("#asCourse").value), doctor_id: Number(m.querySelector("#asDoctor").value), can_start_sessions: false };
      if (!r.course_id || !r.doctor_id) return;
      if (rows.some((x) => x.course_id === r.course_id && x.doctor_id === r.doctor_id)) { const a = m.querySelector("#asAlert"); a.className = "alert-banner error"; a.textContent = "That assignment already exists."; return; }
      rows.push(r); draw();
    };
    m.querySelector("#asCancel").onclick = () => m.remove();
    m.querySelector("#asSave").onclick = async () => {
      const a = m.querySelector("#asAlert");
      const res = await apiRequest(`/api/admin/tas/${encodeURIComponent(taId)}/assignments`, { method: "PUT", body: JSON.stringify({ assignments: rows }) });
      if (res.detail) { a.className = "alert-banner error"; a.textContent = err(res); return; }
      m.remove(); loadTas();
    };
  }
  const taForm = $("addTaForm");
  if (taForm) taForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const box = $("taAlert");
    const res = await apiRequest("/api/admin/tas", { method: "POST", body: JSON.stringify({ full_name: $("taName").value.trim(), email: $("taEmail").value.trim(), password: $("taPassword").value }) });
    if (res.detail) { box.className = "alert-banner error"; box.textContent = err(res); return; }
    box.className = "alert-banner success"; box.textContent = "Teaching assistant added."; taForm.reset(); loadTas();
  });

  window.adminExtrasRefresh = function () { renderPicker(); loadEnrolled(); loadTas(); if (window.labelTables) window.labelTables(); };
  setupEnroll();
})();
