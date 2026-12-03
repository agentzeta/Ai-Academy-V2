/* Thin API client with a demo fallback.
   With AIA_CONFIG.apiBase set, calls go to the real backend (/api/v1/*).
   Without it, a local demo adapter answers from bundled data + localStorage. */
(function () {
  const cfg = window.AIA_CONFIG || {};
  const live = Boolean(cfg.apiBase);
  const TOKEN_KEY = "aia.token";

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
  };

  async function request(path, { method = "GET", body, signal } = {}) {
    const headers = { "Content-Type": "application/json", "Accept": "application/json" };
    const token = store.get(TOKEN_KEY, null);
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(cfg.apiBase.replace(/\/$/, "") + "/api/v1" + path, {
      method, headers, body: body ? JSON.stringify(body) : undefined, credentials: "include", signal
    });
    const json = await res.json().catch(() => ({ success: false, error: { code: "BAD_JSON", message: "The server sent an unreadable response." } }));
    if (!res.ok || json.success === false) {
      const err = new Error(json.error?.message || `Request failed (${res.status})`);
      err.code = json.error?.code; err.details = json.error?.details; err.status = res.status;
      throw err;
    }
    return json.data;
  }

  let curriculumCache;
  async function curriculum() {
    if (!curriculumCache) {
      const base = document.querySelector('meta[name="aia-root"]')?.content || ".";
      curriculumCache = fetch(`${base}/assets/data/curriculum.json`).then(r => r.json());
    }
    return curriculumCache;
  }

  const wait = (ms) => new Promise(r => setTimeout(r, ms));

  /* ---------- Demo tutor: rule-based so the UI is explorable offline ---------- */
  const tutorScripts = {
    SOCRATIC: (q) => `Good question to sit with. Before I answer: what do you think happens to "${q.slice(0, 60)}${q.length > 60 ? "…" : ""}" if the model has never seen a similar example? Try writing one sentence predicting the output, then we'll test it in the playground.`,
    EXPLAIN: (q) => `Here's the short version. A language model predicts the next token from patterns in its training data, so it is strongest where those patterns are dense and weakest on rare facts, fresh events and precise arithmetic. For "${q.slice(0, 50)}", that means you should verify any specific number or citation it gives you.`,
    DEBUG: () => `Paste the smallest snippet that still fails, plus the exact error. I'll ask you to predict what each line does first — most bugs show up when the prediction and the output disagree.`,
    REVIEW: () => `I'll review against the module rubric: clarity of the problem, evidence used, how you used AI, and what you'd change. Paste your draft and say which criterion you're least sure about.`,
    STUDY_PLAN: () => `You have 4 days left on this module. Suggested plan: today, re-do the failure-mode exercise (45 min); tomorrow, draft your capability map; day 3, peer review; day 4, present. Want me to put these in your calendar?`
  };
  const indic = {
    hi: "मैं आपकी मदद करूँगा। पहले बताइए — आपको क्या लगता है, मॉडल यहाँ गलती क्यों कर सकता है?",
    ta: "நான் உதவுகிறேன். முதலில் சொல்லுங்கள் — மாதிரி இங்கே ஏன் தவறு செய்யக்கூடும் என்று நினைக்கிறீர்கள்?",
    te: "నేను సహాయం చేస్తాను. ముందుగా చెప్పండి — మోడల్ ఇక్కడ ఎందుకు తప్పు చేయవచ్చని మీరు అనుకుంటున్నారు?"
  };

  const cannedAnswers = {
    "weekend project": "Build a \"meeting-notes to action list\" tool. Saturday: a simple web page where you paste notes; send them to an LLM API with a prompt asking for owners, deadlines and open questions as JSON. Sunday: render the JSON as a checklist, add a copy-to-email button, and deploy it free on Vercel or GitHub Pages with a serverless function holding your key. Next step: write the prompt first and test it on three real sets of notes.",
    "rag in plain english": "RAG means the model looks things up before it answers. Example: an HR bot. You split your leave policy into short chunks and store them in a search index. When someone asks \"How many sick days do I get?\", the app finds the 3 most relevant chunks and pastes them into the prompt with the question. The model answers from those chunks, and can cite them, instead of guessing from memory.",
    "summarises a csv": "import pandas as pd\n\ndf = pd.read_csv(\"data.csv\")\nprint(f\"Rows: {len(df)}, columns: {len(df.columns)}\")\nprint(df.describe(include=\"all\").T[[\"count\", \"unique\", \"mean\", \"min\", \"max\"]])\nprint(\"Missing values:\", df.isna().sum().to_dict())\n\nNext step: send df.describe().to_string() to an LLM and ask for three plain-English insights, then check each one against the numbers.",
    "usable first draft": "Give the model four things: who it's for, what it must include, what to avoid, and the format. For example: \"Write a 120-word update for our Tier-2 merchants on instant refunds. Lead with the benefit, one example, end with how to turn it on. Plain English.\" Module 5 turns this into a reusable template you'll use daily.",
    "computer-use agent": "It can operate a browser or desktop like you would: open sites, fill forms, copy data between apps and file the result. Good first jobs are repetitive ones you can check quickly, like pulling 30 invoices into a sheet. In Module 41 you'll set one up with guardrails so it asks before anything irreversible.",
    "without knowing how to code": "Yes. You describe the app, an AI coding tool writes it, and you test and steer. In Module 13 learners ship a working web app in a day. The skill we teach is checking what the AI built, so it actually works for your users."
  };

  const demoModels = {
    claude: { label: "Claude", tone: (p) => `I'd approach "${p.slice(0, 48)}${p.length > 48 ? "…" : ""}" in three steps: clarify the goal and audience, draft a structure, then pressure-test it against one counter-example. Here is a first pass at the structure, with assumptions marked so you can correct them.` },
    gpt: { label: "GPT", tone: (p) => `Sure — here's a concise answer to "${p.slice(0, 48)}${p.length > 48 ? "…" : ""}". 1) Define success. 2) List constraints. 3) Produce the draft. 4) Review for gaps. Let me know if you want a longer version or a table.` },
    gemini: { label: "Gemini", tone: (p) => `Overview: "${p.slice(0, 48)}${p.length > 48 ? "…" : ""}" touches on planning and evaluation. Key considerations include scope, data you already have, and how you'll check the output. Next, I can generate options and compare them.` }
  };

  const demo = {
    async apply(payload) {
      await wait(500);
      const list = store.get("aia.applications", []);
      list.push({ ...payload, id: crypto.randomUUID?.() || String(Date.now()), createdAt: new Date().toISOString() });
      store.set("aia.applications", list);
      return { id: list.at(-1).id, status: "received", demo: true };
    },
    async tutor({ message, mode = "SOCRATIC", language = "en" }) {
      await wait(650 + Math.random() * 500);
      const canned = Object.entries(cannedAnswers).find(([k]) => message.toLowerCase().includes(k));
      if (canned && language === "en") return { reply: canned[1], mode, demo: true };
      const text = language !== "en" && indic[language] ? indic[language] : (tutorScripts[mode] || tutorScripts.SOCRATIC)(message);
      return { reply: text, mode, tokens: { input: Math.ceil(message.length / 4), output: Math.ceil(text.length / 4) }, demo: true };
    },
    async compare({ prompt, models }) {
      await wait(900);
      return {
        results: models.map(m => ({
          model: m, label: demoModels[m].label, output: demoModels[m].tone(prompt),
          latencyMs: 600 + Math.round(Math.random() * 900), tokens: { input: Math.ceil(prompt.length / 4), output: 70 + Math.round(Math.random() * 40) }
        })), demo: true
      };
    },
    async rate(payload) { const r = store.get("aia.ratings", []); r.push({ ...payload, at: Date.now() }); store.set("aia.ratings", r); return { saved: true }; }
  };

  const liveApi = {
    apply: (p) => request("/leads", { method: "POST", body: p }),
    tutor: (p) => request("/ai/chat", { method: "POST", body: p }),
    compare: (p) => request("/ai/compare", { method: "POST", body: p }),
    rate: (p) => request("/ai/rate", { method: "POST", body: p })
  };

  window.AIA = { live, request, curriculum, store, ...(live ? liveApi : demo) };
})();
