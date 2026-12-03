/* Marketing pages: header, nav, sticky CTA, hero "try it", unlock list, readiness quiz,
   pricing controls, module map, ROI calculator, small-business package builder, lead forms. */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cfg = window.AIA_CONFIG || {};
  const toast = (m) => { const t = $("#toast"); if (!t) return; t.textContent = m; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2600); };
  window.AIA_TOAST = toast;

  // Header + sticky mobile CTA
  const header = $(".site-header"), sticky = $("#sticky-cta");
  const onScroll = () => { header?.classList.toggle("scrolled", scrollY > 8); sticky?.classList.toggle("show", scrollY > 520); };
  onScroll(); addEventListener("scroll", onScroll, { passive: true });

  const toggle = $(".nav-toggle"), nav = $("#nav");
  if (toggle && nav) {
    toggle.addEventListener("click", () => { const o = nav.classList.toggle("open"); toggle.setAttribute("aria-expanded", String(o)); });
    $$("a", nav).forEach(a => a.addEventListener("click", () => { nav.classList.remove("open"); toggle.setAttribute("aria-expanded", "false"); }));
  }
  $$("[data-year]").forEach(el => el.textContent = new Date().getFullYear());

  // ---------- Hero: try the tutor without signing up ----------
  const tryBox = $("#try");
  if (tryBox && window.AIA) {
    const log = $(".try-body", tryBox), form = $(".try-form", tryBox), input = $("input", form), nudge = $(".try-nudge", tryBox);
    let turns = 0;
    const add = (cls, text) => { const p = document.createElement("p"); p.className = `msg ${cls}`; p.textContent = text; log.appendChild(p); log.scrollTop = log.scrollHeight; };
    const ask = async (q) => {
      $(".try-chips", tryBox)?.remove();
      add("me", q); turns++;
      const t = document.createElement("div"); t.className = "typing"; t.innerHTML = "<i></i><i></i><i></i>"; log.appendChild(t);
      const r = await AIA.tutor({ message: q, mode: "EXPLAIN", language: "en" }).catch(() => ({ reply: "The tutor is busy. Try again in a moment." }));
      t.remove(); add("ai", r.reply);
      if (turns >= 1) nudge.classList.add("show");
    };
    $$(".try-chips button", tryBox).forEach(b => b.addEventListener("click", () => ask(b.textContent)));
    form.addEventListener("submit", (e) => { e.preventDefault(); const q = input.value.trim(); if (!q) return; input.value = ""; ask(q); });
  }

  // ---------- Unlock more ----------
  $$("[data-unlock]").forEach(btn => btn.addEventListener("click", () => {
    const more = $(btn.dataset.unlock); if (!more) return;
    const open = more.hidden; more.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    btn.textContent = open ? "Show fewer" : btn.dataset.label;
  }));

  // ---------- AI readiness quiz ----------
  const quiz = $("#quiz");
  if (quiz) {
    const Q = [
      { q: "How often do you use AI tools at work today?", a: [["Never or almost never", 0], ["A few times a month", 1], ["Weekly", 2], ["Every day", 3]] },
      { q: "When AI gives you a confident answer, you…", a: [["Usually use it as is", 0], ["Sometimes double-check", 1], ["Check facts and numbers", 2], ["Test it against cases I know", 3]] },
      { q: "Have you automated any part of your work with AI?", a: [["No", 0], ["I've tried, it didn't stick", 1], ["One or two small things", 2], ["Several workflows", 3]] },
      { q: "Could you build a simple app or agent with AI help?", a: [["No idea where to start", 0], ["Maybe with a tutorial", 1], ["Yes, something basic", 2], ["Yes, and ship it", 3]] }
    ];
    let i = 0, score = 0;
    const card = $(".quiz-card", quiz), bar = $(".quiz-progress i", quiz);
    const render = () => {
      bar.style.width = `${(i / Q.length) * 100}%`;
      if (i < Q.length) {
        card.querySelector(".quiz-body").innerHTML = `<p class="muted">Question ${i + 1} of ${Q.length}</p><h3 class="quiz-q">${Q[i].q}</h3><div class="quiz-opts">${Q[i].a.map(([t, v]) => `<button type="button" data-v="${v}">${t}</button>`).join("")}</div>`;
        $$(".quiz-opts button", card).forEach(b => b.addEventListener("click", () => { score += Number(b.dataset.v); i++; render(); }));
        return;
      }
      const pct = Math.round((score / (Q.length * 3)) * 100);
      const [level, plan, href, note] = pct < 35 ? ["Getting started", "Start with Free, then Pro", "signup.html#plan=free", "You'll get the most from the foundations: how models work, where they fail, and prompting that gets usable answers first time."]
        : pct < 70 ? ["Ready to level up", "Pro is your best next step", "signup.html#plan=pro", "You use AI already. Pro unlocks automation, the multi-model playground and building your first app."]
        : ["Ready to lead", "Career Cohort will stretch you", "signup.html#plan=cohort", "You're ahead of most. The cohort adds real company briefs, agents, and a portfolio that proves it."];
      card.querySelector(".quiz-body").innerHTML = `<div class="quiz-result"><p class="muted">Your AI readiness</p><p class="score">${pct}/100</p><h3 class="quiz-q" style="margin-top:.6rem">${level}. ${plan}.</h3><p class="prose" style="font-size:1rem">${note}</p>
        <div style="display:flex;gap:.6rem;flex-wrap:wrap;margin-top:1.2rem"><a class="btn btn-primary" href="${href}">Start my 7-day free trial</a><button class="btn btn-quiet" type="button" id="quiz-again">Retake</button></div></div>`;
      $("#quiz-again").addEventListener("click", () => { i = 0; score = 0; render(); });
    };
    render();
  }

  // ---------- Pricing controls ----------
  const tiersEl = $("[data-tiers]");
  if (tiersEl && window.AIA_PLANS) {
    const P = window.AIA_PLANS; let cur = P.guessCurrency(), period = "month";
    const ids = tiersEl.dataset.tiers ? tiersEl.dataset.tiers.split(",") : undefined;
    const draw = () => {
      P.renderTiers(tiersEl, { cur, period, ids });
      $$("[data-cur]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.cur === cur)));
      $$("[data-period]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.period === period)));
      const t = P.TEAMS.price[cur]; const tp = $("#teams-price"); if (tp) tp.textContent = `${P.fmt(t[period === "year" ? "year" : "month"], cur)} per seat / month`;
      $$("[data-cur-note]").forEach(n => n.textContent = cur === "INR" ? "Prices in INR include 18% GST. Pay by UPI, card, net banking or no-cost EMI." : "Prices in USD exclude local taxes. Pay by international card, Apple Pay or Google Pay.");
    };
    $$("[data-cur]").forEach(b => b.addEventListener("click", () => { cur = b.dataset.cur; try { localStorage.setItem("aia.currency", cur); } catch {} draw(); }));
    $$("[data-period]").forEach(b => b.addEventListener("click", () => { period = b.dataset.period; draw(); }));
    draw();
  }

  // ---------- Module map (learners page) ----------
  const map = $("#module-map");
  if (map && window.AIA) {
    AIA.curriculum().then(({ parts, modules }) => {
      const rows = $(".map-rows", map);
      const cap = { num: $(".map-caption .num", map), title: $(".map-caption .title", map), meta: $(".map-caption .meta", map) };
      const show = (m) => {
        cap.num.textContent = String(m.n).padStart(2, "0"); cap.title.textContent = m.title;
        cap.meta.textContent = `${parts[m.part - 1].name}, ${m.days} days${m.capstone ? ", project" : ""}`;
        $$(".tile", map).forEach(t => t.classList.toggle("is-active", Number(t.dataset.n) === m.n));
      };
      parts.forEach(p => {
        const row = document.createElement("div"); row.className = "map-row"; row.setAttribute("role", "group"); row.setAttribute("aria-label", `Part ${p.n}: ${p.name}`);
        row.innerHTML = `<div class="part"><b>${p.name}</b>${p.weeks} weeks</div>`;
        modules.filter(m => m.part === p.n).forEach(m => {
          const b = document.createElement("button"); b.className = "tile" + (m.capstone ? " capstone" : ""); b.type = "button"; b.dataset.n = m.n; b.style.setProperty("--i", m.n); b.textContent = m.n;
          b.setAttribute("aria-label", `Module ${m.n}: ${m.title}`);
          b.addEventListener("mouseenter", () => show(m)); b.addEventListener("focus", () => show(m));
          b.addEventListener("click", () => { location.href = `curriculum.html#module-${m.n}`; });
          row.appendChild(b);
        });
        rows.appendChild(row);
      });
      map.classList.add("intro"); show(modules[4]);
    });
  }

  // ---------- ROI calculator (companies) ----------
  const calc = $("#roi");
  if (calc) {
    const f = (id) => Number($(`#${id}`, calc).value);
    const upd = () => {
      const people = f("roi-people"), hours = f("roi-hours"), cost = f("roi-cost");
      $$("output", calc).forEach(o => { const src = $(`#${o.htmlFor}`, calc); o.textContent = o.dataset.fmt === "inr" ? "₹" + Number(src.value).toLocaleString("en-IN") : src.value; });
      const hoursYear = people * hours * 46; const value = hoursYear * cost;
      $("#roi-hours-out").textContent = Math.round(hoursYear).toLocaleString("en-IN") + " hours";
      $("#roi-value-out").textContent = "₹" + Math.round(value / 100000).toLocaleString("en-IN") + " lakh";
    };
    $$("input", calc).forEach(i => i.addEventListener("input", upd)); upd();
  }

  // ---------- Small business package builder ----------
  const builder = $("#builder");
  if (builder) {
    const max = 2, out = $("#builder-status", builder);
    const upd = () => {
      const picked = $$("input[type=checkbox]:checked", builder);
      $$("input[type=checkbox]", builder).forEach(i => { i.disabled = !i.checked && picked.length >= max; i.closest("label").style.opacity = i.disabled ? .5 : 1; });
      out.textContent = picked.length === max ? `Your package: ${picked.map(p => p.dataset.name).join(" + ")}.` : `Pick ${max - picked.length} more.`;
      const hidden = $("#sb-picks"); if (hidden) hidden.value = picked.map(p => p.dataset.name).join(", ");
    };
    $$("input[type=checkbox]", builder).forEach(i => i.addEventListener("change", upd)); upd();
  }

  // ---------- Email capture → signup ----------
  $$("form[data-trial]").forEach(f => f.addEventListener("submit", (e) => {
    e.preventDefault(); const email = $("input[type=email]", f).value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { toast("Enter an email address like name@example.com."); return; }
    try { sessionStorage.setItem("aia.email", email); } catch {}
    location.href = `signup.html#plan=${f.dataset.trial || "pro"}`;
  }));

  // ---------- Lead forms (apply, partner, small business) ----------
  $$("form[data-lead]").forEach(form => {
    const status = $(".form-status", form);
    const rules = {
      name: v => v.trim().length >= 2 || "Enter your full name.",
      email: v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || "Enter an email address like name@example.com.",
      phone: v => !v || /^[+\d][\d\s-]{7,16}$/.test(v) || "Enter a phone number with country code, e.g. +91 98765 43210.",
      background: v => v.trim().length >= 20 || "Tell us a little more, at least 20 characters."
    };
    const check = (field) => { const r = rules[field.name]?.(field.value); if (r === undefined) return true; const okk = r === true; field.setAttribute("aria-invalid", String(!okk)); const err = $(`#${field.id}-err`); if (err) err.textContent = okk ? "" : r; return okk; };
    $$("input, textarea", form).forEach(f => f.addEventListener("blur", () => check(f)));
    form.addEventListener("submit", async (e) => {
      e.preventDefault(); status.className = "form-status";
      const bad = $$("input, textarea", form).filter(f => rules[f.name]).find(f => !check(f));
      if (bad) { bad.focus(); return; }
      const consent = $("[name=consent]", form);
      if (consent && !consent.checked) { status.className = "form-status bad"; status.textContent = "Tick the consent box so we can contact you."; return; }
      if ($("[name=website]", form)?.value) return;
      const btn = $("button[type=submit]", form), label = btn.textContent; btn.disabled = true; btn.textContent = "Sending…";
      const data = Object.fromEntries(new FormData(form)); delete data.website; data.program = data.program || form.dataset.lead; data.source = "website";
      try {
        const r = await AIA.apply(data);
        status.className = "form-status ok";
        status.textContent = r.demo ? `Saved on this device (demo mode). To send it now, email ${cfg.contactEmail}.` : (form.dataset.done || "Received. We'll reply within 2 working days.");
        form.reset();
      } catch (err) { status.className = "form-status bad"; status.textContent = `${err.message} You can also email ${cfg.contactEmail}.`; }
      finally { btn.disabled = false; btn.textContent = label; }
    });
  });
})();
