/* ועד ההורים היישובי – דאלית אל-כרמל: טעינת data.json והצגת הארכיון */
(function () {
  "use strict";

  const ALL_YEARS = "__all__";
  const ALL_CATS = "__all__";

  const state = { data: null, year: null, category: ALL_CATS, query: "" };

  const $ = (sel) => document.querySelector(sel);

  /* ---------- helpers ---------- */
  function normalize(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/[\u0591-\u05C7]/g, "")          // ניקוד וטעמים
      .replace(/[״"”“]/g, '"')
      .replace(/[׳'’‘]/g, "'")
      .replace(/[–—-]/g, "-")
      .replace(/\s+/g, " ")
      .trim();
  }

  /* שומר על סדר נכון של טווחי שנים (2026–2027) בתוך טקסט מימין לשמאל */
  function bidiFix(str) {
    return String(str ?? "").replace(/(\d{4})\s*([–—-])\s*(\d{4})/g, "\u2066$1$2$3\u2069");
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    const u = String(url || "").trim();
    return /^https?:\/\//i.test(u) ? u : "";
  }

  function formatDate(iso) {
    if (!iso) return "";
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso).trim());
    if (!m) return String(iso);
    return `${m[3]}.${m[2]}.${m[1]}`;
  }

  function categoryById(id) {
    return (state.data.categories || []).find((c) => c.id === id) || null;
  }

  function categoryName(id) {
    const c = categoryById(id);
    return c ? c.name : (id || "");
  }

  function selectedYears() {
    const years = state.data.years || [];
    return state.year === ALL_YEARS ? years : years.filter((y) => y.id === state.year);
  }

  function allDocuments() {
    const out = [];
    (state.data.years || []).forEach((year) => {
      (year.documents || []).forEach((doc) => out.push(Object.assign({}, doc, { _year: year })));
    });
    return out;
  }

  /* ---------- site chrome ---------- */
  function renderChrome() {
    const site = state.data.site || {};
    if (site.title) {
      $("#site-title").textContent = site.title;
      $("#footer-name").textContent = site.title;
      document.title = site.title + " | ארכיון התיעוד";
    }
    if (site.tagline) $("#site-tagline").textContent = site.tagline;
    $("#footer-note").textContent = site.contactNote || "";

    const root = safeUrl(site.driveRootUrl);
    if (root) {
      [$("#drive-root-link"), $("#footer-drive-link")].forEach((a) => { a.href = root; });
      $("#drive-root-link").hidden = false;
    }
  }

  /* ---------- controls ---------- */
  function renderYearTabs() {
    const tabs = $("#year-tabs");
    const items = (state.data.years || []).map((y) => ({ id: y.id, label: y.label }));
    // לשונית "כל השנים" מוצגת רק כשיש יותר משנה אחת
    if (items.length > 1) items.push({ id: ALL_YEARS, label: "כל השנים" });
    tabs.innerHTML = items.map((it) => {
      const selected = it.id === state.year;
      return `<button type="button" class="tab" role="tab" data-year="${escapeHtml(it.id)}" aria-selected="${selected}" tabindex="${selected ? 0 : -1}">${escapeHtml(bidiFix(it.label))}</button>`;
    }).join("");
  }

  function renderCategoryChips() {
    const chips = $("#category-chips");
    const items = [{ id: ALL_CATS, name: "הכל" }].concat(state.data.categories || []);
    chips.innerHTML = items.map((c) => {
      const pressed = c.id === state.category;
      return `<button type="button" class="chip" data-cat="${escapeHtml(c.id)}" aria-pressed="${pressed}">${escapeHtml(c.name)}</button>`;
    }).join("");
  }

  /* ---------- folder cards ---------- */
  function renderFolders() {
    const grid = $("#folder-cards");
    const years = selectedYears();
    const multi = years.length > 1;
    grid.classList.toggle("multi-year", multi);

    const cats = state.data.categories || [];
    let html = "";

    years.forEach((year) => {
      if (multi) {
        const url = safeUrl(year.folderUrl);
        if (url) {
          html += folderCard(url, "cat-year", "🗂️", bidiFix(year.label), "כל תיקיות השנה", "");
        }
      }
      cats.forEach((cat) => {
        if (state.category !== ALL_CATS && state.category !== cat.id) return;
        const url = safeUrl((year.folders || {})[cat.id]);
        if (!url) return;
        html += folderCard(url, "cat-" + cat.id, cat.icon || "📁", cat.name, cat.description || "", multi ? bidiFix(year.label) : year.shortLabel || year.label);
      });
    });

    grid.innerHTML = html || `<div class="empty">לא הוגדרו תיקיות להצגה.</div>`;
  }

  function folderCard(url, cls, icon, title, desc, yearLabel) {
    return `<a class="folder-card ${escapeHtml(cls)}" href="${escapeHtml(url)}" target="_blank" rel="noopener">
      ${yearLabel ? `<span class="folder-year">${escapeHtml(yearLabel)}</span>` : ""}
      <span class="folder-title"><span aria-hidden="true">${escapeHtml(icon)}</span> ${escapeHtml(title)}</span>
      ${desc ? `<span class="folder-desc">${escapeHtml(desc)}</span>` : ""}
      <span class="folder-cta">פתיחה ב-Google Drive ↗</span>
    </a>`;
  }

  /* ---------- documents ---------- */
  function filteredDocuments() {
    const years = new Set(selectedYears().map((y) => y.id));
    const q = normalize(state.query);
    const terms = q ? q.split(" ") : [];

    return allDocuments()
      .filter((d) => years.has(d._year.id))
      .filter((d) => state.category === ALL_CATS || d.category === state.category)
      .filter((d) => {
        if (!terms.length) return true;
        const hay = normalize([
          d.title, categoryName(d.category), d._year.label, d._year.shortLabel,
          d.notes, d.date, formatDate(d.date)
        ].join(" "));
        return terms.every((t) => hay.includes(t));
      })
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  }

  function renderDocuments() {
    const box = $("#documents");
    const count = $("#results-count");
    const years = selectedYears();
    const listedInSelection = years.reduce((n, y) => n + (y.documents || []).length, 0);
    const docs = filteredDocuments();
    const multi = years.length > 1;
    const searching = !!normalize(state.query);

    if (listedInSelection === 0) {
      count.textContent = "";
      const scope = multi ? "בכל השנים" : "לשנה זו";
      box.innerHTML = `<div class="empty">
        <span class="empty-icon" aria-hidden="true">🗂️</span>
        <strong>עדיין לא נוספו מסמכים לרשימה ${scope}.</strong>
        כל הקבצים זמינים בתיקיות Google Drive שלמעלה – אפשר לפתוח אותן כדי לצפות בכל המסמכים.
      </div>`;
      return;
    }

    if (docs.length === 0) {
      count.textContent = "0 תוצאות";
      box.innerHTML = `<div class="empty">
        <span class="empty-icon" aria-hidden="true">🔍</span>
        <strong>לא נמצאו מסמכים ${searching ? "התואמים לחיפוש" : "בקטגוריה זו"}.</strong>
        אפשר לנסות מילה אחרת, לבחור קטגוריה אחרת, או לעיין ישירות בתיקיות Google Drive שלמעלה.
      </div>`;
      return;
    }

    count.textContent = docs.length === 1 ? "מסמך אחד" : `${docs.length} מסמכים`;

    const rows = docs.map((d) => {
      const url = safeUrl(d.url);
      const title = escapeHtml(d.title || "ללא כותרת");
      const titleHtml = url
        ? `<a class="doc-title" href="${escapeHtml(url)}" target="_blank" rel="noopener">${title}</a>`
        : `<span class="doc-title">${title}</span>`;
      const badge = `<span class="badge cat-${escapeHtml(d.category)}">${escapeHtml(categoryName(d.category))}</span>`;
      const yearBadge = multi ? `<span class="badge year">${escapeHtml(d._year.shortLabel || d._year.label)}</span>` : "";
      return { d, titleHtml, badge, yearBadge, date: escapeHtml(formatDate(d.date)) || "—", notes: escapeHtml(d.notes || "") };
    });

    const table = `<div class="doc-table-wrap"><table class="doc-table">
      <thead><tr>
        <th scope="col">כותרת</th><th scope="col">קטגוריה</th>${multi ? '<th scope="col">שנה</th>' : ""}<th scope="col">תאריך</th><th scope="col">הערות</th>
      </tr></thead>
      <tbody>${rows.map((r) => `<tr>
        <td>${r.titleHtml}</td>
        <td>${r.badge}</td>
        ${multi ? `<td>${r.yearBadge}</td>` : ""}
        <td>${r.date}</td>
        <td>${r.notes}</td>
      </tr>`).join("")}</tbody>
    </table></div>`;

    const cards = `<div class="doc-cards">${rows.map((r) => `<article class="doc-card">
      ${r.titleHtml}
      <div class="doc-meta">${r.badge}${r.yearBadge}${r.date !== "—" ? `<span>${r.date}</span>` : ""}</div>
      ${r.notes ? `<p class="doc-notes">${r.notes}</p>` : ""}
    </article>`).join("")}</div>`;

    box.innerHTML = table + cards;
  }

  function renderAll() {
    renderYearTabs();
    renderCategoryChips();
    renderFolders();
    renderDocuments();
  }

  /* ---------- events ---------- */
  function bindEvents() {
    $("#year-tabs").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-year]");
      if (!btn) return;
      state.year = btn.dataset.year;
      renderAll();
      const active = $('#year-tabs [aria-selected="true"]');
      if (active) active.focus();
    });

    $("#year-tabs").addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const tabs = Array.from($("#year-tabs").querySelectorAll("[data-year]"));
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      // RTL: חץ שמאלה = הבא, חץ ימינה = הקודם
      const next = e.key === "ArrowLeft" ? (i + 1) % tabs.length : (i - 1 + tabs.length) % tabs.length;
      state.year = tabs[next].dataset.year;
      renderAll();
      const active = $('#year-tabs [aria-selected="true"]');
      if (active) active.focus();
    });

    $("#category-chips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cat]");
      if (!btn) return;
      state.category = btn.dataset.cat;
      renderAll();
      const active = $(`#category-chips [data-cat="${CSS.escape(state.category)}"]`);
      if (active) active.focus();
    });

    const search = $("#search");
    const clear = $("#search-clear");
    search.addEventListener("input", () => {
      state.query = search.value;
      clear.hidden = !search.value;
      renderDocuments();
    });
    clear.addEventListener("click", () => {
      search.value = "";
      state.query = "";
      clear.hidden = true;
      renderDocuments();
      search.focus();
    });
  }

  /* ---------- init ---------- */
  async function init() {
    try {
      const res = await fetch("data.json", { cache: "no-cache" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      state.data = await res.json();
    } catch (err) {
      console.error("Failed to load data.json:", err);
      $("#load-error").hidden = false;
      return;
    }
    const years = state.data.years || [];
    state.year = years.length ? years[0].id : ALL_YEARS; // השנה הראשונה בקובץ פעילה כברירת מחדל
    if (state.year === ALL_YEARS || !years.some((y) => y.id === state.year)) {
      state.year = years.length ? years[0].id : ALL_YEARS;
    }
    renderChrome();
    bindEvents();
    renderAll();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
