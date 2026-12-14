// =====================================================================
// Smart NFC Portal — Dynamic Visual Suite v2.0 (Standalone & Safe)
// Pure UI layer: does not modify app business logic or API payloads
// =====================================================================

(function () {
  "use strict";

  const animatedCards = new WeakSet();
  const animatingCounters = new WeakSet();
  const lastAlertMap = new WeakMap();

  function injectStyles() {
    if (document.getElementById("nfc-fx-v2-styles")) return;
    const style = document.createElement("style");
    style.id = "nfc-fx-v2-styles";
    style.textContent = `
      /* 1. Top Laser API Progress Bar */
      #fx-top-loader {
        position: fixed;
        top: 0;
        left: 0;
        height: 3px;
        width: 0%;
        z-index: 99999;
        pointer-events: none;
        background: linear-gradient(90deg, #2563eb, #38bdf8, #10b981);
        box-shadow: 0 0 12px rgba(56, 189, 248, 0.85);
        opacity: 0;
        transition: width 0.35s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s ease;
      }

      /* 2. Login Card Animated Neon Top Accent */
      .fx-login-glow {
        position: relative;
        overflow: hidden;
      }

      .fx-login-glow::before {
        content: "";
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 4px;
        background: linear-gradient(90deg, #1d4ed8, #38bdf8, #10b981, #38bdf8, #1d4ed8);
        background-size: 250% 100%;
        animation: fxGradientSlide 3.5s linear infinite;
      }

      @keyframes fxGradientSlide {
        0% { background-position: 0% 50%; }
        100% { background-position: 250% 50%; }
      }

      /* 3. Primary Button Light Sheen Sweep */
      .btn-primary,
      button[type="submit"] {
        position: relative;
        overflow: hidden;
      }

      .btn-primary::after,
      button[type="submit"]::after {
        content: "";
        position: absolute;
        top: 0;
        left: -120%;
        width: 60%;
        height: 100%;
        background: linear-gradient(120deg, transparent, rgba(255, 255, 255, 0.28), transparent);
        transform: skewX(-22deg);
        pointer-events: none;
        animation: fxButtonSheen 4.5s ease-in-out infinite;
      }

      @keyframes fxButtonSheen {
        0%, 72% { left: -120%; }
        100% { left: 160%; }
      }

      /* 4. 3D Tilt & Cursor Spotlight Cards */
      .fx-tilt-card {
        position: relative;
        overflow: hidden;
        transform-style: preserve-3d;
        will-change: transform;
      }

      .fx-tilt-card::after {
        content: "";
        position: absolute;
        inset: 0;
        pointer-events: none;
        border-radius: inherit;
        opacity: 0;
        transition: opacity 0.25s ease;
        background: radial-gradient(
          280px circle at var(--fx-x, 50%) var(--fx-y, 50%),
          rgba(37, 99, 235, 0.16),
          rgba(56, 189, 248, 0.06) 45%,
          transparent 72%
        );
      }

      .fx-tilt-card:hover::after {
        opacity: 1;
      }

      /* 5. Live Sidebar NFC Telemetry Widget */
      .fx-telemetry-box {
        margin: 18px 12px 10px;
        padding: 12px 14px;
        border-radius: 12px;
        background: linear-gradient(145deg, rgba(30, 41, 59, 0.85), rgba(15, 23, 42, 0.92));
        border: 1px solid rgba(56, 189, 248, 0.22);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 8px 20px rgba(0, 0, 0, 0.22);
        color: #e2e8f0;
        font-family: inherit;
      }

      .fx-telemetry-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.6px;
        text-transform: uppercase;
        color: #38bdf8;
        margin-bottom: 8px;
      }

      .fx-telemetry-dot {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: #34d399;
      }

      .fx-telemetry-dot::before {
        content: "";
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #10b981;
        box-shadow: 0 0 8px #10b981;
        animation: fxPulseDot 1.6s ease-in-out infinite;
      }

      @keyframes fxPulseDot {
        0%, 100% { transform: scale(1); opacity: 1; }
        50% { transform: scale(1.4); opacity: 0.45; }
      }

      .fx-wave-svg {
        width: 100%;
        height: 30px;
        display: block;
        margin: 4px 0 8px;
      }

      .fx-wave-path {
        stroke-dasharray: 220;
        stroke-dashoffset: 220;
        animation: fxWaveRun 2.8s linear infinite;
      }

      @keyframes fxWaveRun {
        0% { stroke-dashoffset: 220; opacity: 0.4; }
        40% { opacity: 1; }
        100% { stroke-dashoffset: -220; opacity: 0.4; }
      }

      .fx-telemetry-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 11px;
        color: #94a3b8;
        border-top: 1px solid rgba(148, 163, 184, 0.14);
        padding-top: 7px;
      }

      .fx-live-clock {
        font-family: monospace;
        font-size: 12px;
        font-weight: 700;
        color: #f8fafc;
      }

      /* 6. Floating Glassmorphic Toasts */
      #fx-toast-stack {
        position: fixed;
        bottom: 22px;
        right: 22px;
        z-index: 99998;
        display: flex;
        flex-direction: column;
        gap: 10px;
        pointer-events: none;
        max-width: 340px;
      }

      .fx-toast {
        pointer-events: auto;
        position: relative;
        overflow: hidden;
        padding: 13px 16px;
        border-radius: 12px;
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        color: #f8fafc;
        font-size: 13px;
        font-weight: 600;
        display: flex;
        align-items: center;
        gap: 10px;
        box-shadow: 0 14px 30px rgba(15, 23, 42, 0.25);
        animation: fxToastIn 0.35s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }

      .fx-toast.success {
        background: rgba(6, 78, 59, 0.92);
        border: 1px solid rgba(52, 211, 153, 0.45);
      }

      .fx-toast.error {
        background: rgba(127, 29, 29, 0.92);
        border: 1px solid rgba(248, 113, 113, 0.45);
      }

      .fx-toast-bar {
        position: absolute;
        bottom: 0;
        left: 0;
        height: 3px;
        width: 100%;
        background: rgba(255, 255, 255, 0.55);
        transform-origin: left;
        animation: fxToastDrain 4s linear forwards;
      }

      @keyframes fxToastIn {
        from { opacity: 0; transform: translateX(30px) scale(0.95); }
        to { opacity: 1; transform: translateX(0) scale(1); }
      }

      @keyframes fxToastOut {
        to { opacity: 0; transform: translateX(30px) scale(0.95); }
      }

      @keyframes fxToastDrain {
        from { transform: scaleX(1); }
        to { transform: scaleX(0); }
      }

      /* 7. Tactile Ripple & Magic Click Sparks */
      .fx-ripple-host {
        position: relative;
        overflow: hidden;
      }

      .fx-ripple {
        position: absolute;
        border-radius: 50%;
        transform: scale(0);
        pointer-events: none;
        background: rgba(255, 255, 255, 0.42);
        animation: fxRippleExpand 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }

      .btn-outline .fx-ripple {
        background: rgba(37, 99, 235, 0.22);
      }

      @keyframes fxRippleExpand {
        to { transform: scale(2.8); opacity: 0; }
      }

      .fx-spark {
        position: fixed;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        pointer-events: none;
        z-index: 99999;
        will-change: transform, opacity;
      }
    `;
    document.head.appendChild(style);
  }

  // ---------------------------------------------------------
  // 1. Live Top Progress Bar (Auto-triggers on Load & API Fetch)
  // ---------------------------------------------------------
  function initTopLoader() {
    const bar = document.createElement("div");
    bar.id = "fx-top-loader";
    bar.dataset.fxIgnore = "true";
    document.body.appendChild(bar);

    let activeRequests = 0;
    let finishTimer = null;

    function startBar() {
      clearTimeout(finishTimer);
      bar.style.opacity = "1";
      bar.style.width = activeRequests <= 1 ? "68%" : "82%";
    }

    function doneBar() {
      bar.style.width = "100%";
      finishTimer = setTimeout(() => {
        bar.style.opacity = "0";
        setTimeout(() => {
          if (activeRequests === 0) bar.style.width = "0%";
        }, 280);
      }, 220);
    }

    // Initial page entrance sweep
    startBar();
    setTimeout(doneBar, 450);

    // Transparently track live backend fetch calls
    if (typeof window.fetch === "function" && !window.fetch.__fxWrapped) {
      const originalFetch = window.fetch.bind(window);
      const wrappedFetch = function (...args) {
        if (window.__NFC_SILENT_FETCH) return originalFetch(...args);
        activeRequests++;
        startBar();
        return Promise.resolve(originalFetch(...args)).finally(() => {
          activeRequests = Math.max(0, activeRequests - 1);
          if (activeRequests === 0) doneBar();
        });
      };
      wrappedFetch.__fxWrapped = true;
      window.fetch = wrappedFetch;
    }
  }

  // ---------------------------------------------------------
  // 2. Interactive Tech Network Canvas + Login Card Neon Accent
  // ---------------------------------------------------------
  function initLoginEffects() {
    const stage = document.querySelector(".nfc-motion-stage");
    if (!stage) return;

    // Add animated neon top border to the Login form card
    const loginForm = document.querySelector("form");
    if (loginForm) {
      let card = loginForm.parentElement;
      while (card && card !== document.body && card.getBoundingClientRect().width < 320) {
        card = card.parentElement;
      }
      if (card && card.getBoundingClientRect().width < 620) {
        card.classList.add("fx-login-glow");
      }
    }

    // Locate left dark hero panel safely
    let panel = stage.parentElement;
    while (
      panel &&
      panel.parentElement &&
      panel.parentElement !== document.body &&
      panel.parentElement.getBoundingClientRect().width < window.innerWidth * 0.85
    ) {
      panel = panel.parentElement;
    }

    if (!panel || panel.querySelector(".fx-network-canvas")) return;

    if (getComputedStyle(panel).position === "static") panel.style.position = "relative";
    panel.style.overflow = "hidden";

    Array.from(panel.children).forEach((child) => {
      if (getComputedStyle(child).position === "static") child.style.position = "relative";
      if (!child.style.zIndex) child.style.zIndex = "1";
    });

    const canvas = document.createElement("canvas");
    canvas.className = "fx-network-canvas";
    canvas.dataset.fxIgnore = "true";
    canvas.style.cssText =
      "position:absolute; inset:0; width:100%; height:100%; pointer-events:none; z-index:0;";
    panel.insertBefore(canvas, panel.firstChild);

    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;

    const mouse = { x: null, y: null, radius: 150 };
    const NODE_COUNT = 42;
    const LINK_DIST = 120;
    const nodes = [];

    function resize() {
      const rect = panel.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();

    for (let i = 0; i < NODE_COUNT; i++) {
      nodes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.65,
        vy: (Math.random() - 0.5) * 0.65,
        r: Math.random() * 2 + 1.1,
        hue: i % 4 === 0 ? "rgba(16, 185, 129, 0.85)" : "rgba(56, 189, 248, 0.78)"
      });
    }

    panel.addEventListener("mousemove", (e) => {
      const rect = panel.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    });

    panel.addEventListener("mouseleave", () => {
      mouse.x = null;
      mouse.y = null;
    });

    window.addEventListener("resize", resize);

    function draw() {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.x += n.vx;
        n.y += n.vy;

        if (n.x < 0 || n.x > width) n.vx *= -1;
        if (n.y < 0 || n.y > height) n.vy *= -1;

        if (mouse.x !== null && mouse.y !== null) {
          const dx = mouse.x - n.x;
          const dy = mouse.y - n.y;
          const dist = Math.hypot(dx, dy);

          if (dist < mouse.radius && dist > 1) {
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - dist / mouse.radius) * 0.48})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();

            n.x += (dx / dist) * 0.4;
            n.y += (dy / dist) * 0.4;
          }
        }

        for (let j = i + 1; j < nodes.length; j++) {
          const m = nodes[j];
          const dist = Math.hypot(n.x - m.x, n.y - m.y);
          if (dist < LINK_DIST) {
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            ctx.strokeStyle = `rgba(148, 163, 184, ${(1 - dist / LINK_DIST) * 0.24})`;
            ctx.lineWidth = 0.85;
            ctx.stroke();
          }
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = n.hue;
        ctx.fill();
      }

      requestAnimationFrame(draw);
    }

    requestAnimationFrame(draw);
  }

  // ---------------------------------------------------------
  // 3. Live Sidebar NFC Signal Waveform & Clock (Dashboards)
  // ---------------------------------------------------------
  function initSidebarTelemetry() {
    if (document.querySelector(".fx-telemetry-box")) return;
    const firstNav = document.querySelector(".nav-item");
    if (!firstNav || !firstNav.parentElement) return;

    const navContainer = firstNav.closest("nav, ul.nav-menu, .sidebar-nav") || firstNav.parentElement;

    const box = document.createElement("div");
    box.className = "fx-telemetry-box";
    box.dataset.fxIgnore = "true";
    box.innerHTML = `
      <div class="fx-telemetry-head">
        <span>NFC Link</span>
        <span class="fx-telemetry-dot">SYNC LIVE</span>
      </div>
      <svg class="fx-wave-svg" viewBox="0 0 180 30" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M0 15 H180" stroke="rgba(148,163,184,0.16)" stroke-width="1" stroke-dasharray="3 3"/>
        <path class="fx-wave-path"
          d="M0 15 L35 15 L44 6 L52 24 L60 11 L68 18 L75 15 L118 15 L126 4 L134 26 L142 12 L149 15 L180 15"
          stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      <div class="fx-telemetry-foot">
        <span>Cairo Local</span>
        <span class="fx-live-clock" id="fxLiveClock">--:--:--</span>
      </div>
    `;

    navContainer.insertAdjacentElement("afterend", box);

    const clockEl = box.querySelector("#fxLiveClock");
    function updateClock() {
      const now = new Date();
      clockEl.textContent = now.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });
    }
    updateClock();
    setInterval(updateClock, 1000);
  }

  // ---------------------------------------------------------
  // 4. Floating Glassmorphic Toast Mirror for Alerts
  // ---------------------------------------------------------
  function ensureToastStack() {
    let stack = document.getElementById("fx-toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.id = "fx-toast-stack";
      stack.dataset.fxIgnore = "true";
      document.body.appendChild(stack);
    }
    return stack;
  }

  function escapeToastText(v) {
    return String(v === null || v === undefined ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function showToast(type, message) {
    const stack = ensureToastStack();
    const toast = document.createElement("div");
    toast.className = `fx-toast ${type}`;
    toast.dataset.fxIgnore = "true";

    const icon = type === "success" ? "✓" : "!";
    toast.innerHTML = `
      <span style="width:22px;height:22px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.18);flex-shrink:0;">${icon}</span>
      <span style="line-height:1.35;">${escapeToastText(message)}</span>
      <div class="fx-toast-bar"></div>
    `;

    stack.appendChild(toast);

    setTimeout(() => {
      toast.style.animation = "fxToastOut 0.3s ease forwards";
      setTimeout(() => toast.remove(), 320);
    }, 4000);
  }

  function syncAlertToasts() {
    document.querySelectorAll(".alert-banner").forEach((banner) => {
      const isSuccess = banner.classList.contains("success");
      const isError = banner.classList.contains("error");
      const msg = banner.textContent.trim();

      if ((!isSuccess && !isError) || !msg) {
        lastAlertMap.delete(banner);
        return;
      }

      const type = isSuccess ? "success" : "error";
      const key = `${type}:${msg}`;
      if (lastAlertMap.get(banner) === key) return;

      lastAlertMap.set(banner, key);
      showToast(type, msg);
    });
  }

  // ---------------------------------------------------------
  // 5. 3D Cursor Tilt & Spotlight on Compact Cards
  // ---------------------------------------------------------
  function bindInteractiveCards() {
    document.querySelectorAll(".course-card, .card").forEach((card) => {
      if (animatedCards.has(card) || card.closest("[data-fx-ignore]")) return;

      const isTile =
        card.classList.contains("course-card") ||
        (!card.querySelector("table, form") && card.offsetHeight > 0 && card.offsetHeight < 340);

      if (!isTile) return;

      animatedCards.add(card);
      card.classList.add("fx-tilt-card");

      card.addEventListener("mousemove", (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        card.style.setProperty("--fx-x", `${x}px`);
        card.style.setProperty("--fx-y", `${y}px`);

        const rotateY = ((x / rect.width) - 0.5) * 7;
        const rotateX = (0.5 - (y / rect.height)) * 7;

        card.style.transition = "transform 0.08s ease-out, box-shadow 0.22s ease, border-color 0.22s ease";
        card.style.transform = `perspective(900px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-4px)`;
      });

      card.addEventListener("mouseleave", () => {
        card.style.transition = "transform 0.35s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.25s ease, border-color 0.25s ease";
        card.style.transform = "";
      });
    });
  }

  // ---------------------------------------------------------
  // 6. Auto Count-Up for Big KPI Numbers & Ring Percentages
  // ---------------------------------------------------------
  function scanAndAnimateNumbers() {
    document.querySelectorAll(".card, .ring-wrapper").forEach((container) => {
      if (container.closest("[data-fx-ignore]")) return;

      container.querySelectorAll("div, span, p, h2, h3, strong").forEach((el) => {
        if (animatingCounters.has(el) || el.children.length > 0) return;
        if (el.closest("table, button, select, .course-code, .badge, .time-chip, [data-fx-ignore]")) return;

        const rawText = el.textContent.trim();
        const match = rawText.match(/^(\d+)(%?)$/);
        if (!match) return;

        const target = parseInt(match[1], 10);
        const suffix = match[2] || "";

        if (target <= 0 || target > 9999) return;
        if (parseFloat(getComputedStyle(el).fontSize) < 20) return;
        if (el.dataset.fxCounted === rawText) return;

        el.dataset.fxCounted = rawText;
        animatingCounters.add(el);

        const duration = 900;
        const startTime = performance.now();

        function step(now) {
          const progress = Math.max(0, Math.min((now - startTime) / duration, 1));
          const eased = 1 - Math.pow(1 - progress, 3);
          el.textContent = `${Math.round(target * eased)}${suffix}`;

          if (progress < 1) {
            requestAnimationFrame(step);
          } else {
            el.textContent = rawText;
            requestAnimationFrame(() => animatingCounters.delete(el));
          }
        }

        requestAnimationFrame(step);
      });
    });
  }

  // ---------------------------------------------------------
  // 7. Tactile Ripple + Magic Spark Burst on Primary Buttons
  // ---------------------------------------------------------
  function spawnSparks(x, y) {
    const colors = ["#38bdf8", "#2563eb", "#10b981", "#60a5fa"];
    const count = 10;

    for (let i = 0; i < count; i++) {
      const spark = document.createElement("span");
      spark.className = "fx-spark";
      spark.dataset.fxIgnore = "true";
      spark.style.left = `${x}px`;
      spark.style.top = `${y}px`;
      spark.style.background = colors[i % colors.length];
      spark.style.boxShadow = `0 0 8px ${colors[i % colors.length]}`;
      document.body.appendChild(spark);

      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const dist = 24 + Math.random() * 28;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist;

      spark.animate(
        [
          { transform: "translate(-50%, -50%) scale(1)", opacity: 1 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0)`, opacity: 0 }
        ],
        { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
      );

      setTimeout(() => spark.remove(), 550);
    }
  }

  function initButtonFeedback() {
    document.addEventListener("pointerdown", (e) => {
      const btn = e.target.closest(".btn, button[type='submit']");
      if (!btn || btn.disabled) return;

      btn.classList.add("fx-ripple-host");
      const rect = btn.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const ripple = document.createElement("span");
      ripple.className = "fx-ripple";
      ripple.dataset.fxIgnore = "true";
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${e.clientY - rect.top - size / 2}px`;

      btn.appendChild(ripple);
      setTimeout(() => ripple.remove(), 580);

      if (btn.classList.contains("btn-primary") || btn.type === "submit") {
        spawnSparks(e.clientX, e.clientY);
      }
    });
  }

  // ---------------------------------------------------------
  // Boot & Watch for Dynamic API Updates
  // ---------------------------------------------------------
  function boot() {
    injectStyles();
    initTopLoader();
    initLoginEffects();
    initSidebarTelemetry();
    bindInteractiveCards();
    scanAndAnimateNumbers();
    initButtonFeedback();
    syncAlertToasts();

    let scheduled = false;
    const observer = new MutationObserver((mutations) => {
      const relevant = mutations.some((m) => {
        const node = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        return node && !node.closest("[data-fx-ignore]");
      });
      if (!relevant || scheduled) return;

      scheduled = true;
      requestAnimationFrame(() => {
        bindInteractiveCards();
        scanAndAnimateNumbers();
        syncAlertToasts();
        scheduled = false;
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
      characterData: true
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
