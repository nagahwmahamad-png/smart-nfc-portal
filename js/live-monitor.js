// =========================================================================
// Smart NFC Portal — Live Attendance Monitor (Standalone & Safe)
// Auto-activates when a lecture session is open. Uses silent Smart Polling.
// =========================================================================
(function () {
  "use strict";

  const POLL_INTERVAL_MS = 4000;

  let activeSession = null;
  let allRows = [];
  let seenScannedKeys = new Set();
  let isFirstFetch = true;
  let activeTab = "checked"; // "checked" | "missing"
  let searchQuery = "";
  let isPaused = false;
  let pollTimer = null;
  let isFetching = false;
  let lastRenderKey = "";

  function esc(val) {
    if (typeof escapeHtml === "function") return escapeHtml(val);
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toMillis(ts) {
    if (!ts) return 0;
    if (typeof parseUtcDate === "function") {
      const d = parseUtcDate(ts);
      return d && !isNaN(d.getTime()) ? d.getTime() : 0;
    }
    const d = new Date(ts);
    return isNaN(d.getTime()) ? 0 : d.getTime();
  }

  function fmtTime(ts) {
    if (!ts) return "--:--";
    if (typeof formatUtcTime === "function") return formatUtcTime(ts);
    const d = new Date(ts);
    return isNaN(d.getTime()) ? String(ts) : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  function silentApiGet(path) {
    window.__NFC_SILENT_FETCH = true;
    const promise = apiRequest(path);
    window.__NFC_SILENT_FETCH = false;
    return promise;
  }

  function injectStyles() {
    if (document.getElementById("lm-styles")) return;
    const style = document.createElement("style");
    style.id = "lm-styles";
    style.textContent = `
      .lm-section { margin-bottom: 32px; }
      .lm-card {
        background: var(--surface, #ffffff);
        border: 1px solid var(--border, #e2e8f0);
        border-radius: 14px;
        padding: 18px 20px;
        box-shadow: 0 4px 18px rgba(15, 23, 42, 0.06);
      }
      .lm-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 14px;
      }
      .lm-title-wrap { display: flex; align-items: center; gap: 10px; }
      .lm-dot {
        width: 10px; height: 10px; border-radius: 50%;
        background: #10b981;
        box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7);
        animation: lmPulse 1.8s infinite;
      }
      .lm-dot.paused { background: #f59e0b; animation: none; box-shadow: none; }
      @keyframes lmPulse {
        0% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.65); }
        70% { box-shadow: 0 0 0 9px rgba(16, 185, 129, 0); }
        100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
      }
      .lm-title { margin: 0; font-size: 1.05rem; font-weight: 700; }
      .lm-sub { font-size: 0.82rem; color: #64748b; margin-top: 2px; }
      .lm-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .lm-counter {
        font-size: 0.85rem; font-weight: 700;
        padding: 5px 12px; border-radius: 999px;
        background: rgba(16, 185, 129, 0.14); color: #059669;
        border: 1px solid rgba(16, 185, 129, 0.35);
      }
      .lm-toolbar {
        display: flex; flex-wrap: wrap; gap: 10px;
        align-items: center; justify-content: space-between;
        margin-bottom: 12px;
      }
      .lm-tabs { display: flex; gap: 8px; }
      .lm-tab {
        border: 1px solid #cbd5e1; background: transparent; color: inherit;
        padding: 6px 12px; border-radius: 8px; font-size: 0.85rem;
        font-weight: 600; cursor: pointer; transition: 0.15s ease;
      }
      .lm-tab.active {
        background: #2563eb; border-color: #2563eb; color: #ffffff;
      }
      .lm-search {
        padding: 7px 12px; border-radius: 8px;
        border: 1px solid #cbd5e1; background: transparent; color: inherit;
        font-size: 0.85rem; min-width: 210px;
      }
      .lm-list {
        max-height: 310px; overflow-y: auto;
        border: 1px solid #e2e8f0; border-radius: 10px;
      }
      .lm-row {
        display: flex; align-items: center; justify-content: space-between;
        gap: 12px; padding: 10px 14px;
        border-bottom: 1px solid #e2e8f0;
        font-size: 0.88rem;
      }
      .lm-row:last-child { border-bottom: none; }
      .lm-row.lm-new { animation: lmFlash 2.2s ease; }
      @keyframes lmFlash {
        0% { background: rgba(16, 185, 129, 0.28); }
        100% { background: transparent; }
      }
      .lm-student { display: flex; flex-direction: column; min-width: 0; }
      .lm-name { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .lm-code { font-size: 0.78rem; color: #64748b; font-family: monospace; }
      .lm-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
      .lm-time {
        font-family: monospace; font-size: 0.8rem; white-space: nowrap;
        padding: 3px 8px; border-radius: 6px;
        background: rgba(148, 163, 184, 0.16);
      }
      .lm-pill {
        font-size: 0.75rem; font-weight: 700; padding: 3px 9px;
        border-radius: 999px; white-space: nowrap;
      }
      .lm-pill.in { background: rgba(59, 130, 246, 0.16); color: #2563eb; }
      .lm-pill.done { background: rgba(16, 185, 129, 0.16); color: #059669; }
      .lm-pill.pending { background: rgba(148, 163, 184, 0.18); color: #64748b; }
      .lm-empty { padding: 24px; text-align: center; color: #64748b; font-size: 0.88rem; }

      /* Dark Mode Compatibility */
      [data-theme="dark"] .lm-card, body.dark-mode .lm-card {
        background: #111c33; border-color: #1e293b; color: #f1f5f9;
      }
      [data-theme="dark"] .lm-list, body.dark-mode .lm-list,
      [data-theme="dark"] .lm-row, body.dark-mode .lm-row,
      [data-theme="dark"] .lm-tab, body.dark-mode .lm-tab,
      [data-theme="dark"] .lm-search, body.dark-mode .lm-search {
        border-color: #24324a;
      }
      [data-theme="dark"] .lm-sub, body.dark-mode .lm-sub,
      [data-theme="dark"] .lm-code, body.dark-mode .lm-code { color: #94a3b8; }
      [data-theme="dark"] .lm-counter, body.dark-mode .lm-counter { color: #34d399; }
      [data-theme="dark"] .lm-pill.in, body.dark-mode .lm-pill.in { color: #60a5fa; }
      [data-theme="dark"] .lm-pill.done, body.dark-mode .lm-pill.done { color: #34d399; }
      [data-theme="dark"] .lm-pill.pending, body.dark-mode .lm-pill.pending { color: #cbd5e1; }
    `;
    document.head.appendChild(style);
  }

  function mountUI() {
    if (document.getElementById("liveMonitorSection")) return;
    const anchor = document.getElementById("sessionControl");
    if (!anchor) return;

    const section = document.createElement("section");
    section.id = "liveMonitorSection";
    section.className = "lm-section hidden";
    section.innerHTML = `
      <div class="lm-card">
        <div class="lm-header">
          <div class="lm-title-wrap">
            <span id="lmDot" class="lm-dot"></span>
            <div>
              <h3 id="lmTitle" class="lm-title">Live Attendance Feed</h3>
              <div id="lmSub" class="lm-sub">Waiting for scans...</div>
            </div>
          </div>
          <div class="lm-meta">
            <span id="lmCounter" class="lm-counter">0 / 0 Checked In</span>
            <button type="button" id="lmPauseBtn" class="btn btn-outline btn-sm">Pause</button>
          </div>
        </div>
        <div class="lm-toolbar">
          <div class="lm-tabs">
            <button type="button" id="lmTabChecked" class="lm-tab active">Checked In (0)</button>
            <button type="button" id="lmTabMissing" class="lm-tab">Not Scanned Yet (0)</button>
          </div>
          <input type="search" id="lmSearch" class="lm-search" placeholder="Search by name or ID..." />
        </div>
        <div id="lmList" class="lm-list">
          <div class="lm-empty">Listening for NFC card scans...</div>
        </div>
      </div>
    `;

    anchor.insertAdjacentElement("afterend", section);

    document.getElementById("lmTabChecked").addEventListener("click", () => {
      activeTab = "checked";
      lastRenderKey = "";
      renderList([]);
    });

    document.getElementById("lmTabMissing").addEventListener("click", () => {
      activeTab = "missing";
      lastRenderKey = "";
      renderList([]);
    });

    document.getElementById("lmSearch").addEventListener("input", (e) => {
      searchQuery = e.target.value.trim().toLowerCase();
      lastRenderKey = "";
      renderList([]);
    });

    document.getElementById("lmPauseBtn").addEventListener("click", () => {
      isPaused = !isPaused;
      updatePauseUI();
      if (isPaused) {
        stopPolling();
      } else if (activeSession) {
        fetchLiveReport();
      }
    });
  }

  function updatePauseUI() {
    const btn = document.getElementById("lmPauseBtn");
    const dot = document.getElementById("lmDot");
    if (!btn || !dot) return;
    btn.textContent = isPaused ? "Resume" : "Pause";
    dot.classList.toggle("paused", isPaused);
  }

  function normalizeRow(r) {
    const code = String(r.student_code ?? r.code ?? r.university_id ?? r.student_id ?? r.id ?? "");
    const name = String(r.student_name || r.full_name || r.name || "Unknown Student");
    const checkIn = r.check_in_time || r.check_in || r.checkin_time || null;
    const checkOut = r.check_out_time || r.check_out || r.checkout_time || null;
    const lastScanMs = Math.max(toMillis(checkIn), toMillis(checkOut));
    return { key: code || name, code, name, checkIn, checkOut, lastScanMs };
  }

  function renderList(newlyScannedKeys) {
    const listEl = document.getElementById("lmList");
    const counterEl = document.getElementById("lmCounter");
    const tabChecked = document.getElementById("lmTabChecked");
    const tabMissing = document.getElementById("lmTabMissing");
    if (!listEl) return;

    const checked = allRows
      .filter((r) => r.checkIn || r.checkOut)
      .sort((a, b) => b.lastScanMs - a.lastScanMs);
    const missing = allRows
      .filter((r) => !r.checkIn && !r.checkOut)
      .sort((a, b) => a.name.localeCompare(b.name));

    counterEl.textContent = `${checked.length} / ${allRows.length} Checked In`;
    tabChecked.textContent = `Checked In (${checked.length})`;
    tabMissing.textContent = `Not Scanned Yet (${missing.length})`;
    tabChecked.classList.toggle("active", activeTab === "checked");
    tabMissing.classList.toggle("active", activeTab === "missing");

    const source = activeTab === "checked" ? checked : missing;
    const filtered = searchQuery
      ? source.filter((r) => r.name.toLowerCase().includes(searchQuery) || r.code.toLowerCase().includes(searchQuery))
      : source;

    const renderKey = `${activeTab}|${searchQuery}|` + filtered.map((r) => `${r.key}:${r.checkIn}:${r.checkOut}`).join(",");
    if (renderKey === lastRenderKey && newlyScannedKeys.length === 0) return;
    lastRenderKey = renderKey;

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="lm-empty">${
        searchQuery
          ? "No matching student found."
          : activeTab === "checked"
          ? "No students have tapped their NFC card yet."
          : "All enrolled students have scanned in."
      }</div>`;
      return;
    }

    const newSet = new Set(newlyScannedKeys);
    listEl.innerHTML = filtered
      .map((r) => {
        const isNew = activeTab === "checked" && newSet.has(r.key);
        let rightHtml = `<span class="lm-pill pending">Not Scanned</span>`;
        if (r.checkIn && r.checkOut) {
          rightHtml = `
            <span class="lm-time">In: ${esc(fmtTime(r.checkIn))}</span>
            <span class="lm-time">Out: ${esc(fmtTime(r.checkOut))}</span>
            <span class="lm-pill done">Completed</span>
          `;
        } else if (r.checkIn || r.checkOut) {
          rightHtml = `
            <span class="lm-time">${esc(fmtTime(r.checkIn || r.checkOut))}</span>
            <span class="lm-pill in">Checked In</span>
          `;
        }
        return `
          <div class="lm-row${isNew ? " lm-new" : ""}">
            <div class="lm-student">
              <span class="lm-name">${esc(r.name)}</span>
              <span class="lm-code">${esc(r.code)}</span>
            </div>
            <div class="lm-right">${rightHtml}</div>
          </div>
        `;
      })
      .join("");
  }

  function stopPolling() {
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  }

  function scheduleNextPoll() {
    stopPolling();
    if (!activeSession || isPaused || document.hidden) return;
    pollTimer = setTimeout(fetchLiveReport, POLL_INTERVAL_MS);
  }

  async function fetchLiveReport() {
    if (!activeSession || isPaused || document.hidden || isFetching) return;
    const reqSessionId = activeSession.id;
    isFetching = true;

    try {
      const res = await silentApiGet(`/api/sessions/${reqSessionId}/report`);
      if (!activeSession || activeSession.id !== reqSessionId) return; // Session changed/ended mid-request

      const rawList = Array.isArray(res)
        ? res
        : res?.records || res?.attendance || res?.students || res?.data || [];

      allRows = rawList.map(normalizeRow);

      const newlyScanned = [];
      for (const r of allRows) {
        if (r.checkIn || r.checkOut) {
          if (!isFirstFetch && !seenScannedKeys.has(r.key)) {
            newlyScanned.push(r.key);
          }
          seenScannedKeys.add(r.key);
        }
      }
      isFirstFetch = false;

      if (newlyScanned.length > 0 && typeof playTone === "function") {
        try { playTone("success"); } catch (_) {}
      }

      const subEl = document.getElementById("lmSub");
      if (subEl) {
        subEl.textContent = `Auto-syncing every ${POLL_INTERVAL_MS / 1000}s • Last update: ${new Date().toLocaleTimeString()}`;
      }

      renderList(newlyScanned);
    } catch (_) {
      const subEl = document.getElementById("lmSub");
      if (subEl) subEl.textContent = "Sync interrupted — retrying automatically...";
    } finally {
      isFetching = false;
      scheduleNextPoll();
    }
  }

  function detectOpenSession() {
    if (typeof allLecturerSessions === "undefined" || !Array.isArray(allLecturerSessions)) {
      return null;
    }
    const openSessions = allLecturerSessions.filter((s) =>
      typeof isSessionActive === "function"
        ? isSessionActive(s)
        : !s.ended_at && !s.end_time && String(s.status || "").toLowerCase() !== "ended"
    );
    if (openSessions.length === 0) return null;
    openSessions.sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
    return openSessions[0];
  }

  function syncActiveSession() {
    mountUI();
    const section = document.getElementById("liveMonitorSection");
    if (!section) return;

    const found = detectOpenSession();

    if (!found) {
      activeSession = null;
      allRows = [];
      seenScannedKeys.clear();
      lastRenderKey = "";
      stopPolling();
      section.classList.add("hidden");
      return;
    }

    const isDifferentSession = !activeSession || activeSession.id !== found.id;
    activeSession = found;
    section.classList.remove("hidden");

    const courseName =
      found.course_name ||
      (typeof findCourseName === "function" ? findCourseName(found.course_id) : `Course #${found.course_id || ""}`);
    const titleEl = document.getElementById("lmTitle");
    if (titleEl) titleEl.textContent = `Live Attendance Feed — Session #${found.id} (${courseName})`;

    if (isDifferentSession) {
      allRows = [];
      seenScannedKeys.clear();
      isFirstFetch = true;
      lastRenderKey = "";
      isPaused = false;
      updatePauseUI();
      stopPolling();
      fetchLiveReport();
    }
  }

  function boot() {
    if (!document.getElementById("sessionControl")) return;
    injectStyles();
    mountUI();

    // Watch the sessions table so any Start/End/Refresh updates the live monitor automatically
    const historyEl = document.getElementById("sessionsHistory");
    if (historyEl) {
      const obs = new MutationObserver(() => syncActiveSession());
      obs.observe(historyEl, { childList: true, subtree: true });
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopPolling();
      } else if (activeSession && !isPaused) {
        fetchLiveReport();
      }
    });

    // Initial sync check after dashboard finishes loading sessions
    syncActiveSession();
    setTimeout(syncActiveSession, 1200);
    setTimeout(syncActiveSession, 3000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
