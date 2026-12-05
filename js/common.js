
/**
 * HTML escaping. Use for EVERY value that comes from the API or a form
 * before it is placed in innerHTML or in an HTML attribute.
 */
function escapeHtml(value) {
  return String(value === null || value === undefined ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const LOGIN_PAGE = "index.html";
const LOGIN_MESSAGE_KEY = "nfc_login_message";

/**
 * Decode the JWT payload (middle segment, base64url). No signature check:
 * the server is the real guard. Returns null if the token is malformed.
 */
function decodeJwtPayload(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3 || !parts[1]) return null;
    let b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    return payload && typeof payload === "object" ? payload : null;
  } catch {
    return null;
  }
}

function clearSession() {
  localStorage.removeItem("nfc_token");
  localStorage.removeItem("nfc_user");
}

/** Clear the session, remember a message for the login page, go to login. */
function redirectToLogin(message, keepSession) {
  if (!keepSession) clearSession();
  try {
    if (message) sessionStorage.setItem(LOGIN_MESSAGE_KEY, message);
  } catch {}
  document.documentElement.style.visibility = "hidden";
  window.location.replace(LOGIN_PAGE);
}

/**
 * Reads the stored token and validates it. The role comes from the JWT
 * payload, never from localStorage. Returns {token, claims, role, user} or
 * {error} describing why the session is unusable.
 */
function readSession() {
  const token = localStorage.getItem("nfc_token");
  if (!token) return { error: "Please sign in to continue." };

  const claims = decodeJwtPayload(token);
  if (!claims || typeof claims.role !== "string" || !claims.role) {
    return { error: "Your session is invalid. Please sign in again." };
  }

  if (typeof claims.exp !== "number" || claims.exp * 1000 <= Date.now()) {
    return { error: "Your session has expired. Please sign in again." };
  }

  let stored = {};
  try {
    const parsed = JSON.parse(localStorage.getItem("nfc_user") || "{}");
    if (parsed && typeof parsed === "object") stored = parsed;
  } catch {}

  const role = claims.role.toLowerCase();
  // Display fields come from the stored profile, role/identity from the token.
  const user = { ...stored, role };
  if (claims.sub !== undefined && user.user_id === undefined) user.user_id = claims.sub;

  return { token, claims, role, user };
}

/**
 * Helper to verify auth state and role (client-side only; the server
 * enforces access for real).
 */
function verifyAccess(allowedRoles) {
  const session = readSession();
  if (session.error) {
    redirectToLogin(session.error);
    return null;
  }

  if (!allowedRoles.includes(session.role)) {
    redirectToLogin("Your account does not have access to that page. Please sign in with the correct account.", true);
    return null;
  }

  return session.user;
}

/**
 * 1. Route Guard: protects every dashboard page by role (including bfcache Back button).
 */
function protectPage(allowedRoles) {
  const user = verifyAccess(allowedRoles);

  // Re-check auth whenever the browser restores the page from Back/Forward Cache
  window.addEventListener("pageshow", () => {
    verifyAccess(allowedRoles);
  });
  // ...and while the page stays open, so an expired token ends the session.
  setInterval(() => verifyAccess(allowedRoles), 60000);

  return user;
}

/**
 * 2. Safe API helper with automatic JWT Bearer token & safe JSON parsing.
 */
async function apiRequest(endpoint, options = {}) {
  const session = readSession();
  if (session.error) {
    redirectToLogin(session.error);
    throw new Error(session.error);
  }

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${session.token}`,
    ...(options.headers || {})
  };

  let response;
  try {
    response = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
  } catch {
    throw new Error("Cannot reach the server. Please check your internet connection and try again.");
  }

  if (response.status === 401) {
    const msg = "Your session is invalid or has expired. Please sign in again.";
    redirectToLogin(msg);
    throw new Error(msg);
  }

  if (response.status === 403) {
    // Permission denied is not a bad session: stay signed in and tell the user.
    return tagStatus({ detail: "You do not have permission to do that." }, 403);
  }

  const rawText = await response.text();
  let data = {};
  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch {
    data = { detail: response.ok ? "Unexpected response from the server." : `Server error (${response.status}). Please try again.` };
  }

  if (!response.ok && !data.detail) {
    data.detail = data.message || (response.status >= 500
      ? `Server error (${response.status}). Please try again in a moment.`
      : `Request failed (${response.status}).`);
  }

  return tagStatus(data, response.status);
}

// Keep the HTTP status on the parsed body (non-enumerable) so screens can tell
// "route not built yet" (404/405/501) from other errors.
function tagStatus(data, status) {
  try { Object.defineProperty(data, "__status", { value: status, enumerable: false }); } catch {}
  return data;
}
function isRouteMissing(res) {
  return !!res && (res.__status === 404 || res.__status === 405 || res.__status === 501);
}
function waitingNote(what) {
  return `<p class="waiting-note">Waiting on the backend: ${escapeHtml(what.toLowerCase())}. That route is not available yet.</p>`;
}

/**
 * 3. Logout function (uses replace so dashboard isn't left at top of Back stack)
 */
function logoutUser() {
  clearSession();
  window.location.replace(LOGIN_PAGE);
}

/**
 * 4. Fills user name, email, and avatar initials
 */
function hydrateUserProfile(user, roleLabel) {
  const nameEl = document.getElementById("userName");
  const emailEl = document.getElementById("userEmail");
  const roleEl = document.getElementById("userRole");
  const avatarEl = document.getElementById("userAvatar");
  const logoutBtn = document.getElementById("logoutBtn");

  if (nameEl) nameEl.textContent = user.full_name || "University User";
  if (emailEl) emailEl.textContent = user.email || "";
  if (roleEl) roleEl.textContent = roleLabel;

  if (avatarEl && user.full_name) {
    const initials = user.full_name
      .split(" ")
      .slice(0, 2)
      .map((word) => word[0] || "")
      .join("")
      .toUpperCase();
    avatarEl.textContent = initials;
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", logoutUser);
  }
}

/**
 * 5. Timezone-safe UTC parser (fixes the 2-hour Egypt offset when backend omits 'Z')
 */
function parseUtcDate(val) {
  if (!val) return null;
  let str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(str) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(str)) {
    str = str.replace(" ", "T") + "Z";
  }
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

function formatUtcDateTime(val) {
  if (!val) return "--";
  const d = parseUtcDate(val);
  if (!d) return String(val);
  return d.toLocaleString([], {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatUtcTime(val) {
  if (!val) return "-- : --";
  const d = parseUtcDate(val);
  if (!d) return String(val);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/**
 * 6. SVG Circular Progress Ring
 */
function createCircularRing(percentage, size = 96) {
  const safePercent = Math.max(0, Math.min(100, Math.round(Number(percentage) || 0)));
  const strokeWidth = size > 110 ? 10 : 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (safePercent / 100) * circumference;

  let ringColor = "#10b981";
  if (safePercent < 60) ringColor = "#ef4444";
  else if (safePercent < 75) ringColor = "#f59e0b";

  return `
    <div class="ring-wrapper" style="width:${size}px; height:${size}px;">
      <svg width="${size}" height="${size}" class="progress-ring">
        <circle
          class="ring-track"
          cx="${size / 2}"
          cy="${size / 2}"
          r="${radius}"
          stroke-width="${strokeWidth}"
        />
        <circle
          class="ring-fill"
          cx="${size / 2}"
          cy="${size / 2}"
          r="${radius}"
          stroke-width="${strokeWidth}"
          stroke="${ringColor}"
          stroke-dasharray="${circumference}"
          stroke-dashoffset="${offset}"
        />
      </svg>
      <div class="ring-label">
        <span class="ring-value" style="font-size:${size > 110 ? "1.5rem" : "1.05rem"}">${safePercent}%</span>
      </div>
    </div>
  `;
}

/**
 * 7. Unified Dual-Scan Status Badge (consistent across Student & Instructor portals)
 */
/**
 * Four attendance states. The server stores them; the UI only colours them.
 *  pending    session still open, no verdict yet (no colour, never shown as absent)
 *  absent     red: session closed, no check-in and no check-out
 *  incomplete yellow: exactly one of check-in / check-out
 *  present    green: both
 * ctx (optional) = { checkIn, checkOut, open } is used only when the server sent no usable status.
 */
function attState(raw, ctx) {
  if (ctx && ctx.open && !ctx.checkIn && !ctx.checkOut) return "pending";
  const s = String(raw || "").toLowerCase();
  if (s === "present" || s === "completed" || s === "late" || s === "excused") return "present";
  if (s === "incomplete" || s === "checked_in" || s === "no_checkout") return "incomplete";
  if (s === "absent") return "absent";
  if (s === "pending") return "pending";
  if (ctx) {
    if (ctx.open) return "pending";
    const a = !!ctx.checkIn, b = !!ctx.checkOut;
    return a && b ? "present" : (a || b) ? "incomplete" : "absent";
  }
  return "pending";
}
const ATT_LABELS = {
  pending: "Pending",
  absent: "Absent",
  incomplete: "Incomplete (one scan missing)",
  present: "Present"
};
function getStatusBadge(status, ctx) {
  const st = attState(status, ctx);
  return `<span class="badge badge-${st}" data-state="${st}">${ATT_LABELS[st]}</span>`;
}
function attLegend() {
  return `<div class="att-legend" aria-label="Attendance states">` +
    ["pending", "absent", "incomplete", "present"].map((k) => `<span class="badge badge-${k}">${ATT_LABELS[k]}</span>`).join("") +
    `</div>`;
}

/**
 * Client-side pagination for big tables. pageSlice(key, list, tbodyId) returns the rows of
 * the current page and draws prev/next controls under the table.
 */
const PAGER_STATE = {};
function pageSlice(key, list, tbodyId, size = 25) {
  const st = PAGER_STATE[key] || (PAGER_STATE[key] = { page: 0 });
  const pages = Math.max(1, Math.ceil(list.length / size));
  if (st.page >= pages) st.page = pages - 1;
  const tbody = document.getElementById(tbodyId);
  const holder = tbody && tbody.closest(".table-container");
  if (holder) {
    let bar = holder.querySelector(".pager");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "pager";
      holder.appendChild(bar);
      bar.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-dir]");
        if (!b) return;
        st.page = Math.max(0, st.page + Number(b.dataset.dir));
        if (st.redraw) st.redraw();
      });
    }
    bar.style.display = list.length > size ? "flex" : "none";
    bar.innerHTML = `<button type="button" class="btn btn-outline btn-sm" data-dir="-1" ${st.page === 0 ? "disabled" : ""}>Previous</button>
      <span>Page ${st.page + 1} of ${pages} &middot; ${list.length} rows</span>
      <button type="button" class="btn btn-outline btn-sm" data-dir="1" ${st.page >= pages - 1 ? "disabled" : ""}>Next</button>`;
  }
  return list.slice(st.page * size, (st.page + 1) * size);
}
function setPagerRedraw(key, fn) { (PAGER_STATE[key] || (PAGER_STATE[key] = { page: 0 })).redraw = fn; }
function resetPager(key) { if (PAGER_STATE[key]) PAGER_STATE[key].page = 0; }
