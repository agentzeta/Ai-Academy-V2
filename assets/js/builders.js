/* Builders page: resource browser + "Ask any model".
   Answer sources, in order:
   1. Academy API (AIA_CONFIG.apiBase set): POST /api/v1/ask, served from a rotating key pool with fallbacks.
   2. The visitor's own OpenRouter key: browser → OpenRouter directly, with OpenRouter's `models` fallback list.
   3. Demo answers, with a prompt to add a key or start a trial.
   API keys are never embedded in this static site. */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cfg = window.AIA_CONFIG || {};
  const toast = window.AIA_TOAST || (() => {});

  /* ---------- Resource browser ---------- */
  let all = [], cat = "hackathons";
  const LABEL = { hackathons: "hackathons", workshops: "workshops", guides: "guides", training: "training materials", university: "free university courses", x: "X posts and accounts", medium: "Medium feeds", linkedin: "LinkedIn feeds and people", apps: "free AI apps" };
  const ext = (u) => /^https?:/.test(u);
  const card = (r) => `<article class="res">
      <div class="src"><span>${esc(r.src)}</span>${r.featured ? '<span class="chip sun">Featured</span>' : r.kind ? `<span class="chip">${r.kind === "account" ? "Account" : "Feed"}</span>` : ""}</div>
      <h3>${esc(r.title)}</h3><p>${esc(r.note)}</p>
      <div class="row">${r.tags.filter(t => !["featured", "feed", "account"].includes(t)).map(t => `<span class="chip">${esc(t)}</span>`).join("")}</div>
      <div class="acts"><a class="btn ${r.featured ? "btn-primary" : "btn-quiet"} btn-sm" href="${esc(r.url)}" ${ext(r.url) ? 'target="_blank" rel="noopener"' : ""}>${r.cat === "apps" ? "Try it" : r.cat === "x" ? "Open on X" : r.cat === "hackathons" ? "See events" : "Open"}</a></div>
    </article>`;
  function render() {
    const q = $("#b-q").value.trim().toLowerCase();
    const list = all.filter(r => (q ? true : r.cat === cat) && (!q || `${r.title} ${r.src} ${r.note} ${r.tags.join(" ")}`.toLowerCase().includes(q)))
      .sort((a, b) => (b.featured - a.featured));
    $("#b-grid").innerHTML = list.length ? list.map(card).join("") : `<p class="empty">Nothing matches "${esc(q)}". Try a broader word such as "agents" or "India".</p>`;
    $("#b-count").textContent = q ? `${list.length} results across all categories` : `${list.length} ${LABEL[cat]}`;
    $$("#b-tabs .tab").forEach(t => t.setAttribute("aria-pressed", String(!q && t.dataset.cat === cat)));
  }
  $$("#b-tabs .tab").forEach(t => t.addEventListener("click", () => { cat = t.dataset.cat; $("#b-q").value = ""; render(); }));
  let h; $("#b-q").addEventListener("input", () => { clearTimeout(h); h = setTimeout(render, 150); });
  const root = document.querySelector('meta[name="aia-root"]')?.content || ".";
  fetch(`${root}/assets/data/builders.json`).then(r => r.json()).then(d => {
    all = d;
    $("#featured").innerHTML = d.filter(r => r.featured).map(card).join("");
    render();
  });

  /* ---------- Ask any model ---------- */
  const OR = cfg.openrouter || {};
  const MODELS = OR.models || {
    auto: ["openrouter/auto"],
    claude: ["~anthropic/claude-sonnet-latest", "~openai/gpt-latest"],
    gpt: ["~openai/gpt-latest", "~anthropic/claude-sonnet-latest"],
    gemini: ["google/gemini-2.5-flash", "~anthropic/claude-sonnet-latest"]
  };
  const KEY = "aia.openrouter.key";
  const getKey = () => { try { return localStorage.getItem(KEY) || sessionStorage.getItem(KEY) || ""; } catch { return ""; } };
  const setKeyState = () => { const k = getKey(); const s = $("#key-state"); s.textContent = k ? `Saved, ends ${k.slice(-4)}` : "Not set"; s.className = `chip ${k ? "ok" : ""}`; };
  $("#key-save").addEventListener("click", () => {
    const v = $("#key-in").value.trim();
    if (!/^sk-or-[\w-]{20,}$/.test(v)) { toast("That doesn't look like an OpenRouter key. It starts with sk-or-."); return; }
    try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); ($("#key-remember").checked ? localStorage : sessionStorage).setItem(KEY, v); } catch {}
    $("#key-in").value = ""; setKeyState(); toast("Key saved in this browser.");
  });
  $("#key-clear").addEventListener("click", () => { try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch {} setKeyState(); toast("Key removed."); });
  setKeyState();

  const SYSTEM = "You are a friendly build coach at AI Academy by AK. Help the learner build something real. Be concise and practical: give steps, short code when useful, and one next action. Keep answers under 250 words unless asked for more.";

  async function viaOpenRouter(question, choice, key) {
    const models = MODELS[choice] || MODELS.auto;
    const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "HTTP-Referer": location.origin, "X-Title": "AI Academy by AK" },
      body: JSON.stringify({ model: models[0], models, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: question }], max_tokens: 700 })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const m = r.status === 401 ? "OpenRouter didn't accept that key. Check it at openrouter.ai/keys, or remove it to use demo answers."
        : r.status === 402 ? "Your OpenRouter key is out of credit. Add credit, or choose a free model in OpenRouter."
        : r.status === 429 ? "OpenRouter is rate-limiting this key. Wait a minute and try again."
        : j.error?.message || `OpenRouter returned an error (${r.status}).`;
      throw new Error(m);
    }
    return { text: j.choices?.[0]?.message?.content || "(No answer returned.)", model: j.model, fallback: j.model && j.model !== models[0] && models[0] !== "openrouter/auto" };
  }

  async function viaAcademy(question, choice) {
    const d = await AIA.request("/ask", { method: "POST", body: { question, model: choice } });
    return { text: d.answer, model: d.model, fallback: d.fallbackUsed };
  }

  async function viaDemo(question) {
    const r = await AIA.tutor({ message: question, mode: "EXPLAIN" });
    return { text: r.reply, model: "Demo answer", demo: true };
  }

  const log = $("#ask-log");
  const add = (cls, text, meta) => { const p = document.createElement("div"); p.className = `msg ${cls}`; p.textContent = text; if (meta) { const s = document.createElement("span"); s.className = "ask-meta"; s.textContent = meta; p.appendChild(s); } log.appendChild(p); log.scrollTop = log.scrollHeight; };
  let busy = false;
  async function ask(q) {
    if (busy || !q) return; busy = true;
    $(".try-chips", log)?.remove();
    add("me", q);
    const t = document.createElement("div"); t.className = "typing"; t.innerHTML = "<i></i><i></i><i></i>"; log.appendChild(t);
    const choice = $("#ask-model").value, key = getKey();
    try {
      const r = AIA.live ? await viaAcademy(q, choice) : key ? await viaOpenRouter(q, choice, key) : await viaDemo(q);
      t.remove();
      add("ai", r.text, r.demo ? "Demo answer. Add your OpenRouter key below, or start a Pro trial, for live answers." : `Answered by ${r.model}${r.fallback ? " (fallback, the first choice was busy)" : ""}`);
      if (r.demo) $(".byok").open = true;
    } catch (err) { t.remove(); add("ai", err.message); }
    finally { busy = false; }
  }
  $$(".try-chips button", log).forEach(b => b.addEventListener("click", () => ask(b.textContent)));
  $("#ask-form").addEventListener("submit", (e) => { e.preventDefault(); const q = $("#ask-in").value.trim(); $("#ask-in").value = ""; ask(q); });
})();
