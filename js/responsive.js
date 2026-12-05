// Mobile nav (hamburger + backdrop) and data-label injection for stacked tables.
(function () {
  const shell = document.querySelector(".app-shell");
  const sidebar = document.querySelector(".sidebar");
  if (shell && sidebar) {
    const bar = document.createElement("div");
    bar.className = "mobile-bar";
    bar.innerHTML = '<button type="button" aria-label="Open menu" aria-expanded="false">&#9776;</button><span class="mobile-title">Smart NFC Portal</span>';
    const back = document.createElement("div");
    back.className = "sidebar-backdrop";
    shell.parentNode.insertBefore(bar, shell);
    document.body.appendChild(back);
    const btn = bar.querySelector("button");
    const set = (open) => { document.body.classList.toggle("nav-open", open); btn.setAttribute("aria-expanded", String(open)); };
    btn.addEventListener("click", () => set(!document.body.classList.contains("nav-open")));
    back.addEventListener("click", () => set(false));
    sidebar.addEventListener("click", (e) => { if (e.target.closest(".nav-item")) set(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
  }

  function label(table) {
    const heads = Array.from(table.querySelectorAll("thead th")).map((h) => h.textContent.trim());
    table.classList.add("stack");
    table.querySelectorAll("tbody tr").forEach((tr) => {
      Array.from(tr.children).forEach((td, i) => { if (!td.hasAttribute("colspan") && heads[i] !== undefined) td.setAttribute("data-label", heads[i]); });
    });
  }
  function init() {
    document.querySelectorAll("table.data-table").forEach((t) => {
      label(t);
      const body = t.querySelector("tbody");
      if (body) new MutationObserver(() => label(t)).observe(body, { childList: true });
    });
  }
  window.labelTables = init;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
