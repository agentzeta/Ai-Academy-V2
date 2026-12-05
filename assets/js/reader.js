/* reader.html: moved out of the page so a strict Content Security Policy (script-src 'self') can apply. */
{
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const isPro = () => ["pro", "cohort", "executive"].includes(get("aia.plan", "free"));
  fetch("assets/data/resources.json").then(r => r.json()).then(all => {
    const id = location.hash.slice(1); const r = all.find(x => x.id === id) || all[0];
    document.title = `${r.title} | AI Academy by AK`;
    $("#rd-crumb").textContent = r.title; $("#rd-title").textContent = r.title;
    $("#rd-provider").textContent = `${r.provider}, ${r.level}, ${r.time}`;
    $("#rd-summary").textContent = r.summary; $("#rd-source").href = r.url;
    $("#rd-chips").innerHTML = [r.cost, ...(r.tags || [])].map((t, i) => `<span class="chip ${i === 0 ? "ok" : ""}">${esc(t)}</span>`).join("");
    const frame = $("#rd-frame");
    if (r.pro && !isPro()) {
      frame.innerHTML = `<div style="display:grid;gap:.8rem;justify-items:center;max-width:46ch"><b style="font-size:1.2rem">This study path is part of Pro</b><p class="muted">Get our reading order, plain-English notes and labs for ${esc(r.path)}.</p><a class="btn btn-primary" href="signup.html#plan=pro">Try Pro free for 7 days</a></div>`;
    } else if (r.embed) {
      frame.style.padding = "0";
      frame.innerHTML = `<div class="poster"><svg width="56" height="56" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg><b>Loading video…</b></div><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(r.embed)}?rel=0" title="${esc(r.title)}" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe>`;
    } else {
      frame.innerHTML = `<div style="display:grid;gap:.8rem;justify-items:center;max-width:48ch"><b style="font-size:1.2rem">${esc(r.provider)} opens in a new tab</b><p class="muted">This provider doesn't allow its pages to be shown inside other sites. Keep this tab open: your notes, progress and the tutor stay here.</p><a class="btn btn-primary" href="${esc(r.url)}" target="_blank" rel="noopener">Open ${esc(r.title)}</a></div>`;
    }
    if (r.pro && isPro()) $("#rd-pro").innerHTML = `<div class="card tint-lav"><b>Study path: ${esc(r.path)}</b><ol class="prose" style="font-size:1rem;margin:0;padding-left:1.2rem"><li>Skim the source for its main claim (20 min)</li><li>Read our notes and answer the three check questions</li><li>Do the lab with the tutor, then post your result to the cohort</li></ol></div>`;
    const prog = get("aia.res.progress", {}); const btn = $("#rd-done");
    const paint = () => { btn.textContent = prog[r.id] ? "Completed" : "Mark as complete"; btn.className = prog[r.id] ? "btn btn-quiet" : "btn btn-primary"; };
    btn.addEventListener("click", () => { prog[r.id] = !prog[r.id]; set("aia.res.progress", prog); paint(); window.AIA_TOAST?.(prog[r.id] ? "Marked complete." : "Marked as not complete."); }); paint();
    const notes = get("aia.res.notes", {}); const ta = $("#rd-notes"); ta.value = notes[r.id] || ""; let h;
    ta.addEventListener("input", () => { clearTimeout(h); h = setTimeout(() => { notes[r.id] = ta.value; set("aia.res.notes", notes); $("#rd-saved").textContent = "Saved"; }, 400); });
    const next = all.filter(x => x.cat === r.cat && x.id !== r.id && (!x.pro || isPro())).sort((a, b) => b.pop - a.pop).slice(0, 3);
    $("#rd-next").innerHTML = next.map(x => `<a href="reader.html#${x.id}" style="text-decoration:none;color:var(--ink)"><b>${esc(x.title)}</b><br><span class="muted">${esc(x.provider)}, ${esc(x.time)}</span></a>`).join("");
    $("#rd-form").addEventListener("submit", async (e) => {
      e.preventDefault(); const q = $("#rd-q").value.trim(); if (!q) return; $("#rd-q").value = "";
      const log = $("#rd-chat"); const add = (c, t) => { const p = document.createElement("p"); p.className = `msg ${c}`; p.textContent = t; log.appendChild(p); log.scrollTop = log.scrollHeight; };
      add("me", q); const r2 = await AIA.tutor({ message: `${q} (about: ${r.title})`, mode: "EXPLAIN" }); add("ai", r2.reply);
    });
  });
  addEventListener("hashchange", () => location.reload());
}
