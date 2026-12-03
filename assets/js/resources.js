/* Learning materials library: categories, filters, search, sort, pagination, Pro gating. */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PER_PAGE = 12;
  const LEVEL = { Beginner: 1, Intermediate: 2, Advanced: 3, "Beginner to Advanced": 1 };
  const isPro = () => { try { return ["pro", "cohort", "executive"].includes(JSON.parse(localStorage.getItem("aia.plan") || '"free"')); } catch { return false; } };
  const progress = () => { try { return JSON.parse(localStorage.getItem("aia.res.progress") || "{}"); } catch { return {}; } };
  const hours = (t) => { const m = String(t).match(/([\d.]+)\s*(min|hr|week|month)/); if (!m) return 99; const n = Number(m[1]); return m[2] === "min" ? n / 60 : m[2] === "hr" ? n : m[2] === "week" ? n * 10 : n * 40; };

  let all = [], cat = "courses", page = 1;
  const grid = $("#res-grid"), pager = $("#res-pager"), count = $("#res-count"), wall = $("#paywall");

  function filtered() {
    const q = $("#res-q").value.trim().toLowerCase();
    const levels = $$("input[name=level]:checked").map(i => i.value);
    const cost = $("input[name=cost]:checked").value;
    const watch = $("input[name=watch]").checked;
    let list = all.filter(r => r.cat === cat)
      .filter(r => levels.some(l => r.level.startsWith(l)))
      .filter(r => cost === "all" || (cost === "free" ? /^Free(,| online| PDF| draft| lectures)?/.test(r.cost) && !/paid|preview|listing/.test(r.cost) : /certificate/.test(r.cost) && !/paid/.test(r.cost)))
      .filter(r => !watch || r.embed)
      .filter(r => !q || [r.title, r.provider, r.summary, ...(r.tags || []), r.path || ""].join(" ").toLowerCase().includes(q));
    const s = $("#res-sort").value;
    list.sort(s === "az" ? (a, b) => a.title.localeCompare(b.title) : s === "level" ? (a, b) => (LEVEL[a.level] ?? 2) - (LEVEL[b.level] ?? 2) || b.pop - a.pop : s === "time" ? (a, b) => hours(a.time) - hours(b.time) : (a, b) => b.pop - a.pop);
    return list;
  }

  function card(r) {
    const done = progress()[r.id];
    const locked = r.pro && !isPro();
    const costChip = /paid|preview|listing/.test(r.cost) ? "sun" : r.pro ? "lock" : "ok";
    return `<article class="res ${locked ? "locked" : ""}">
      <div class="src"><span>${esc(r.provider)}</span>${r.embed ? '<span class="chip sky">Watch here</span>' : ""}</div>
      <h3>${esc(r.title)}</h3>
      <p>${esc(r.summary)}</p>
      <div class="row"><span class="chip ${costChip}">${esc(r.cost)}</span><span class="chip">${esc(r.level)}</span><span class="chip">${esc(r.time)}</span>${r.path ? `<span class="chip">${esc(r.path)}</span>` : ""}</div>
      <div class="acts">${done ? '<span class="chip ok">Completed</span>' : ""}<a class="btn btn-primary btn-sm" href="reader.html#${r.id}">${r.embed ? "Watch here" : "Open in reader"}</a><a class="btn btn-quiet btn-sm" href="${esc(r.url)}" target="_blank" rel="noopener">Source</a></div>
      ${locked ? `<div class="lock-veil"><div><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg><b>${esc(r.title)}</b><a class="btn btn-primary btn-sm" href="signup.html#plan=pro">Unlock with Pro</a></div></div>` : ""}
    </article>`;
  }

  function render() {
    const list = filtered(); const pages = Math.max(1, Math.ceil(list.length / PER_PAGE)); page = Math.min(page, pages);
    const slice = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);
    grid.innerHTML = slice.length ? slice.map(card).join("") : `<p class="empty">Nothing matches those filters. Try clearing the search or ticking more levels.</p>`;
    count.textContent = `${list.length} ${cat === "technical" ? "technical resources" : cat}${pages > 1 ? `, page ${page} of ${pages}` : ""}`;
    pager.innerHTML = pages > 1 ? Array.from({ length: pages }, (_, i) => `<button type="button" data-p="${i + 1}" ${i + 1 === page ? 'aria-current="page"' : ""}>${i + 1}</button>`).join("") : "";
    $$("button", pager).forEach(b => b.addEventListener("click", () => { page = Number(b.dataset.p); render(); grid.scrollIntoView({ behavior: "smooth", block: "start" }); }));
    wall.hidden = !(cat === "technical" && !isPro());
    $$("#res-tabs .tab").forEach(t => t.setAttribute("aria-pressed", String(t.dataset.cat === cat)));
  }

  const setCat = (c) => { cat = c; page = 1; history.replaceState(null, "", c === "courses" ? location.pathname : `#${c}`); render(); };
  $$("#res-tabs .tab").forEach(t => t.addEventListener("click", () => setCat(t.dataset.cat)));
  $$("[data-goto]").forEach(b => b.addEventListener("click", (e) => { e.preventDefault(); setCat(b.dataset.goto); $("#res-tabs").scrollIntoView({ behavior: "smooth" }); }));
  $$(".res-filters input, #res-sort").forEach(i => i.addEventListener("change", () => { page = 1; render(); }));
  let t; $("#res-q").addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { page = 1; render(); }, 150); });

  const root = document.querySelector('meta[name="aia-root"]')?.content || ".";
  fetch(`${root}/assets/data/resources.json`).then(r => r.json()).then(d => {
    all = d; const h = location.hash.slice(1); if (["courses", "books", "guides", "communities", "newsletters", "technical"].includes(h)) cat = h; render();
  });
})();
