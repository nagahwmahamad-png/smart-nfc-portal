
const loginForm = document.getElementById("loginForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const togglePassBtn = document.getElementById("togglePass");
const loginBtn = document.getElementById("loginBtn");
const feedbackBox = document.getElementById("feedbackBox");

togglePassBtn.addEventListener("click", () => {
  const isPassword = passwordInput.type === "password";
  passwordInput.type = isPassword ? "text" : "password";
  togglePassBtn.textContent = isPassword ? "Hide" : "Show";
});

// Message left by the guards (expired session, wrong role, ...)
try {
  const pending = sessionStorage.getItem("nfc_login_message");
  if (pending) {
    sessionStorage.removeItem("nfc_login_message");
    feedbackBox.className = "feedback-box error";
    feedbackBox.textContent = pending;
  }
} catch {}

function showMessage(type, text) {
  feedbackBox.className = `feedback-box ${type}`;
  feedbackBox.textContent = text;
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  loginBtn.disabled = true;
  loginBtn.textContent = "Signing in...";
  feedbackBox.className = "feedback-box";

  try {
    const response = await fetch(`${API_BASE}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });

    const rawText = await response.text();
    let data = {};
    try {
      data = JSON.parse(rawText);
    } catch {
      data = { detail: rawText };
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 400) {
        showMessage("error", "Invalid university email or password. Please try again.");
      } else {
        showMessage("error", `Server error (${response.status}). Please try again.`);
      }
      return;
    }

    if (!data || typeof data.access_token !== "string" || !data.user) {
      showMessage("error", "Unexpected response from the server. Please try again.");
      return;
    }

    // The role that decides the redirect is the one inside the token.
    let claims = null;
    try {
      let b64 = data.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
    } catch {}
    if (!claims || typeof claims.role !== "string") {
      showMessage("error", "The server returned an invalid session. Please try again.");
      return;
    }

    localStorage.setItem("nfc_token", data.access_token);
    localStorage.setItem("nfc_user", JSON.stringify(data.user));

    const role = claims.role.toLowerCase();
    if (role === "student") {
      window.location.href = "student.html";
    } else if (role === "lecturer" || role === "doctor" || role === "instructor") {
      window.location.href = "doctor.html";
    } else if (role === "ta") {
      window.location.href = "ta.html";
    } else if (role === "admin") {
      window.location.href = "admin.html";
    } else {
      localStorage.removeItem("nfc_token");
      localStorage.removeItem("nfc_user");
      showMessage("error", "This account has no portal assigned. Please contact the administrator.");
    }
  } catch (err) {
    showMessage("error", "Cannot reach the server. Please check your internet connection.");
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = "Sign In to Portal";
  }
});