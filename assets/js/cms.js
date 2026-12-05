/* AI Academy CMS — editorial workflow UI.
   Same workflow rules as the backend (backend/src/modules/cms/workflow.ts).
   Live mode: talks to /api/v1/cms. Demo mode: localStorage. */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = AIA.store;
  const toast = (m) => { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2600); };

  /* ---------- Model ---------- */
  const RANK = { author: 1, editor: 2, publisher: 3, admin: 4 };
  const STATUS = { draft: "Draft", in_review: "In review", changes_requested: "Changes requested", approved: "Approved", scheduled: "Scheduled", published: "Published", archived: "Archived" };
  const PILL = { draft: "", in_review: "warn", changes_requested: "bad", approved: "ok", scheduled: "warn", published: "ok", archived: "" };
  const TRANSITIONS = {
    submit:          { from: ["draft", "changes_requested"], to: "in_review", min: "author", label: "Submit for review" },
    request_changes: { from: ["in_review"], to: "changes_requested", min: "editor", label: "Request changes", needsNote: true },
    approve:         { from: ["in_review"], to: "approved", min: "editor", label: "Approve" },
    publish:         { from: ["approved"], to: "published", min: "publisher", label: "Publish now" },
    schedule:        { from: ["approved"], to: "scheduled", min: "publisher", label: "Schedule", needsDate: true },
    unschedule:      { from: ["scheduled"], to: "approved", min: "publisher", label: "Cancel schedule" },
    unpublish:       { from: ["published"], to: "draft", min: "publisher", label: "Unpublish" },
    archive:         { from: ["draft", "published", "approved"], to: "archived", min: "publisher", label: "Archive" },
    restore:         { from: ["archived"], to: "draft", min: "editor", label: "Restore to draft" }
  };
  const editableBy = (status, role) => ({ draft: 1, changes_requested: 1, in_review: 2, approved: 3, published: 3, scheduled: 3, archived: 9 }[status] <= RANK[role]);

  const TYPES = {
    page: { label: "Pages", fields: [["title", "Title", "text", true], ["slug", "URL slug", "slug", true], ["summary", "Summary", "textarea"], ["body", "Body (Markdown)", "markdown", true]] },
    post: { label: "Blog posts", fields: [["title", "Title", "text", true], ["slug", "URL slug", "slug", true], ["summary", "Summary", "textarea", true], ["tags", "Tags, comma-separated", "text"], ["body", "Body (Markdown)", "markdown", true]] },
    program: { label: "Programs", fields: [["title", "Name", "text", true], ["slug", "URL slug", "slug", true], ["weeks", "Length in weeks", "number", true], ["price_inr", "Fee in ₹ (incl. GST)", "number", true], ["summary", "Who it's for", "textarea", true], ["body", "Details (Markdown)", "markdown"]] },
    module: { label: "Modules", fields: [["title", "Title", "text", true], ["number", "Module number", "number", true], ["days", "Days", "number", true], ["summary", "First learning objective", "textarea", true], ["body", "Lesson notes (Markdown)", "markdown"]] },
    faq: { label: "FAQs", fields: [["title", "Question", "text", true], ["body", "Answer (Markdown)", "markdown", true], ["order", "Sort order", "number"]] },
    testimonial: { label: "Testimonials", fields: [["title", "Person's name", "text", true], ["role", "Role and company", "text", true], ["body", "Quote", "textarea", true], ["consent", "Written consent to publish is on file", "checkbox", true]] }
  };
  const SEO = true;

  /* ---------- Storage adapters ---------- */
  const KEY = "aia.cms.entries", AUDIT = "aia.cms.audit";
  const nowISO = () => new Date().toISOString();
  const uid = () => (crypto.randomUUID?.() || Math.random().toString(36).slice(2));

  function seed() {
    if (S.get(KEY)) return;
    const mk = (type, data, status, by = "editor@aiacademy.in") => ({ id: uid(), type, locale: "en", status, data, seo: { title: "", description: "" }, publishAt: null, revisions: [{ at: nowISO(), by, data }], notes: [], updatedAt: nowISO(), updatedBy: by });
    S.set(KEY, [
      mk("page", { title: "Home", slug: "", summary: "Landing page", body: "# Learn to work with AI by doing real work.\n\nSixteen weeks, fifty modules, one portfolio." }, "published"),
      mk("page", { title: "For companies", slug: "enterprise", summary: "Partner options", body: "# See how someone works before you hire them." }, "published"),
      mk("post", { title: "Why we don't give grades", slug: "why-no-grades", summary: "Portfolios tell employers more than a percentage.", tags: "assessment, portfolio", body: "Grades compress a semester of work into one number. **Portfolios don't.**\n\n- They show process\n- They show judgment\n- They can be verified" }, "in_review", "author@aiacademy.in"),
      mk("program", { title: "Full Program", slug: "full", weeks: 16, price_inr: 75000, summary: "For graduates and IT professionals moving into AI-heavy roles.", body: "" }, "published"),
      mk("faq", { title: "Is placement guaranteed?", body: "No, and be wary of anyone who promises it.", order: 3 }, "published"),
      mk("faq", { title: "Can I pay in instalments?", body: "Yes. No-cost EMI over 3, 6 or 9 months through Razorpay.", order: 6 }, "draft", "author@aiacademy.in"),
      mk("testimonial", { title: "Pilot learner (placeholder)", role: "To be added after cohort 1", body: "Real quotes only, with written consent.", consent: false }, "draft")
    ]);
    S.set(AUDIT, [{ at: nowISO(), who: "system", action: "seeded demo content" }]);
  }

  const demoStore = {
    async list(type) { return S.get(KEY, []).filter(e => e.type === type); },
    async get(id) { return S.get(KEY, []).find(e => e.id === id); },
    async save(entry) {
      const all = S.get(KEY, []); const i = all.findIndex(e => e.id === entry.id);
      if (i >= 0) all[i] = entry; else all.unshift(entry);
      S.set(KEY, all); return entry;
    },
    async audit() { return S.get(AUDIT, []); },
    async log(who, action) { const a = S.get(AUDIT, []); a.unshift({ at: nowISO(), who, action }); S.set(AUDIT, a.slice(0, 300)); }
  };
  /* Live adapter: maps the API's shapes (uppercase statuses, authorId/createdAt) onto the UI's. */
  const fromApi = (e) => ({
    ...e,
    status: String(e.status || "DRAFT").toLowerCase(),
    updatedBy: e.updatedBy || "",
    notes: (e.notes || []).map(n => ({ by: n.authorEmail || n.authorId, at: n.createdAt, text: n.text, action: n.action })),
    revisions: (e.revisions || []).slice().reverse().map(r => ({ id: r.id, at: r.createdAt, by: r.authorId }))
  });
  const liveStore = {
    list: async (type) => (await AIA.request(`/cms/entries?type=${encodeURIComponent(type)}`)).map(fromApi),
    get: async (id) => fromApi(await AIA.request(`/cms/entries/${id}`)),
    save: (e) => e._new
      ? AIA.request(`/cms/entries`, { method: "POST", body: { type: e.type, locale: e.locale, data: e.data, seo: e.seo } })
      : AIA.request(`/cms/entries/${e.id}`, { method: "PATCH", body: { data: e.data, seo: e.seo, locale: e.locale, version: e.version } }),
    transition: (id, action, body) => AIA.request(`/cms/entries/${id}/transitions/${action}`, { method: "POST", body }),
    restore: (id, revId, version) => AIA.request(`/cms/entries/${id}/revisions/${revId}/restore`, { method: "POST", body: { version } }),
    audit: () => AIA.request(`/cms/audit`),
    log: async () => {}
  };
  const store = AIA.live ? liveStore : demoStore;

  /* ---------- Session ---------- */
  let user = S.get("aia.cms.user", null);
  let type = "page", filter = "all", q = "";

  function showApp() {
    $("#signin").hidden = true; $("#cms").hidden = false;
    $("#cms-who").innerHTML = `Signed in as<br><b style="color:var(--ink)">${esc(user.email)}</b><br>${esc(user.role[0].toUpperCase() + user.role.slice(1))}`;
    renderNav(); list();
  }
  if (AIA.live) { $("#si-role-wrap").hidden = true; $("#si-note").textContent = "Signed-in sessions expire after 15 minutes of inactivity."; $("#si-pass").value = ""; }
  $("#signin-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("#si-email").value.trim(), password = $("#si-pass").value;
    try {
      if (AIA.live) {
        const r = await AIA.request("/auth/login", { method: "POST", body: { email, password } });
        S.set("aia.token", r.accessToken); user = { email, role: r.user.cmsRole || "author" };
      } else user = { email, role: $("#si-role").value };
      S.set("aia.cms.user", user); seed(); showApp();
    } catch (err) { const s = $("#si-status"); s.className = "form-status bad"; s.textContent = err.message; }
  });
  $("#signout").addEventListener("click", () => { S.set("aia.cms.user", null); S.set("aia.token", null); location.reload(); });

  /* ---------- Navigation ---------- */
  function renderNav() {
    $("#cms-nav").innerHTML = Object.entries(TYPES).map(([k, t]) => `<a href="#" data-type="${k}" ${k === type ? 'aria-current="page"' : ""}><span>${t.label}</span></a>`).join("")
      + `<span class="group">Governance</span><a href="#" data-type="_audit" ${type === "_audit" ? 'aria-current="page"' : ""}><span>Audit log</span></a>`;
    $$("#cms-nav a").forEach(a => a.addEventListener("click", (e) => { e.preventDefault(); type = a.dataset.type; filter = "all"; renderNav(); type === "_audit" ? audit() : list(); }));
    $("#new-entry").hidden = type === "_audit";
  }

  /* ---------- List ---------- */
  async function list() {
    $("#cms-title").textContent = TYPES[type].label;
    const items = (await store.list(type)).filter(e => (filter === "all" || e.status === filter) && (!q || JSON.stringify(e.data).toLowerCase().includes(q.toLowerCase())));
    const counts = (await store.list(type)).reduce((a, e) => (a[e.status] = (a[e.status] || 0) + 1, a), {});
    $("#cms-main").innerHTML = `
      <div class="cms-toolbar">
        <div class="tabs" role="group" aria-label="Filter by status">
          <button class="tab" type="button" data-f="all" aria-pressed="${filter === "all"}">All</button>
          ${Object.entries(STATUS).filter(([k]) => counts[k]).map(([k, v]) => `<button class="tab" type="button" data-f="${k}" aria-pressed="${filter === k}">${v} (${counts[k]})</button>`).join("")}
        </div>
        <label class="search"><span class="visually-hidden">Search entries</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input type="search" id="cms-q" value="${esc(q)}" placeholder="Search"></label>
      </div>
      ${items.length ? `<div class="panel" style="overflow-x:auto"><table class="tbl"><thead><tr><th>Title</th><th>Status</th><th>Locale</th><th>Last edited</th><th>By</th></tr></thead><tbody>
        ${items.map(e => `<tr><td><a href="#" data-open="${e.id}"><b>${esc(e.data.title || "Untitled")}</b></a>${e.data.slug != null ? `<br><span class="muted">/${esc(e.data.slug)}</span>` : ""}</td><td><span class="pill ${PILL[e.status]}">${STATUS[e.status]}</span>${e.publishAt && e.status === "scheduled" ? `<br><span class="muted">${new Date(e.publishAt).toLocaleString("en-IN")}</span>` : ""}</td><td>${e.locale}</td><td>${new Date(e.updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td><td class="muted">${esc(e.updatedBy)}</td></tr>`).join("")}
      </tbody></table></div>` : `<div class="panel empty-state"><h2>No ${TYPES[type].label.toLowerCase()} ${filter !== "all" ? `with status “${STATUS[filter]}”` : "yet"}</h2><p class="read">Create the first one; it starts as a draft that only editors can see.</p><button class="btn btn-primary mt-1" type="button" data-new>New entry</button></div>`}`;
    $$("[data-f]").forEach(b => b.addEventListener("click", () => { filter = b.dataset.f; list(); }));
    $$("[data-open]").forEach(a => a.addEventListener("click", (e) => { e.preventDefault(); edit(a.dataset.open); }));
    $$("[data-new]").forEach(b => b.addEventListener("click", () => edit(null)));
    let t; $("#cms-q").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { q = e.target.value; list().then(() => { const i = $("#cms-q"); i.focus(); i.setSelectionRange(q.length, q.length); }); }, 200); });
  }
  $("#new-entry").addEventListener("click", () => edit(null));

  /* ---------- Editor ---------- */
  const slugify = (s) => s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 80);
  function md(src) {
    const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*(.+?)\*/g, "<i>$1</i>").replace(/`(.+?)`/g, "<code>$1</code>")
      .replace(/\[(.+?)\]\((https?:\/\/[^\s)]+|\/[^\s)]*)\)/g, '<a href="$2" rel="noopener">$1</a>');
    return String(src || "").split(/\n{2,}/).map(b => {
      if (/^#{1,3} /.test(b)) { const l = b.match(/^#+/)[0].length; return `<h${l + 1}>${inline(b.replace(/^#+ /, ""))}</h${l + 1}>`; }
      if (/^[-*] /m.test(b)) return `<ul>${b.split("\n").filter(Boolean).map(l => `<li>${inline(l.replace(/^[-*] /, ""))}</li>`).join("")}</ul>`;
      return `<p>${inline(b).replace(/\n/g, "<br>")}</p>`;
    }).join("");
  }

  async function edit(id) {
    const isNew = !id;
    const e = isNew ? { _new: true, id: uid(), type, locale: "en", status: "draft", data: {}, seo: { title: "", description: "" }, publishAt: null, revisions: [], notes: [] } : await store.get(id);
    const T = TYPES[e.type]; const canEdit = editableBy(e.status, user.role);
    $("#cms-title").textContent = isNew ? `New ${T.label.replace(/s$/, "").toLowerCase()}` : (e.data.title || "Untitled");
    const field = ([k, label, kind, req]) => {
      const v = e.data[k] ?? ""; const dis = canEdit ? "" : "disabled";
      if (kind === "markdown") return `<div class="field full"><label for="f-${k}">${label}${req ? "" : " (optional)"}</label><div class="md-split"><textarea id="f-${k}" data-k="${k}" ${dis} ${req ? "required" : ""}>${esc(v)}</textarea><div class="md-preview read" id="pv-${k}" aria-label="Preview">${md(v)}</div></div></div>`;
      if (kind === "textarea") return `<div class="field full"><label for="f-${k}">${label}${req ? "" : " (optional)"}</label><textarea id="f-${k}" data-k="${k}" ${dis} ${req ? "required" : ""}>${esc(v)}</textarea></div>`;
      if (kind === "checkbox") return `<label class="consent full" style="color:var(--ink)"><input type="checkbox" id="f-${k}" data-k="${k}" ${v ? "checked" : ""} ${dis}><span>${label}</span></label>`;
      return `<div class="field"><label for="f-${k}">${label}${req ? "" : " (optional)"}</label><input id="f-${k}" data-k="${k}" type="${kind === "number" ? "number" : "text"}" value="${esc(v)}" ${dis} ${req ? "required" : ""}>${kind === "slug" ? `<span class="muted">aiacademy.in/${e.type === "post" ? "blog/" : ""}<span id="slug-pv">${esc(v)}</span></span>` : ""}</div>`;
    };
    const actions = Object.entries(TRANSITIONS).filter(([, t]) => t.from.includes(e.status) && RANK[user.role] >= RANK[t.min]);
    $("#cms-main").innerHTML = `
      <p style="margin-bottom:1rem"><a href="#" id="back">All ${T.label.toLowerCase()}</a></p>
      <div class="cms-edit">
        <form class="panel form" id="entry-form" novalidate>
          ${!canEdit ? `<p class="callout full" style="margin:0">You can't edit entries that are ${STATUS[e.status].toLowerCase()} as ${user.role}. ${e.status === "in_review" ? "An editor can make changes or send it back." : ""}</p>` : ""}
          ${T.fields.map(field).join("")}
          <div class="field"><label for="f-locale">Language</label><select id="f-locale" ${canEdit ? "" : "disabled"}>${[["en", "English"], ["hi", "Hindi"], ["ta", "Tamil"], ["te", "Telugu"]].map(([c, n]) => `<option value="${c}" ${e.locale === c ? "selected" : ""}>${n}</option>`).join("")}</select></div>
          ${SEO && ["page", "post", "program"].includes(e.type) ? `
          <fieldset class="full seo"><legend>Search and sharing</legend>
            <div class="field"><label for="seo-title">SEO title <span class="muted" id="c-title"></span></label><input id="seo-title" value="${esc(e.seo.title)}" maxlength="70" ${canEdit ? "" : "disabled"}></div>
            <div class="field"><label for="seo-desc">Meta description <span class="muted" id="c-desc"></span></label><textarea id="seo-desc" maxlength="170" ${canEdit ? "" : "disabled"}>${esc(e.seo.description)}</textarea></div>
            <div class="serp" aria-label="Search result preview"><span class="u">aiacademy.in › ${esc(e.data.slug || "")}</span><span class="t" id="serp-t"></span><span class="d" id="serp-d"></span></div>
          </fieldset>` : ""}
          <p class="form-status full" id="ed-status" role="alert"></p>
          ${canEdit ? `<div class="full" style="display:flex;gap:.5rem;flex-wrap:wrap"><button class="btn btn-primary" type="submit">${isNew ? "Create draft" : "Save changes"}</button>${e.status === "published" ? `<span class="muted" style="align-self:center">Saving moves this back to draft. The live version stays up until it's republished.</span>` : ""}</div>` : ""}
        </form>
        <aside class="grid" style="align-content:start">
          <section class="panel"><h2>Status</h2><p><span class="pill ${PILL[e.status]}">${STATUS[e.status]}</span></p>
            ${!isNew && actions.length ? `<div class="wf">${actions.map(([k, t]) => `<button class="btn ${k === "publish" || k === "approve" || k === "submit" ? "btn-primary" : "btn-quiet"} btn-sm" type="button" data-act="${k}">${t.label}</button>`).join("")}</div>
              <div class="field mt-1"><label for="wf-note">Note for the next person (required to request changes)</label><textarea id="wf-note" rows="2"></textarea></div>
              ${actions.some(([, t]) => t.needsDate) ? `<div class="field mt-1"><label for="wf-date">Publish at (IST)</label><input id="wf-date" type="datetime-local"></div>` : ""}`
              : `<p class="muted mt-1">${isNew ? "Create the draft to start the review workflow." : `No actions available to a${user.role === "author" ? "n" : ""} ${user.role} at this stage.`}</p>`}
          </section>
          ${e.notes?.length ? `<section class="panel"><h2>Review notes</h2><ul class="list">${e.notes.slice().reverse().map(n => `<li style="grid-template-columns:1fr"><span><b>${esc(n.by)}</b> <span class="muted">${new Date(n.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span><br><span class="read">${esc(n.text)}</span></span></li>`).join("")}</ul></section>` : ""}
          ${e.revisions?.length ? `<section class="panel"><h2>Revisions</h2><ul class="list">${e.revisions.slice().reverse().slice(0, 8).map((r, i, arr) => `<li style="grid-template-columns:1fr auto"><span><b>${new Date(r.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</b><br><span class="muted">${esc(r.by)}</span></span>${i > 0 && canEdit ? `<button class="btn btn-quiet btn-sm" type="button" data-rev="${e.revisions.length - 1 - i}">Restore</button>` : `<span class="muted">Current</span>`}</li>`).join("")}</ul></section>` : ""}
        </aside>
      </div>`;

    $("#back").addEventListener("click", (ev) => { ev.preventDefault(); list(); });
    // live previews & counters
    $$("textarea[data-k]").forEach(t => t.addEventListener("input", () => { const pv = $(`#pv-${t.dataset.k}`); if (pv) pv.innerHTML = md(t.value); }));
    const title = $("#f-title"), slug = $("#f-slug");
    if (title && slug) title.addEventListener("input", () => { if (isNew || !e.data.slug) { slug.value = slugify(title.value); $("#slug-pv").textContent = slug.value; } });
    if (slug) slug.addEventListener("input", () => { slug.value = slugify(slug.value); $("#slug-pv").textContent = slug.value; });
    const seoUpd = () => {
      const st = $("#seo-title"); if (!st) return; const sd = $("#seo-desc");
      $("#c-title").textContent = `${st.value.length}/60`; $("#c-desc").textContent = `${sd.value.length}/160`;
      $("#c-title").style.color = st.value.length > 60 ? "var(--danger)" : ""; $("#c-desc").style.color = sd.value.length > 160 ? "var(--danger)" : "";
      $("#serp-t").textContent = st.value || ($("#f-title")?.value || "Untitled") + " | AI Academy by AK";
      $("#serp-d").textContent = sd.value || $("#f-summary")?.value || "Add a meta description so search results show a useful summary.";
    };
    $$("#seo-title, #seo-desc, #f-title, #f-summary").forEach(i => i.addEventListener("input", seoUpd)); seoUpd();

    const collect = () => {
      const data = { ...e.data };
      $$("[data-k]").forEach(i => { const k = i.dataset.k; data[k] = i.type === "checkbox" ? i.checked : i.type === "number" ? (i.value === "" ? "" : Number(i.value)) : i.value.trim(); });
      return data;
    };
    const validate = (data, forPublish) => {
      const errs = [];
      T.fields.forEach(([k, label, kind, req]) => { if (req && kind !== "checkbox" && (data[k] === "" || data[k] == null)) errs.push(`${label} is required.`); });
      if (data.slug != null && data.slug !== "" && !/^[a-z0-9-]+$/.test(data.slug)) errs.push("URL slug can only contain lowercase letters, numbers and hyphens.");
      if (forPublish && e.type === "testimonial" && !data.consent) errs.push("Testimonials can't be published without written consent on file.");
      if (forPublish && e.seo && ["page", "post", "program"].includes(e.type) && (e.seo.description || "").length > 160) errs.push("Meta description is longer than 160 characters.");
      return errs;
    };
    const showErr = (errs) => { const s = $("#ed-status"); if (!errs.length) { s.className = "form-status full"; return true; } s.className = "form-status bad full"; s.innerHTML = errs.map(esc).join("<br>"); return false; };

    const form = $("#entry-form");
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault(); if (!canEdit) return;
      const data = collect(); if (!showErr(validate(data, false))) return;
      e.data = data; e.locale = $("#f-locale").value;
      if ($("#seo-title")) e.seo = { title: $("#seo-title").value.trim(), description: $("#seo-desc").value.trim() };
      if (!AIA.live) {
        if (e.status === "published") { e.published = e.published || e.revisions.at(-1)?.data; e.status = "draft"; }
        e.revisions.push({ at: nowISO(), by: user.email, data }); e.updatedAt = nowISO(); e.updatedBy = user.email; delete e._new;
      }
      try { const saved = await store.save(e); await store.log(user.email, `${isNew ? "created" : "edited"} ${e.type} “${data.title}”`); toast(isNew ? "Draft created." : "Changes saved."); edit(saved.id || e.id); }
      catch (err) { showErr([err.message]); }
    });

    $$("[data-act]").forEach(b => b.addEventListener("click", async () => {
      const act = b.dataset.act, t = TRANSITIONS[act], note = $("#wf-note")?.value.trim(), date = $("#wf-date")?.value;
      if (t.needsNote && !note) { showErr(["Add a note saying what needs to change."]); $("#wf-note").focus(); return; }
      if (t.needsDate && (!date || new Date(date) <= new Date())) { showErr(["Choose a publish time in the future."]); $("#wf-date").focus(); return; }
      if ((act === "publish" || act === "schedule" || act === "approve") && !showErr(validate(e.data, true))) return;
      const lastSubmit = [...(e.notes || [])].reverse().find(n => n.action === "submit");
      if (act === "approve" && user.role !== "admin" && lastSubmit?.by === user.email) { showErr(["Someone other than the author needs to approve this."]); return; }
      try {
        if (AIA.live) await store.transition(e.id, act, { note: note || undefined, publishAt: date ? new Date(date).toISOString() : undefined });
        else {
          e.status = t.to; if (t.needsDate) e.publishAt = new Date(date).toISOString(); if (act === "unschedule") e.publishAt = null;
          if (act === "publish") { e.published = e.data; e.publishedAt = nowISO(); }
          if (note || act === "submit") e.notes.push({ at: nowISO(), by: user.email, action: act, text: note || "Submitted for review" });
          e.updatedAt = nowISO(); e.updatedBy = user.email; await store.save(e);
          await store.log(user.email, `${t.label.toLowerCase()}: ${e.type} “${e.data.title}”`);
        }
        toast(`${STATUS[t.to]}.`); edit(e.id);
      } catch (err) { showErr([err.message]); }
    }));
    $$("[data-rev]").forEach(b => b.addEventListener("click", async () => {
      const r = e.revisions[Number(b.dataset.rev)];
      if (AIA.live) {
        try { await liveStore.restore(e.id, r.id, e.version); toast("Revision restored as a new draft."); edit(e.id); }
        catch (err) { showErr([err.message]); }
        return;
      }
      T.fields.forEach(([k]) => { const i = $(`#f-${k}`); if (!i) return; if (i.type === "checkbox") i.checked = !!r.data[k]; else i.value = r.data[k] ?? ""; i.dispatchEvent(new Event("input")); });
      toast("Revision loaded. Save to keep it.");
    }));
    $("#cms-main").focus();
  }

  async function audit() {
    $("#cms-title").textContent = "Audit log";
    if (RANK[user.role] < RANK.editor) { $("#cms-main").innerHTML = `<div class="panel"><p class="read">The audit log is visible to editors and above.</p></div>`; return; }
    const rows = await store.audit();
    $("#cms-main").innerHTML = `<div class="panel" style="overflow-x:auto"><p class="muted" style="margin-bottom:1rem">Every change to content and workflow is recorded and kept for 7 years. Entries can't be edited or deleted.</p><table class="tbl"><thead><tr><th>When</th><th>Who</th><th>What</th></tr></thead><tbody>${rows.map(r => `<tr><td style="white-space:nowrap">${new Date(r.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td><td>${esc(r.who)}</td><td>${esc(r.action)}</td></tr>`).join("")}</tbody></table></div>`;
  }

  if (user) { seed(); showApp(); }
})();
