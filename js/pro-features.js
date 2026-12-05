// =========================================================================
// Smart NFC Portal — Pro Interactive Suite (Dark Mode, Ctrl+K, Live Chart)
// Standalone layer: zero edits required to backend or core portal logic
// =========================================================================

(function () {
  "use strict";

  const THEME_KEY = "nfc_portal_theme";
  const SOUND_KEY = "nfc_portal_sound";
  let audioCtx = null;
  let lastChartSignature = "";

  // -----------------------------------------------------------------------
  // 1. Subtle Synthesized UI Sound Engine (Web Audio API — Zero MP3 files)
  // -----------------------------------------------------------------------
  function isSoundEnabled() {
    return localStorage.getItem(SOUND_KEY) !== "off";
  }

  function playTone(freq = 560, duration = 0.09, type = "sine", gainVal = 0.15) {
    if (!isSoundEnabled()) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === "suspended") audioCtx.resume();

      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.15, now + duration);

      gain.gain.setValueAtTime(0.001, now);
     gain.gain.linearRampToValueAtTime(0.35, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch (_) {
      // Ignore autoplay restrictions silently
    }
  }
  // -----------------------------------------------------------------------
  // 2. Inject Scoped Styles (Dark Mode + Command Palette + Live Chart)
  // -----------------------------------------------------------------------
  function injectProStyles() {
    if (document.getElementById("nfc-pro-styles")) return;
    const style = document.createElement("style");
    style.id = "nfc-pro-styles";
    style.textContent = `
      /* Smooth page entrance */
      @keyframes proPageFadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      body {
        animation: proPageFadeIn 0.28s ease-out;
        transition: background-color 0.3s ease, color 0.3s ease;
      }

      /* Sidebar Control Dock (Search + Theme + Sound) */
      .pro-dock {
        margin: 10px 12px 6px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .pro-cmd-trigger {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 9px 12px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(30, 41, 59, 0.7);
        color: #cbd5e1;
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.2s ease;
      }

      .pro-cmd-trigger:hover {
        border-color: rgba(56, 189, 248, 0.55);
        color: #ffffff;
        background: rgba(30, 41, 59, 0.95);
        transform: translateY(-1px);
      }

      .pro-kbd {
        font-family: monospace;
        font-size: 11px;
        padding: 2px 6px;
        border-radius: 5px;
        background: rgba(15, 23, 42, 0.85);
        border: 1px solid rgba(148, 163, 184, 0.28);
        color: #38bdf8;
      }

      .pro-dock-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }

      .pro-mini-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 8px 10px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.2);
        background: rgba(30, 41, 59, 0.55);
        color: #cbd5e1;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.2s ease;
      }

      .pro-mini-btn:hover {
        border-color: rgba(56, 189, 248, 0.5);
        color: #fff;
        background: rgba(37, 99, 235, 0.25);
      }

      .pro-mini-btn.active {
        border-color: rgba(56, 189, 248, 0.55);
        color: #38bdf8;
        background: rgba(56, 189, 248, 0.12);
      }

      /* Floating Theme Button for Login Page */
      .pro-login-theme-btn {
        position: fixed;
        top: 18px;
        right: 20px;
        z-index: 9990;
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 8px 14px;
        border-radius: 999px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: rgba(255, 255, 255, 0.88);
        backdrop-filter: blur(10px);
        color: #0f172a;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 6px 16px rgba(15, 23, 42, 0.1);
        transition: all 0.2s ease;
      }

      .pro-login-theme-btn:hover {
        transform: translateY(-1px);
        border-color: #2563eb;
      }

      /* =======================================================
         Command Palette Modal (Ctrl + K)
         ======================================================= */
      #pro-cmd-backdrop {
        position: fixed;
        inset: 0;
        z-index: 100000;
        background: rgba(2, 6, 23, 0.65);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        display: none;
        align-items: flex-start;
        justify-content: center;
        padding-top: 12vh;
      }

      #pro-cmd-backdrop.open {
        display: flex;
        animation: proPageFadeIn 0.18s ease-out;
      }

      .pro-cmd-modal {
        width: 92%;
        max-width: 520px;
        border-radius: 16px;
        background: #0f172a;
        border: 1px solid rgba(56, 189, 248, 0.32);
        box-shadow: 0 28px 60px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.05);
        overflow: hidden;
        color: #f8fafc;
        animation: proCmdPop 0.22s cubic-bezier(0.22, 1, 0.36, 1);
      }

      @keyframes proCmdPop {
        from { opacity: 0; transform: translateY(-14px) scale(0.96); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      .pro-cmd-input-wrap {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 14px 16px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.18);
      }

      .pro-cmd-input {
        width: 100%;
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        color: #f8fafc !important;
        font-size: 15px;
        outline: none;
      }

      .pro-cmd-input::placeholder {
        color: #64748b;
      }

      .pro-cmd-list {
        max-height: 320px;
        overflow-y: auto;
        padding: 8px;
      }

      .pro-cmd-item {
        width: 100%;
        text-align: left;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 12px;
        border-radius: 10px;
        border: none;
        background: transparent;
        color: #cbd5e1;
        font-size: 13.5px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.14s ease, color 0.14s ease;
      }

      .pro-cmd-item:hover,
      .pro-cmd-item.selected {
        background: rgba(37, 99, 235, 0.26);
        color: #ffffff;
      }

      .pro-cmd-tag {
        font-size: 11px;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.14);
        color: #94a3b8;
      }

      .pro-cmd-footer {
        display: flex;
        justify-content: space-between;
        padding: 9px 16px;
        font-size: 11px;
        color: #64748b;
        border-top: 1px solid rgba(148, 163, 184, 0.14);
        background: rgba(2, 6, 23, 0.4);
      }

      /* =======================================================
         Auto Live Visual Status Distribution Bar
         ======================================================= */
      .pro-chart-box {
        margin: 0 0 18px;
        padding: 16px 18px;
        border-radius: 14px;
        background: linear-gradient(135deg, #ffffff 0%, #f8fafc 100%);
        border: 1px solid rgba(148, 163, 184, 0.25);
        box-shadow: 0 4px 16px rgba(15, 23, 42, 0.04);
      }

      .pro-chart-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 12px;
      }

      .pro-chart-title {
        font-size: 13px;
        font-weight: 700;
        color: #0f172a;
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .pro-chart-pill {
        font-size: 11px;
        font-weight: 700;
        padding: 3px 9px;
        border-radius: 999px;
        background: rgba(37, 99, 235, 0.1);
        color: #2563eb;
      }

      .pro-bar-track {
        position: relative;
        height: 14px;
        width: 100%;
        border-radius: 999px;
        background: #e2e8f0;
        overflow: hidden;
        display: flex;
      }

      .pro-bar-seg {
        height: 100%;
        width: 0%;
        transition: width 0.9s cubic-bezier(0.22, 1, 0.36, 1);
      }

      .pro-bar-seg.present { background: linear-gradient(90deg, #10b981, #34d399); }
      .pro-bar-seg.late { background: linear-gradient(90deg, #3b82f6, #60a5fa); }
      .pro-bar-seg.incomplete { background: linear-gradient(90deg, #f59e0b, #fbbf24); }
      .pro-bar-seg.absent { background: linear-gradient(90deg, #ef4444, #f87171); }

      .pro-threshold-line {
        position: absolute;
        left: 75%;
        top: 0;
        bottom: 0;
        width: 2px;
        background: rgba(15, 23, 42, 0.55);
        z-index: 2;
      }

      .pro-chart-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 14px;
        margin-top: 11px;
        font-size: 12px;
        color: #475569;
      }

      .pro-legend-item {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-weight: 600;
      }

      .pro-legend-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
      }

      /* =======================================================
         Smart Cyber-Navy Dark Mode Theme
         ======================================================= */
      html.nfc-dark-mode body {
        background-color: #0b1120 !important;
        color: #e2e8f0 !important;
      }

      html.nfc-dark-mode .main-content,
      html.nfc-dark-mode main {
        background-color: #0b1120 !important;
        color: #e2e8f0 !important;
      }

      html.nfc-dark-mode .card,
      html.nfc-dark-mode .course-card,
      html.nfc-dark-mode .pro-chart-box {
        background: #131c31 !important;
        border-color: rgba(148, 163, 184, 0.16) !important;
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.32) !important;
        color: #e2e8f0 !important;
      }

      html.nfc-dark-mode h1,
      html.nfc-dark-mode h2,
      html.nfc-dark-mode h3,
      html.nfc-dark-mode h4,
      html.nfc-dark-mode strong,
      html.nfc-dark-mode .pro-chart-title {
        color: #f8fafc !important;
      }

      html.nfc-dark-mode p,
      html.nfc-dark-mode label,
      html.nfc-dark-mode .pro-chart-legend {
        color: #94a3b8 !important;
      }

      html.nfc-dark-mode table,
      html.nfc-dark-mode thead,
      html.nfc-dark-mode th,
      html.nfc-dark-mode td {
        border-color: rgba(148, 163, 184, 0.14) !important;
      }

      html.nfc-dark-mode thead,
      html.nfc-dark-mode th {
        background: rgba(15, 23, 42, 0.65) !important;
        color: #94a3b8 !important;
      }

      html.nfc-dark-mode td {
        color: #e2e8f0 !important;
      }

      html.nfc-dark-mode tbody tr:hover {
        background-color: rgba(56, 189, 248, 0.08) !important;
      }

      html.nfc-dark-mode input,
      html.nfc-dark-mode select,
      html.nfc-dark-mode textarea {
        background-color: #0f172a !important;
        border-color: rgba(148, 163, 184, 0.25) !important;
        color: #f8fafc !important;
      }

      html.nfc-dark-mode .time-chip {
        background-color: #0f172a !important;
        border-color: rgba(148, 163, 184, 0.22) !important;
        color: #cbd5e1 !important;
      }

      html.nfc-dark-mode .btn-outline {
        background-color: rgba(30, 41, 59, 0.7) !important;
        border-color: rgba(148, 163, 184, 0.28) !important;
        color: #e2e8f0 !important;
      }

      html.nfc-dark-mode .pro-bar-track {
        background: #1e293b !important;
      }

      html.nfc-dark-mode .pro-threshold-line {
        background: rgba(248, 250, 252, 0.75) !important;
      }

      html.nfc-dark-mode svg circle:first-of-type {
        stroke: rgba(148, 163, 184, 0.2) !important;
      }

      /* Login page right-panel dark mode support */
      html.nfc-dark-mode .login-right,
      html.nfc-dark-mode .auth-right,
      html.nfc-dark-mode .fx-login-glow {
        background-color: #131c31 !important;
        border-color: rgba(56, 189, 248, 0.2) !important;
      }

     html.nfc-dark-mode .pro-login-theme-btn {
        background: rgba(15, 23, 42, 0.85);
        color: #f8fafc;
        border-color: rgba(56, 189, 248, 0.35);
      }

      /* Fix dark mode contrast for rings, course stats & light pills */
      html.nfc-dark-mode .ring-wrapper,
      html.nfc-dark-mode .ring-wrapper *,
      html.nfc-dark-mode .course-card div,
      html.nfc-dark-mode .course-card span:not([style*="color"]) {
        color: #f8fafc !important;
      }

      html.nfc-dark-mode .badge,
      html.nfc-dark-mode [class*="badge"]:not(.badge-live),
      html.nfc-dark-mode [class*="pill"],
      html.nfc-dark-mode [class*="threshold"],
      html.nfc-dark-mode .card [style*="background"] {
        background-color: rgba(30, 58, 138, 0.45) !important;
        border: 1px solid rgba(56, 189, 248, 0.3) !important;
        color: #93c5fd !important;
      }
    `;
    document.head.appendChild(style);
  }

  // -----------------------------------------------------------------------
  // 3. Smart Theme Controller (Dark / Light Persistence)
  // -----------------------------------------------------------------------
  function applyTheme(mode) {
    const isDark = mode === "dark";
    document.documentElement.classList.toggle("nfc-dark-mode", isDark);
    localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");

    const sidebarBtn = document.getElementById("proThemeBtn");
    if (sidebarBtn) {
      sidebarBtn.innerHTML = isDark ? "☀ Light" : "☾ Dark";
      sidebarBtn.classList.toggle("active", isDark);
    }

    const loginBtn = document.getElementById("proLoginThemeBtn");
    if (loginBtn) {
      loginBtn.innerHTML = isDark ? "☀ Light Mode" : "☾ Dark Mode";
    }
  }

  function toggleTheme() {
    const next = document.documentElement.classList.contains("nfc-dark-mode") ? "light" : "dark";
    applyTheme(next);
    playTone(next === "dark" ? 420 : 620, 0.07, "sine", 0.03);
  }

  function toggleSound() {
    const currentlyOn = isSoundEnabled();
    localStorage.setItem(SOUND_KEY, currentlyOn ? "off" : "on");
    const btn = document.getElementById("proSoundBtn");
    if (btn) {
      btn.innerHTML = currentlyOn ? "🔇 Muted" : "🔊 Sound";
      btn.classList.toggle("active", !currentlyOn);
    }
    if (!currentlyOn) playTone(660, 0.08, "triangle", 0.035);
  }

  // -----------------------------------------------------------------------
  // 4. Sidebar Control Dock & Login Theme Pill
  // -----------------------------------------------------------------------
  function mountControls() {
    const firstNav = document.querySelector(".nav-item");

    if (firstNav && firstNav.parentElement && !document.querySelector(".pro-dock")) {
      const dock = document.createElement("div");
      dock.className = "pro-dock";
      dock.dataset.fxIgnore = "true";
      dock.dataset.proIgnore = "true";

      const isDark = document.documentElement.classList.contains("nfc-dark-mode");
      const soundOn = isSoundEnabled();

      dock.innerHTML = `
        <button type="button" class="pro-cmd-trigger" id="proOpenCmdBtn">
          <span>Quick Actions</span>
          <span class="pro-kbd">Ctrl K</span>
        </button>
        <div class="pro-dock-row">
          <button type="button" class="pro-mini-btn ${isDark ? "active" : ""}" id="proThemeBtn">
            ${isDark ? "☀ Light" : "☾ Dark"}
          </button>
          <button type="button" class="pro-mini-btn ${soundOn ? "active" : ""}" id="proSoundBtn">
            ${soundOn ? "🔊 Sound" : "🔇 Muted"}
          </button>
        </div>
      `;

      (firstNav.closest("nav, ul.nav-menu, .sidebar-nav") || firstNav.parentElement).insertAdjacentElement("beforebegin", dock);

      dock.querySelector("#proOpenCmdBtn").addEventListener("click", openCommandPalette);
      dock.querySelector("#proThemeBtn").addEventListener("click", toggleTheme);
      dock.querySelector("#proSoundBtn").addEventListener("click", toggleSound);
    } else if (!firstNav && !document.getElementById("proLoginThemeBtn")) {
      // Login page floating theme toggle
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "proLoginThemeBtn";
      btn.className = "pro-login-theme-btn";
      btn.dataset.fxIgnore = "true";
      btn.dataset.proIgnore = "true";
      const isDark = document.documentElement.classList.contains("nfc-dark-mode");
      btn.innerHTML = isDark ? "☀ Light Mode" : "☾ Dark Mode";
      btn.addEventListener("click", toggleTheme);
      document.body.appendChild(btn);
    }
  }

  // -----------------------------------------------------------------------
  // 5. Command Palette (Ctrl + K) — Dynamically adapts to Student/Doctor/Admin
  // -----------------------------------------------------------------------
  let cmdSelectedIndex = 0;
  let currentCommands = [];

  function gatherCommands() {
    const list = [];

    document.querySelectorAll(".nav-item").forEach((nav) => {
      const label = nav.textContent.trim();
      if (!label) return;
      list.push({
        label: `Go to: ${label}`,
        tag: "Navigate",
        run: () => nav.click()
      });
    });

    list.push({
      label: "Toggle Dark / Light Theme",
      tag: "Display",
      run: toggleTheme
    });

    list.push({
      label: "Toggle UI Sound Effects",
      tag: "Audio",
      run: toggleSound
    });

    list.push({
      label: "Print / Save Report as PDF",
      tag: "Export",
      run: () => window.print()
    });

    list.push({
      label: "Reload Live Server Data",
      tag: "Sync",
      run: () => window.location.reload()
    });

    const signOutBtn = Array.from(document.querySelectorAll("button")).find((b) =>
      /sign out|logout/i.test(b.textContent)
    );
    if (signOutBtn) {
      list.push({
        label: "Sign Out of Portal",
        tag: "Session",
        run: () => signOutBtn.click()
      });
    }

    return list;
  }

  function renderCommandList(query = "") {
    const listEl = document.getElementById("proCmdList");
    if (!listEl) return;

    const q = query.trim().toLowerCase();
    currentCommands = gatherCommands().filter((c) => c.label.toLowerCase().includes(q));
    cmdSelectedIndex = Math.min(cmdSelectedIndex, Math.max(0, currentCommands.length - 1));

    if (currentCommands.length === 0) {
      listEl.innerHTML = `<div style="padding:18px;text-align:center;color:#64748b;font-size:13px;">No matching command found</div>`;
      return;
    }

    listEl.innerHTML = currentCommands
      .map(
        (cmd, idx) => `
        <button type="button" class="pro-cmd-item ${idx === cmdSelectedIndex ? "selected" : ""}" data-cmd-idx="${idx}">
          <span>${escapeCmdText(cmd.label)}</span>
          <span class="pro-cmd-tag">${escapeCmdText(cmd.tag)}</span>
        </button>`
      )
      .join("");

    listEl.querySelectorAll(".pro-cmd-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.cmdIdx, 10);
        executeCommand(idx);
      });
    });
  }

  function escapeCmdText(v) {
    return String(v === null || v === undefined ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function executeCommand(idx) {
    const cmd = currentCommands[idx];
    if (!cmd) return;
    closeCommandPalette();
    playTone(680, 0.06, "sine", 0.03);
    cmd.run();
  }

  function openCommandPalette() {
    let backdrop = document.getElementById("pro-cmd-backdrop");
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.id = "pro-cmd-backdrop";
      backdrop.dataset.fxIgnore = "true";
      backdrop.dataset.proIgnore = "true";
      backdrop.innerHTML = `
        <div class="pro-cmd-modal" role="dialog" aria-modal="true">
          <div class="pro-cmd-input-wrap">
            <span style="color:#38bdf8;font-size:15px;">⌘</span>
            <input type="text" class="pro-cmd-input" id="proCmdInput" placeholder="Jump to section, toggle Dark Mode, print PDF..." autocomplete="off" />
            <span class="pro-kbd">ESC</span>
          </div>
          <div class="pro-cmd-list" id="proCmdList"></div>
          <div class="pro-cmd-footer">
            <span>↑↓ Navigate • ↵ Select</span>
            <span>Smart NFC Command Center</span>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeCommandPalette();
      });

      const input = backdrop.querySelector("#proCmdInput");
      input.addEventListener("input", () => {
        cmdSelectedIndex = 0;
        renderCommandList(input.value);
      });

      input.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          cmdSelectedIndex = (cmdSelectedIndex + 1) % Math.max(1, currentCommands.length);
          renderCommandList(input.value);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          cmdSelectedIndex =
            (cmdSelectedIndex - 1 + Math.max(1, currentCommands.length)) %
            Math.max(1, currentCommands.length);
          renderCommandList(input.value);
        } else if (e.key === "Enter") {
          e.preventDefault();
          executeCommand(cmdSelectedIndex);
        } else if (e.key === "Escape") {
          closeCommandPalette();
        }
      });
    }

    backdrop.classList.add("open");
    cmdSelectedIndex = 0;
    const input = backdrop.querySelector("#proCmdInput");
    input.value = "";
    renderCommandList("");
    setTimeout(() => input.focus(), 20);
    playTone(520, 0.05, "sine", 0.025);
  }

  function closeCommandPalette() {
    const backdrop = document.getElementById("pro-cmd-backdrop");
    if (backdrop) backdrop.classList.remove("open");
  }

  function initGlobalShortcuts() {
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const backdrop = document.getElementById("pro-cmd-backdrop");
        if (backdrop && backdrop.classList.contains("open")) {
          closeCommandPalette();
        } else {
          openCommandPalette();
        }
      } else if (e.key === "Escape") {
        closeCommandPalette();
      }
    });

    // Subtle click feedback on sidebar nav & buttons
    document.addEventListener("click", (e) => {
      if (e.target.closest(".nav-item")) {
        playTone(580, 0.045, "sine", 0.022);
      } else if (e.target.closest(".btn-primary, button[type='submit']")) {
        playTone(640, 0.06, "triangle", 0.028);
      }
    });
  }

  // -----------------------------------------------------------------------
  // 6. Auto Live Attendance Distribution Chart (Reads Real Table Data)
  // -----------------------------------------------------------------------
  function syncLiveStatusChart() {
    const tables = Array.from(document.querySelectorAll("table"));
    const statusTable = tables.find((tbl) => {
      if (tbl.offsetParent === null) return false; // skip hidden tabs
      const headers = Array.from(tbl.querySelectorAll("th")).map((h) => h.textContent.trim().toLowerCase());
      return headers.includes("status") && (headers.includes("check-in") || headers.includes("student") || headers.includes("course"));
    });

    if (!statusTable) return;

    const rows = Array.from(statusTable.querySelectorAll("tbody tr"));
    let present = 0, late = 0, incomplete = 0, absent = 0;

    rows.forEach((tr) => {
      const text = tr.textContent.toLowerCase();
      if (/\bpresent\b/.test(text)) present++;
      else if (/\blate\b/.test(text)) late++;
      else if (/\bincomplete\b/.test(text)) incomplete++;
      else if (/\babsent\b/.test(text)) absent++;
    });

    const total = present + late + incomplete + absent;
    if (total === 0) return;

    const signature = `${present}-${late}-${incomplete}-${absent}-${total}`;
    const hostCard = statusTable.closest(".card") || statusTable.parentElement;
    let box = hostCard.querySelector(".pro-chart-box");

    if (box && lastChartSignature === signature) return;
    lastChartSignature = signature;

    const pPct = Math.round((present / total) * 100);
    const lPct = Math.round((late / total) * 100);
    const iPct = Math.round((incomplete / total) * 100);
    const aPct = Math.max(0, 100 - pPct - lPct - iPct);
    const verifiedRate = Math.round(((present + late) / total) * 100);

    if (!box) {
      box = document.createElement("div");
      box.className = "pro-chart-box";
      box.dataset.fxIgnore = "true";
      box.dataset.proIgnore = "true";
      statusTable.parentElement.insertBefore(box, statusTable);
    }

    box.innerHTML = `
      <div class="pro-chart-top">
        <div class="pro-chart-title">
          <span>Live Attendance Distribution</span>
          <span class="pro-chart-pill">${verifiedRate}% Verified • ${total} Records</span>
        </div>
        <span style="font-size:11px;color:#64748b;font-weight:600;">75% Policy Marker</span>
      </div>
      <div class="pro-bar-track" title="Verified: ${verifiedRate}% | 75% Minimum Policy Line">
        <div class="pro-bar-seg present" style="width:0%"></div>
        <div class="pro-bar-seg late" style="width:0%"></div>
        <div class="pro-bar-seg incomplete" style="width:0%"></div>
        <div class="pro-bar-seg absent" style="width:0%"></div>
        <div class="pro-threshold-line"></div>
      </div>
      <div class="pro-chart-legend">
        <span class="pro-legend-item"><span class="pro-legend-dot" style="background:#10b981"></span>Present: ${present} (${pPct}%)</span>
        ${late > 0 ? `<span class="pro-legend-item"><span class="pro-legend-dot" style="background:#3b82f6"></span>Late: ${late} (${lPct}%)</span>` : ""}
        <span class="pro-legend-item"><span class="pro-legend-dot" style="background:#f59e0b"></span>Incomplete: ${incomplete} (${iPct}%)</span>
        <span class="pro-legend-item"><span class="pro-legend-dot" style="background:#ef4444"></span>Absent: ${absent} (${aPct}%)</span>
      </div>
    `;

    // Trigger smooth bar sweep right after paint
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const segP = box.querySelector(".pro-bar-seg.present");
        const segL = box.querySelector(".pro-bar-seg.late");
        const segI = box.querySelector(".pro-bar-seg.incomplete");
        const segA = box.querySelector(".pro-bar-seg.absent");
        if (segP) segP.style.width = `${pPct}%`;
        if (segL) segL.style.width = `${lPct}%`;
        if (segI) segI.style.width = `${iPct}%`;
        if (segA) segA.style.width = `${aPct}%`;
      });
    });
  }

  // -----------------------------------------------------------------------
  // Boot
  // -----------------------------------------------------------------------
  function bootProSuite() {
    injectProStyles();

    // Restore saved theme immediately
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme === "dark") {
      document.documentElement.classList.add("nfc-dark-mode");
    }

    mountControls();
    initGlobalShortcuts();
    syncLiveStatusChart();

    let scheduled = false;
    const observer = new MutationObserver((mutations) => {
      const relevant = mutations.some((m) => {
        const node = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        return node && !node.closest("[data-pro-ignore]");
      });
      if (!relevant || scheduled) return;

      scheduled = true;
      requestAnimationFrame(() => {
        syncLiveStatusChart();
        scheduled = false;
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootProSuite);
  } else {
    bootProSuite();
  }
})();