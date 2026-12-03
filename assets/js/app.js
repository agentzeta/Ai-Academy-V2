/* AI Academy learner app — hash-routed single page app (no build step).
   Roles: learner, wizard (facilitator), company (hiring partner). */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const view = $("#view"), title = $("#view-title"), nav = $("#app-nav"), side = $("#side");
  const S = AIA.store;
  let data;

  const icon = {
    today: '<path d="M3 10h18M7 3v4M17 3v4"/><rect x="3" y="5" width="18" height="16" rx="2"/>',
    learn: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2V5z"/><path d="M4 19a2 2 0 012-2h13"/>',
    tutor: '<path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z"/>',
    playground: '<path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="16" r="3"/>',
    portfolio: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2"/>',
    careers: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
    review: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>',
    cohort: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14c2.8 0 5 1.8 5 4.5"/>',
    talent: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    briefs: '<path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
    library: '<path d="M4 19V5a2 2 0 012-2h3v18H6a2 2 0 01-2-2zM9 3h4v18H9zM15 4l3.5-1 3 17-3.5 1z"/>',
    billing: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>'
  };
  const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon[k]}</svg>`;

  const roles = {
    learner: { name: "Priya Raman", initials: "PR", home: "today", nav: [["today", "Today"], ["learn", "Learn"], ["tutor", "Tutor"], ["playground", "Playground"], ["library", "Learning materials"], ["portfolio", "Portfolio"], ["careers", "Careers"], ["billing", "Plan and billing"], ["settings", "Privacy and data"]] },
    wizard: { name: "Arjun Mehta", initials: "AM", home: "review", nav: [["review", "Review queue"], ["cohort", "My cohort"], ["playground", "Playground"], ["settings", "Privacy and data"]] },
    company: { name: "Meera Iyer, Razorpay", initials: "MI", home: "talent", nav: [["talent", "Talent search"], ["briefs", "Project briefs"], ["settings", "Privacy and data"]] }
  };
  let role = S.get("aia.role", "learner");

  const toast = (msg) => { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2600); };

  /* ---------- Learner state ---------- */
  const CURRENT_MODULE = 5;
  const done = () => S.get("aia.done", { "1": [0, 1, 2, 3, 4, 5], "2": [0, 1, 2, 3, 4, 5, 6, 7], "3": [0, 1, 2, 3, 4, 5, 6], "4": [0, 1, 2, 3, 4, 5, 6], "5": [0, 1] });
  const setDone = (n, i) => { const d = done(); d[n] = [...new Set([...(d[n] || []), i])]; S.set("aia.done", d); };
  const lessonsOf = (m) => m.sessions.length ? m.sessions : (m.schedule.length ? m.schedule.map(s => s.replace(/^Day [\d-]+: /, "")) : ["Overview"]);
  const progressOf = (m) => { const l = lessonsOf(m).length; return Math.min(100, Math.round(((done()[m.n] || []).length / l) * 100)); };

  /* ---------- Plan state (demo: stored locally; live: GET /billing/me) ---------- */
  const PLAN_NAMES = { free: "Free", pro: "Pro", cohort: "Career Cohort", executive: "Executive" };
  const plan = () => S.get("aia.plan", "pro");
  const trialDaysLeft = () => { const t = S.get("aia.trialStart", Date.now() - 3 * 86_400_000); return Math.max(0, 7 - Math.floor((Date.now() - t) / 86_400_000)); };
  const onTrial = () => plan() === "pro" && !S.get("aia.paid", false);
  const isPaidPlan = () => plan() !== "free";
  const cur = () => (window.AIA_PLANS ? AIA_PLANS.guessCurrency() : "USD");
  const money = (n) => (window.AIA_PLANS ? AIA_PLANS.fmt(n, cur()) : "$" + n);

  function trialBar() {
    document.querySelector(".trial-bar")?.remove();
    if (role !== "learner") return;
    let html = "";
    if (plan() === "free") html = `<span><b>You're on Free.</b> Unlock all 50 modules, three models side by side and the technical library.</span><a class="btn btn-primary btn-sm" href="signup.html#plan=pro&step=plan">Start 7-day free trial</a>`;
    else if (onTrial()) html = `<span><b>${trialDaysLeft()} days left in your Pro trial.</b> Keep everything for ${money(cur() === "INR" ? 999 : 19)} a month, or save 35% yearly.</span><a class="btn btn-primary btn-sm" href="#/billing">Go Pro now</a>`;
    if (!html) return;
    const bar = document.createElement("div"); bar.className = "trial-bar"; bar.innerHTML = html;
    document.querySelector(".main").prepend(bar);
  }

  /* ---------- Views ---------- */
  const views = {};

  views.today = () => {
    const m = data.modules[CURRENT_MODULE - 1];
    const overall = Math.round(data.modules.reduce((a, x) => a + progressOf(x), 0) / data.modules.length);
    const heat = Array.from({ length: 48 }, (_, i) => i > 44 ? 0 : [0, 1, 2, 3, 4, 3, 2, 4][(i * 7) % 8]);
    return `
    <div class="grid">
      <section class="welcome">
        <div><h2>Good afternoon, Priya.</h2><p>You're on day 2 of Prompt Engineering Fundamentals. Today's goal: rewrite ten weak prompts and log what changed in the output.</p></div>
        <a class="btn btn-sun" href="#/learn/${m.n}">Continue module ${m.n}</a>
      </section>
      <div class="grid g-3">
        <div class="panel stat"><span class="muted">Program progress</span><b>${overall}%</b><div class="bar"><i style="width:${overall}%"></i></div><span class="muted">Week 2 of 16</span></div>
        <div class="panel stat"><span class="muted">Portfolio pieces</span><b>4</b><span class="muted">2 verified, 2 in review</span></div>
        <div class="panel stat"><span class="muted">Learning streak</span><b>11 days</b><div class="heat" aria-label="Activity for the last 48 days">${heat.map(v => `<i data-v="${v}"></i>`).join("")}</div></div>
      </div>
      <div class="grid g-main">
        <section class="panel"><h2>This week</h2><ul class="list">
          <li><span class="dot done"></span><span><b>Module 4 capstone</b><br><span class="muted">Communication piece, presented to cohort</span></span><span class="when">Done Mon</span></li>
          <li><span class="dot live"></span><span><b>Live session: anatomy of a good prompt</b><br><span class="muted">With Arjun Mehta, Pod Kaveri</span></span><span class="when">Today 18:30</span></li>
          <li><span class="dot"></span><span><b>Exercise: rewrite 10 bad prompts</b><br><span class="muted">Submit with before-and-after outputs</span></span><span class="when">Due Thu</span></li>
          <li><span class="dot"></span><span><b>Peer review for Rahul</b><br><span class="muted">Module 4 communication piece</span></span><span class="when">Due Fri</span></li>
          <li><span class="dot"></span><span><b>Capstone: prompt workflow for a business problem</b><br><span class="muted">Brief from a partner fintech</span></span><span class="when">Due Sat</span></li>
        </ul></section>
        <section class="panel"><h2>Feedback waiting for you</h2>
          <p class="read">"Your capability map is sharp on language tasks but thin on where models fail with numbers. Add two failure cases with arithmetic and it's ready to verify."</p>
          <p class="muted mt-1">Arjun Mehta on Module 1, AI Capability Map</p>
          <a class="btn btn-quiet btn-sm mt-1" href="#/portfolio">Open in portfolio</a>
        </section>
      </div>
      <section class="panel"><h2>Your path</h2>
        ${data.parts.map(p => { const mods = data.modules.filter(x => x.part === p.n); const pr = Math.round(mods.reduce((a, x) => a + progressOf(x), 0) / mods.length);
          return `<div style="display:grid;grid-template-columns:11rem 1fr 3rem;gap:1rem;align-items:center;padding:.45rem 0"><span>${esc(p.name)}</span><div class="bar ${p.n === 1 ? "sun" : ""}"><i style="width:${pr}%"></i></div><span class="muted" style="text-align:right">${pr}%</span></div>`; }).join("")}
      </section>
    </div>`;
  };

  views.learn = (n = CURRENT_MODULE, li) => {
    const m = data.modules[Math.max(1, Math.min(50, Number(n))) - 1];
    const lessons = lessonsOf(m); const d = done()[m.n] || [];
    const idx = li != null ? Number(li) : Math.min(d.length, lessons.length - 1);
    const lesson = lessons[idx];
    const ex = m.exercises[idx % Math.max(1, m.exercises.length)];
    title.textContent = `Module ${m.n}: ${m.title}`;
    return `
    <div class="learn">
      <nav class="toc panel" aria-label="Lessons in this module">
        <p class="muted" style="margin-bottom:.6rem">${esc(data.parts[m.part - 1].name)}, ${m.days} days</p>
        <ol>${lessons.map((l, i) => `<li><button type="button" data-lesson="${i}" ${i === idx ? 'aria-current="step"' : ""}><span class="check ${d.includes(i) ? "on" : ""}"></span><span>${esc(l)}</span></button></li>`).join("")}</ol>
        <div class="bar mt-1"><i style="width:${progressOf(m)}%"></i></div>
        <p class="muted" style="margin-top:.4rem">${progressOf(m)}% complete</p>
        <div style="display:flex;gap:.4rem;margin-top:1rem">
          ${m.n > 1 ? `<a class="btn btn-quiet btn-sm" href="#/learn/${m.n - 1}" aria-label="Previous module, ${m.n - 1}">Previous</a>` : ""}
          ${m.n < 50 ? `<a class="btn btn-quiet btn-sm" href="#/learn/${m.n + 1}" aria-label="Next module, ${m.n + 1}">Next module</a>` : ""}
        </div>
      </nav>
      <article class="lesson">
        <span class="chip">Lesson ${idx + 1} of ${lessons.length}</span>
        <h2>${esc(lesson)}</h2>
        <div class="read">
          <p>${esc(lessonIntro(m, lesson))}</p>
          <p>By the end of this lesson you should be able to ${esc((m.objectives[idx % m.objectives.length] || "").replace(/^./, c => c.toLowerCase()))}. Work through the example, then try the exercise in the playground before asking the tutor.</p>
          ${m.n === 5 && idx === 0 ? `<pre><code>Weak:   "Write about our product launch."

Better: "You're writing for our customers in Tier-2 cities who
         already use UPI. In 120 words, announce the launch of
         instant refunds. Lead with the benefit, include one
         example, end with how to turn it on. Plain English,
         no exclamation marks."</code></pre>` : ""}
          <div class="callout"><b>Exercise.</b> ${esc(ex || "Apply today's idea to a task from your own work and note what the AI got right and wrong.")}</div>
          <p>When you're done, mark the lesson complete. Your facilitator sees your exercise notes, not your tutor conversation.</p>
        </div>
        <div style="display:flex;gap:.6rem;flex-wrap:wrap;margin-top:1.5rem">
          <button class="btn btn-primary" type="button" id="complete" data-n="${m.n}" data-i="${idx}">${d.includes(idx) ? "Completed" : "Mark lesson complete"}</button>
          <a class="btn btn-quiet" href="#/playground">Try it in the playground</a>
        </div>
        <section class="panel mt-2"><h2>How this module is assessed</h2><ul class="read" style="margin:0;padding-left:1.1rem">${m.assessment.map(a => `<li>${esc(a)}</li>`).join("")}</ul></section>
      </article>
      <div class="tutor">${chatHTML(`Module ${m.n}`)}</div>
    </div>`;
  };

  function lessonIntro(m, lesson) {
    const map = {
      "Anatomy of a Good Prompt": "A good prompt does the work a good brief does for a colleague: it says who the output is for, what it must contain, what it must avoid, and what form it should take. Most weak prompts are missing two of those four.",
      "The Architecture of Intelligence": "A large language model turns text into tokens, maps each token into a space of meanings, and predicts what comes next, one token at a time. Everything it does well and badly follows from that one mechanism."
    };
    return map[lesson] || `${lesson} is one of the building blocks of ${m.title.toLowerCase()}. We'll look at how practitioners actually use it, where AI speeds it up, and where human judgment still decides the outcome.`;
  }

  function chatHTML(ctx) {
    return `<section class="chat" aria-label="AI tutor">
      <div class="chat-head"><b>Tutor</b>
        <span style="display:flex;gap:.4rem">
          <label class="visually-hidden" for="t-mode">Mode</label>
          <select id="t-mode"><option value="SOCRATIC">Socratic</option><option value="EXPLAIN">Explain</option><option value="DEBUG">Debug</option><option value="REVIEW">Review my work</option><option value="STUDY_PLAN">Study plan</option></select>
          <label class="visually-hidden" for="t-lang">Language</label>
          <select id="t-lang"><option value="en">English</option><option value="hi">हिन्दी</option><option value="ta">தமிழ்</option><option value="te">తెలుగు</option></select>
        </span></div>
      <div class="chat-log" id="chat-log" aria-live="polite">
        <p class="msg ai">Hi Priya. I'm your tutor for ${esc(ctx)}. I'll usually answer with a question first, so you do the thinking. What are you working on?</p>
      </div>
      <form class="chat-form" id="chat-form">
        <label class="visually-hidden" for="chat-in">Message the tutor</label>
        <textarea id="chat-in" rows="1" placeholder="Ask about this lesson…"></textarea>
        <button class="btn btn-primary btn-sm" type="submit">Send</button>
      </form>
      <p class="chat-foot">The tutor won't give assignment answers. It can be wrong, so check anything you rely on.</p>
    </section>`;
  }

  views.tutor = () => `<div style="max-width:820px;height:calc(100dvh - 140px)">${chatHTML("Module 5, Prompt Engineering Fundamentals")}</div>`;

  const templates = [
    ["Explain to a novice", "Explain how a payment gateway works to a shop owner in Jaipur who has never used one. Use one analogy and keep it under 150 words."],
    ["Critique a plan", "Here is our plan to roll out an AI chatbot for customer support in six weeks. List the three biggest risks and what you'd check first."],
    ["Structured output", "Extract the company name, amount and due date from this invoice text and return JSON with keys company, amount_inr, due_date."],
    ["Find the flaw", "A study found that people who use AI tools earn more. Therefore, using AI tools increases income. What's wrong with this reasoning?"]
  ];

  views.playground = () => {
    const limit = plan() === "free" ? 10 : 200;
    const usage = { calls: Math.min(S.get("aia.usage", { calls: 37 }).calls, plan() === "free" ? 6 : 999), limit };
    return `
    <div class="grid">
      <section class="panel pg-input">
        <div class="templates" aria-label="Prompt templates">${templates.map(([k], i) => `<button type="button" data-tpl="${i}">${esc(k)}</button>`).join("")}</div>
        <label class="visually-hidden" for="pg-prompt">Prompt</label>
        <textarea id="pg-prompt" placeholder="Write a prompt, or pick a template above.">${esc(templates[0][1])}</textarea>
        <div class="pg-controls">
          <fieldset class="toggles" style="border:0;padding:0;margin:0"><legend class="visually-hidden">Models to compare</legend>
            <label class="toggle"><input type="checkbox" name="model" value="claude" checked> Claude</label>
            <label class="toggle"><input type="checkbox" name="model" value="gpt" ${isPaidPlan() ? "checked" : "disabled"}> GPT${isPaidPlan() ? "" : " (Pro)"}</label>
            <label class="toggle"><input type="checkbox" name="model" value="gemini" ${isPaidPlan() ? "checked" : "disabled"}> Gemini${isPaidPlan() ? "" : " (Pro)"}</label>
          </fieldset>
          <button class="btn btn-primary" id="run" type="button">Run on selected models</button>
        </div>
      </section>
      <div class="grid g-3" id="pg-out"><p class="muted" style="grid-column:1/-1">Outputs appear here side by side. Pick the best one and say why; that judgment is the skill Module 15 builds.</p></div>
      <section class="panel"><h2>Your usage today</h2>
        <div class="usage"><span>${usage.calls} of ${usage.limit} calls today on ${PLAN_NAMES[plan()]}${onTrial() ? " (trial)" : ""}</span><span class="muted">Resets at midnight IST</span></div>
        <div class="bar mt-1 ${usage.calls / usage.limit > .8 ? "sun" : ""}"><i id="usage-bar" style="width:${(usage.calls / usage.limit) * 100}%"></i></div>
      </section>
    </div>`;
  };

  views.portfolio = () => {
    const items = [
      ["Module 1", "AI Capability Map: retail banking", "Maps 24 banking tasks by how reliably current models handle them, with 10 documented failure modes.", "verified", "a91f3c07e2b4"],
      ["Module 2", "Meta-learning playbook", "A one-page system for learning a new domain in 72 hours, tested on Indian tax law basics.", "verified", "5d0e88b1c4af"],
      ["Module 3", "Decision memo: vendor selection", "Evaluated an AI-generated vendor recommendation, found two flawed assumptions, and reversed the call.", "review", ""],
      ["Module 4", "Explainer: UPI refunds for merchants", "Same message written for merchants, engineers and the press, with notes on what AI drafted.", "review", ""]
    ];
    const skills = [["Prompt design", 72], ["Critical evaluation", 64], ["Written communication", 81], ["Research synthesis", 58], ["AI ethics", 49]];
    return `
    <div class="grid g-main">
      <div class="grid">
        ${items.map(([mod, t, d, st, h]) => `<article class="panel artifact"><span class="kind">${mod}</span><h3>${esc(t)}</h3><p class="read">${esc(d)}</p>
          ${st === "verified" ? `<span class="verify"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12l5 5 9-10"/></svg>Verified credential, hash sha256:${h}…</span>` : `<span class="pill warn">In facilitator review</span>`}</article>`).join("")}
      </div>
      <div class="grid" style="align-content:start">
        <section class="panel"><h2>Public profile</h2><p class="read">Your portfolio is visible to hiring partners as <b>Learner #A-0412</b> until you choose to share your name.</p>
          <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:1rem"><button class="btn btn-primary btn-sm" type="button" data-toast="Link copied: aiacademy.in/p/A-0412">Copy share link</button><button class="btn btn-quiet btn-sm" type="button" data-toast="PDF export started">Export PDF</button></div></section>
        <section class="panel"><h2>Skills, from reviewed work</h2><div class="skills">${skills.map(([s, v]) => `<div class="row"><span>${s}</span><div class="bar"><i style="width:${v}%"></i></div><span class="muted">${v < 55 ? "Developing" : v < 75 ? "Proficient" : "Strong"}</span></div>`).join("")}</div></section>
      </div>
    </div>`;
  };

  const jobs = [
    { t: "AI Operations Intern", c: "A Bengaluru fintech", type: "Internship, 3 months", loc: "Bengaluru, hybrid", pay: "₹35,000/month", score: 91, why: { skills: 92, domain: 95, location: 100, salary: 85, culture: 80, availability: 90 } },
    { t: "Prompt workflow project", c: "A D2C retail brand", type: "Project brief, 3 weeks", loc: "Remote", pay: "Stipend ₹15,000", score: 86, why: { skills: 90, domain: 70, location: 100, salary: 80, culture: 85, availability: 100 } },
    { t: "Junior AI Analyst", c: "A Mumbai private bank", type: "Full-time", loc: "Mumbai", pay: "₹8–10 LPA", score: 74, why: { skills: 78, domain: 90, location: 40, salary: 90, culture: 70, availability: 80 } }
  ];
  const weights = { skills: .30, domain: .20, location: .15, salary: .15, culture: .10, availability: .10 };

  views.careers = () => `
    <div class="grid">
      <p class="read" style="max-width:70ch">Matches are scored on six factors from your portfolio and preferences. Company names are shown once they accept an introduction.</p>
      ${jobs.map((j, i) => `<article class="panel" style="display:grid;grid-template-columns:1fr auto;gap:1rem">
        <div><h3 style="font-size:var(--t-lg)">${esc(j.t)}</h3><p class="muted">${esc(j.c)}, ${esc(j.type)}, ${esc(j.loc)}, ${esc(j.pay)}</p>
          <details style="margin-top:.6rem"><summary class="muted" style="cursor:pointer">Why this match</summary>
            <div class="skills" style="margin-top:.8rem">${Object.entries(j.why).map(([k, v]) => `<div class="row"><span style="text-transform:capitalize">${k} (${weights[k] * 100}%)</span><div class="bar"><i style="width:${v}%"></i></div><span class="muted">${v}</span></div>`).join("")}</div>
          </details></div>
        <div style="text-align:right"><div class="score" style="font-size:var(--t-2xl)">${j.score}</div><span class="muted">match</span><br><button class="btn btn-primary btn-sm mt-1" type="button" data-apply="${i}">Request introduction</button></div>
      </article>`).join("")}
      <section class="panel"><h2>Practice interview</h2><p class="read">A 15-minute mock interview for the AI Operations role, with feedback on structure and examples. Available from week 6.</p></section>
    </div>`;

  const queue = [
    { who: "Priya R.", mod: 1, item: "AI Capability Map", ai: 82, status: "Needs your review", fb: "Strong coverage of language tasks with clear examples. Failure modes are well documented for summarisation and translation, but arithmetic and date reasoning are missing. Suggest adding two numeric failure cases before verification." },
    { who: "Rahul K.", mod: 4, item: "Communication piece", ai: 68, status: "Needs your review", fb: "The executive version leads with the conclusion, which works. The engineer version buries the key constraint in paragraph three. The press version uses jargon (\"LLM-based orchestration\") that the brief asked to avoid." },
    { who: "Ananya S.", mod: 3, item: "Decision memo", ai: 77, status: "Re-review requested", fb: "Identifies the anchoring bias in the AI recommendation and quantifies its effect. Recommendation is reasonable but the confidence level isn't stated." }
  ];

  views.review = () => `
    <div class="grid">
      <p class="read" style="max-width:72ch">AI drafts a score and feedback against the rubric. Nothing reaches a learner until you approve or rewrite it.</p>
      ${queue.map((q, i) => `<article class="panel" id="rv-${i}">
        <div style="display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap"><div><h3 style="font-size:var(--t-lg)">${esc(q.who)}, Module ${q.mod}: ${esc(q.item)}</h3><span class="pill ${q.status.startsWith("Re") ? "warn" : ""}">${q.status}</span></div>
          <label class="muted" style="display:grid;gap:.3rem">Score<input type="number" min="0" max="100" value="${q.ai}" style="width:5.5rem;font:inherit;padding:.4rem .5rem;border-radius:7px;border:1.5px solid var(--mist)"></label></div>
        <label class="muted" style="display:block;margin-top:1rem" for="fb-${i}">Feedback (AI draft, edit freely)</label>
        <textarea id="fb-${i}" style="width:100%;min-height:96px;font:inherit;font-family:var(--font-read);padding:.8rem;border-radius:8px;border:1.5px solid var(--mist);margin-top:.35rem">${esc(q.fb)}</textarea>
        <div style="display:flex;gap:.5rem;margin-top:.8rem;flex-wrap:wrap"><button class="btn btn-primary btn-sm" type="button" data-approve="${i}">Approve and send</button><button class="btn btn-quiet btn-sm" type="button" data-toast="Returned to learner with a request for changes">Ask for changes</button></div>
      </article>`).join("")}
    </div>`;

  views.cohort = () => {
    const rows = [["Priya Raman", 38, 11, "On track", "ok"], ["Rahul Kumar", 22, 2, "Missed 2 sessions", "bad"], ["Ananya Singh", 35, 7, "On track", "ok"], ["Vikram Das", 27, 0, "No activity for 4 days", "warn"], ["Fatima Sheikh", 41, 14, "Ahead", "ok"], ["Karthik N.", 30, 5, "On track", "ok"]];
    return `<div class="grid">
      <div class="grid g-3"><div class="panel stat"><span class="muted">Pod Kaveri</span><b>6 learners</b></div><div class="panel stat"><span class="muted">Average progress</span><b>32%</b></div><div class="panel stat"><span class="muted">Need attention</span><b>2</b></div></div>
      <section class="panel" style="overflow-x:auto"><h2>Learners</h2><table class="tbl"><thead><tr><th>Name</th><th>Progress</th><th>Streak</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map(([n, p, s, st, c]) => `<tr><td>${n}</td><td style="min-width:140px"><div class="bar"><i style="width:${p}%"></i></div></td><td>${s} days</td><td><span class="pill ${c}">${st}</span></td><td><button class="btn btn-quiet btn-sm" type="button" data-toast="Check-in message drafted for ${n.split(" ")[0]}">Check in</button></td></tr>`).join("")}
      </tbody></table></section></div>`;
  };

  views.talent = () => {
    const people = [["A-0412", "Prompt design, research synthesis", "Fintech, BFSI", "Bengaluru", 4, 91], ["A-0388", "Coding with AI, data analysis", "E-commerce", "Remote", 6, 87], ["A-0451", "AI governance, legal research", "Legal, compliance", "Mumbai", 5, 83], ["A-0397", "Marketing, creative direction", "D2C, media", "Delhi NCR", 3, 79]];
    return `<div class="grid">
      <section class="panel" style="display:flex;gap:.75rem;flex-wrap:wrap;align-items:end">
        <label style="display:grid;gap:.3rem;flex:1;min-width:220px" class="muted">Skills<input value="prompt design, analysis" style="font:inherit;padding:.6rem .7rem;border-radius:8px;border:1.5px solid var(--mist)"></label>
        <label style="display:grid;gap:.3rem" class="muted">Domain<select style="font:inherit;padding:.6rem;border-radius:8px;border:1.5px solid var(--mist)"><option>Any</option><option>Fintech</option><option>E-commerce</option></select></label>
        <label style="display:grid;gap:.3rem" class="muted">Location<select style="font:inherit;padding:.6rem;border-radius:8px;border:1.5px solid var(--mist)"><option>Any</option><option>Bengaluru</option><option>Remote</option></select></label>
        <button class="btn btn-primary" type="button" data-toast="4 learners match">Search</button>
      </section>
      <section class="panel" style="overflow-x:auto"><h2>Anonymised portfolios</h2><table class="tbl"><thead><tr><th>Learner</th><th>Strongest skills</th><th>Domain</th><th>Location</th><th>Verified pieces</th><th>Match</th><th></th></tr></thead><tbody>
      ${people.map(([id, s, d, l, v, m]) => `<tr><td><b>${id}</b></td><td>${s}</td><td>${d}</td><td>${l}</td><td>${v}</td><td class="score">${m}</td><td><button class="btn btn-quiet btn-sm" type="button" data-toast="Introduction requested for ${id}">Request introduction</button></td></tr>`).join("")}
      </tbody></table><p class="muted mt-1">Names and contact details are shared only after the learner accepts.</p></section></div>`;
  };

  views.briefs = () => `<div class="grid g-main">
    <section class="panel"><h2>Post a project brief</h2>
      <form id="brief-form" class="form" style="grid-template-columns:1fr">
        <div class="field"><label for="b-title">Title</label><input id="b-title" required value="Reduce refund-related support tickets"></div>
        <div class="field"><label for="b-desc">Problem and what good looks like</label><textarea id="b-desc" required>About 30% of our support tickets ask where a refund is. We want three AI-assisted options to cut that, each with a rough cost and a way to measure it.</textarea></div>
        <div class="field"><label for="b-weeks">Timeline</label><select id="b-weeks"><option>2 weeks</option><option selected>3 weeks</option><option>4 weeks</option></select></div>
        <div><button class="btn btn-primary" type="submit">Submit brief for scoping</button></div>
      </form></section>
    <section class="panel"><h2>Your briefs</h2><ul class="list">
      <li><span class="dot live"></span><span><b>Merchant onboarding FAQ assistant</b><br><span class="muted">Team of 5, week 2 of 3</span></span><span class="pill">In progress</span></li>
      <li><span class="dot done"></span><span><b>KYC document triage</b><br><span class="muted">Delivered, rated 4.6 of 5</span></span><span class="pill ok">Complete</span></li>
    </ul></section></div>`;

  views.library = () => {
    const top = (window.__res || []).filter(r => !r.pro).sort((a, b) => b.pop - a.pop).slice(0, 6);
    const tech = (window.__res || []).filter(r => r.pro).slice(0, 3);
    const prog = S.get("aia.res.progress", {});
    return `<div class="grid">
      <section class="welcome"><div><h2>Learn beyond the modules</h2><p>Hand-picked free courses, books and newsletters, matched to Module ${CURRENT_MODULE}. Open them in the reader to keep notes and progress here.</p></div><a class="btn btn-primary" href="resources.html">Open the full library</a></section>
      <section class="panel"><h2>Recommended for this week</h2><div class="grid g-3">${top.map(r => `<article class="panel" style="display:grid;gap:.4rem"><span class="muted">${esc(r.provider)}</span><h3>${esc(r.title)}</h3><p class="muted">${esc(r.time)}, ${esc(r.cost)}</p>${prog[r.id] ? '<span class="pill ok">Completed</span>' : ""}<a class="btn btn-quiet btn-sm" href="reader.html#${r.id}" style="justify-self:start">${r.embed ? "Watch here" : "Open in reader"}</a></article>`).join("")}</div></section>
      <section class="panel"><h2>Technical library ${isPaidPlan() ? "" : '<span class="pill warn">Pro</span>'}</h2><ul class="list">${tech.map(r => `<li><span class="dot ${isPaidPlan() ? "live" : ""}"></span><span><b>${esc(r.title)}</b><br><span class="muted">${esc(r.path)}, ${esc(r.provider)}</span></span>${isPaidPlan() ? `<a class="btn btn-quiet btn-sm" href="reader.html#${r.id}">Start</a>` : `<a class="btn btn-primary btn-sm" href="#/billing">Unlock</a>`}</li>`).join("")}</ul></section>
    </div>`;
  };

  views.billing = () => {
    const p = plan(); const c = cur();
    const P = window.AIA_PLANS;
    const card = (id) => { const x = P.PLANS.find(z => z.id === id); const pr = P.priceOf(x, c, "month"); return `<article class="panel" style="display:grid;gap:.6rem;${x.featured ? "border:2px solid var(--action)" : ""}"><h3 style="font-size:var(--t-lg)">${x.name}</h3><p class="muted">${x.for}</p><p><b style="font-size:var(--t-2xl)">${pr.main}</b> <span class="muted">${pr.per}</span></p><p class="muted">${pr.sub}</p>${id === p && !onTrial() ? '<span class="pill ok">Your plan</span>' : `<a class="btn ${x.featured || id === "pro" ? "btn-primary" : "btn-quiet"} btn-sm" href="${id === "pro" && onTrial() ? "#/billing" : `signup.html#plan=${id}&step=${id === "pro" ? "plan" : "pay"}`}" ${id === "pro" && onTrial() ? 'data-gopro' : ""}>${id === "pro" && onTrial() ? "Keep Pro" : "Choose " + x.name}</a>`}</article>`; };
    return `<div class="grid" style="max-width:1000px">
      <section class="panel"><h2>Your plan</h2>
        <div class="usage"><span><b style="font-size:var(--t-lg)">${PLAN_NAMES[p]}${onTrial() ? " trial" : ""}</b><br><span class="muted">${onTrial() ? `${trialDaysLeft()} days left. You won't be charged unless you choose to keep Pro.` : p === "free" ? "Free forever. Upgrade anytime." : "Active"}</span></span><span class="muted">Currency: ${c}</span></div>
        ${onTrial() ? `<div class="bar mt-1 sun"><i style="width:${((7 - trialDaysLeft()) / 7) * 100}%"></i></div>` : ""}
      </section>
      <div class="plan-cards">${card("pro")}${card("cohort")}${card("executive")}</div>
      <section class="panel"><h2>Payment method</h2><p class="read">${c === "INR" ? "UPI AutoPay or card mandate through Razorpay. You'll get a reminder 24 hours before each charge, and a GST invoice by email." : "International card in USD with 3-D Secure. Receipts are emailed after each payment."}</p>
        <div class="chips">${(c === "INR" ? ["UPI", "RuPay", "Visa", "Mastercard", "Net banking", "No-cost EMI"] : ["Visa", "Mastercard", "Amex", "Apple Pay", "Google Pay"]).map(m => `<span class="chip">${m}</span>`).join("")}</div></section>
      <section class="panel" style="overflow-x:auto"><h2>Invoices</h2>${p === "free" || onTrial() ? '<p class="muted">No invoices yet. They appear here after your first payment.</p>' : `<table class="tbl"><thead><tr><th>Date</th><th>Description</th><th>Amount</th><th></th></tr></thead><tbody><tr><td>3 Dec 2026</td><td>${PLAN_NAMES[p]}</td><td>${money(p === "pro" ? (c === "INR" ? 999 : 19) : P.PLANS.find(z => z.id === p).price[c].once)}</td><td><button class="btn btn-quiet btn-sm" type="button" data-toast="Invoice downloaded">Download</button></td></tr></tbody></table>`}</section>
    </div>`;
  };

  views.settings = () => {
    const c = S.get("aia.consent", { share: false, annotate: false, indic: true, digest: true });
    const row = (k, t, d) => `<div class="switch-row"><div><b>${t}</b><p class="muted" style="margin-top:.2rem;max-width:60ch">${d}</p></div><span class="switch"><input type="checkbox" role="switch" data-consent="${k}" ${c[k] ? "checked" : ""} aria-label="${t}"><span></span></span></div>`;
    return `<div class="grid" style="max-width:820px">
      <section class="panel"><h2>Consent</h2>
        ${row("share", "Include my ratings in anonymised research datasets", "Your preferences between AI answers are stripped of names, places and dates before inclusion. Off by default.")}
        ${row("annotate", "Join the paid annotation track", "Earn ₹10–50 for each accepted annotation task. Requires the setting above.")}
        ${row("indic", "Let the tutor reply in my chosen Indian language", "Conversations in Hindi, Tamil or Telugu are processed the same way as English.")}
        ${row("digest", "Weekly progress email", "A Sunday summary of what's due and feedback you've received.")}
      </section>
      <section class="panel"><h2>Your data</h2><p class="read">Stored in India (AWS Mumbai). You can download everything we hold about you, or ask us to delete it.</p>
        <div style="display:flex;gap:.5rem;margin-top:1rem;flex-wrap:wrap"><button class="btn btn-quiet btn-sm" type="button" data-toast="Export requested. We'll email a download link within 24 hours.">Export my data</button><button class="btn btn-quiet btn-sm" type="button" style="color:var(--danger)" data-toast="Deletion request logged. We'll confirm by email within 30 days.">Request deletion</button></div></section>
    </div>`;
  };

  /* ---------- Behaviours after render ---------- */
  function bindChat() {
    const form = $("#chat-form"); if (!form) return;
    const log = $("#chat-log"), input = $("#chat-in");
    const add = (cls, text) => { const p = document.createElement("p"); p.className = `msg ${cls}`; p.textContent = text; log.appendChild(p); log.scrollTop = log.scrollHeight; return p; };
    input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
    form.addEventListener("submit", async (e) => {
      e.preventDefault(); const text = input.value.trim(); if (!text) return;
      add("me", text); input.value = "";
      const typing = document.createElement("div"); typing.className = "typing"; typing.innerHTML = "<i></i><i></i><i></i>"; typing.setAttribute("aria-label", "Tutor is typing"); log.appendChild(typing); log.scrollTop = log.scrollHeight;
      try { const r = await AIA.tutor({ message: text, mode: $("#t-mode").value, language: $("#t-lang").value, context: { moduleId: CURRENT_MODULE } }); typing.remove(); add("ai", r.reply); }
      catch (err) { typing.remove(); add("ai", `The tutor couldn't reply: ${err.message}. Try again in a moment.`); }
    });
  }

  function bindPlayground() {
    const run = $("#run"); if (!run) return;
    $$("[data-tpl]").forEach(b => b.addEventListener("click", () => { $("#pg-prompt").value = templates[b.dataset.tpl][1]; $("#pg-prompt").focus(); }));
    run.addEventListener("click", async () => {
      const prompt = $("#pg-prompt").value.trim();
      const models = $$('input[name=model]:checked').map(i => i.value);
      const out = $("#pg-out");
      if (!prompt) { toast("Write a prompt first."); return; }
      if (!models.length) { toast("Select at least one model."); return; }
      run.disabled = true; run.textContent = "Running…";
      out.innerHTML = models.map(() => `<div class="panel"><div class="typing"><i></i><i></i><i></i></div></div>`).join("");
      try {
        const r = await AIA.compare({ prompt, models });
        out.innerHTML = r.results.map((x, i) => `<article class="panel out" data-i="${i}"><header><h3>${esc(x.label)}</h3><span class="muted">${(x.latencyMs / 1000).toFixed(1)}s, ${x.tokens.output} tokens</span></header><p class="read">${esc(x.output)}</p>
          <footer><span class="muted">Is this the best answer?</span><button class="btn btn-quiet btn-sm" type="button" data-pick="${i}" data-model="${x.model}">Pick as best</button></footer></article>`).join("");
        const u = S.get("aia.usage", { calls: 37, limit: 200 }); u.calls += models.length; S.set("aia.usage", u);
        const bar = $("#usage-bar"); if (bar) bar.style.width = `${(u.calls / u.limit) * 100}%`;
        $$("[data-pick]", out).forEach(b => b.addEventListener("click", async () => {
          $$(".out", out).forEach(o => o.classList.toggle("picked", o.dataset.i === b.dataset.pick));
          await AIA.rate({ prompt, preferred: b.dataset.model, compared: models });
          toast(S.get("aia.consent", {}).share ? "Preference saved and added to research data." : "Preference saved to your learning log.");
        }));
      } catch (err) { out.innerHTML = `<p class="panel">The comparison didn't run: ${esc(err.message)}</p>`; }
      finally { run.disabled = false; run.textContent = "Run on selected models"; }
    });
  }

  function bindCommon() {
    $$("[data-toast]").forEach(b => b.addEventListener("click", () => toast(b.dataset.toast)));
    $$("[data-lesson]").forEach(b => b.addEventListener("click", () => { const n = location.hash.split("/")[2] || CURRENT_MODULE; location.hash = `#/learn/${n}/${b.dataset.lesson}`; }));
    const c = $("#complete"); if (c) c.addEventListener("click", () => {
      setDone(c.dataset.n, Number(c.dataset.i)); toast("Lesson marked complete.");
      const m = data.modules[c.dataset.n - 1]; const next = Number(c.dataset.i) + 1;
      location.hash = next < lessonsOf(m).length ? `#/learn/${m.n}/${next}` : `#/learn/${m.n}`;
      route();
    });
    $$("[data-apply]").forEach(b => b.addEventListener("click", () => { b.textContent = "Introduction requested"; b.disabled = true; toast("We've asked the company. You'll hear back within 5 working days."); }));
    $$("[data-approve]").forEach(b => b.addEventListener("click", () => { const el = $(`#rv-${b.dataset.approve}`); el.style.opacity = .5; b.textContent = "Sent"; b.disabled = true; toast("Feedback sent to learner."); }));
    $$("[data-consent]").forEach(i => i.addEventListener("change", () => {
      const c = S.get("aia.consent", { share: false, annotate: false, indic: true, digest: true });
      c[i.dataset.consent] = i.checked;
      if (i.dataset.consent === "annotate" && i.checked && !c.share) { c.share = true; const s = $('[data-consent="share"]'); if (s) s.checked = true; }
      if (i.dataset.consent === "share" && !i.checked) { c.annotate = false; const a = $('[data-consent="annotate"]'); if (a) a.checked = false; }
      S.set("aia.consent", c); toast("Setting saved.");
    }));
    const bf = $("#brief-form"); if (bf) bf.addEventListener("submit", e => { e.preventDefault(); toast("Brief submitted. Partnerships will contact you to scope it."); });
  }

  /* ---------- Router ---------- */
  function renderNav() {
    const r = roles[role];
    nav.innerHTML = r.nav.map(([k, label]) => `<a href="#/${k}" data-k="${k}">${svg(k)}<span>${label}</span></a>`).join("");
    $("#who-name").textContent = r.name; $("#who-avatar").textContent = r.initials;
    $("#role").value = role;
  }

  function route() {
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    let key = parts[0] || roles[role].home;
    if (!views[key]) key = roles[role].home;
    const allowed = roles[role].nav.map(n => n[0]).concat(role === "learner" ? ["learn"] : []);
    if (!allowed.includes(key)) {
      // A partner link (e.g. enterprise.html → #/talent) switches to the matching role
      const owner = Object.keys(roles).find(r => roles[r].nav.some(n => n[0] === key));
      if (owner) { role = owner; S.set("aia.role", role); renderNav(); } else key = roles[role].home;
    }
    const label = roles[role].nav.find(n => n[0] === key)?.[1] || "Learn";
    title.textContent = label;
    view.innerHTML = views[key](...parts.slice(1));
    $$("a", nav).forEach(a => a.dataset.k === key ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    document.title = `${title.textContent} | AI Academy by AK`;
    bindChat(); bindPlayground(); bindCommon(); trialBar();
    $$("[data-gopro]").forEach(b => b.addEventListener("click", (e) => { e.preventDefault(); location.href = "signup.html#plan=pro&step=account"; }));
    side.classList.remove("open"); $("#menu-btn").setAttribute("aria-expanded", "false");
    view.scrollTop = 0; document.querySelector(".main").scrollTop = 0;
  }

  $("#menu-btn").addEventListener("click", () => { const o = side.classList.toggle("open"); $("#menu-btn").setAttribute("aria-expanded", String(o)); });
  $("#role").addEventListener("change", (e) => { role = e.target.value; S.set("aia.role", role); renderNav(); location.hash = `#/${roles[role].home}`; });
  window.addEventListener("hashchange", () => { route(); view.focus({ preventScroll: true }); });

  if (!AIA.live) $("#demo-flag").hidden = false;
  const root = document.querySelector('meta[name="aia-root"]')?.content || ".";
  Promise.all([AIA.curriculum(), fetch(`${root}/assets/data/resources.json`).then(r => r.json()).catch(() => [])])
    .then(([d, res]) => { data = d; window.__res = res; renderNav(); route(); });
})();
