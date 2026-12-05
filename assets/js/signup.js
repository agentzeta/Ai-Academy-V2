/* Sign-up flow: plan → account → payment (paid plans only) → start.
   Hash state: #plan=pro&step=account&cur=INR (lets every step be linked and reviewed). */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const P = window.AIA_PLANS, toast = window.AIA_TOAST || (() => {});
  const params = new URLSearchParams(location.hash.slice(1));
  const state = { plan: params.get("plan") || "pro", step: params.get("step") || "plan", cur: params.get("cur") || P.guessCurrency(), split: false };
  const check = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-11"/></svg>';
  const plan = () => P.PLANS.find(p => p.id === state.plan) || P.PLANS[1];
  const paid = () => ["cohort", "executive"].includes(state.plan);
  try { const e = sessionStorage.getItem("aia.email"); if (e) $("#a-email").value = e; } catch {}

  function go(step) {
    if (step === "pay" && !paid()) step = "done";
    state.step = step;
    $$("[data-step]").forEach(s => s.hidden = s.dataset.step !== step);
    const order = ["plan", "account", "pay", "done"];
    $$(".flow-steps span").forEach(s => { const i = order.indexOf(s.dataset.s), c = order.indexOf(step); s.classList.toggle("done", i < c); s.toggleAttribute("aria-current", i === c); if (i === c) s.setAttribute("aria-current", "step"); s.style.display = s.dataset.s === "pay" && !paid() ? "none" : ""; });
    history.replaceState(null, "", `#plan=${state.plan}&step=${step}&cur=${state.cur}`);
    if (step === "done") finish();
    draw(); scrollTo({ top: 0, behavior: "smooth" });
  }

  function draw() {
    const p = plan(), pr = P.priceOf(p, state.cur, "month");
    $$("[data-cur]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.cur === state.cur)));
    $("#plan-pick").innerHTML = P.PLANS.map(x => { const r = P.priceOf(x, state.cur, "month"); return `<label><input type="radio" name="plan" value="${x.id}" ${x.id === state.plan ? "checked" : ""}><span><b>${x.name}${x.trial ? ` <span class="chip ok" style="margin-left:.3rem">${x.trial} days free</span>` : ""}</b><small>${x.for}</small></span><span style="text-align:right"><b>${r.main}</b><small>${r.per}</small></span></label>`; }).join("");
    $$("#plan-pick input").forEach(i => i.addEventListener("change", () => { state.plan = i.value; draw(); }));
    const inst = p.price[state.cur].installment;
    const today = state.plan === "free" ? P.fmt(0, state.cur) : state.plan === "pro" ? P.fmt(0, state.cur) : state.split && inst ? P.fmt(inst, state.cur) : pr.main;
    $("#sum-plan").textContent = p.name; $("#sum-price").textContent = `${pr.main} ${pr.per}`;
    $("#sum-note").textContent = state.plan === "pro" ? `Free for 7 days, then ${P.fmt(p.price[state.cur].month, state.cur)} a month. No card now.` : state.plan === "free" ? "Free forever. Upgrade anytime." : state.split && inst ? `3 payments of ${P.fmt(inst, state.cur)}, monthly` : "One-time payment";
    $("#sum-today").textContent = today;
    $("#sum-features").innerHTML = p.features.slice(0, 4).map(f => `<li>${check}<span>${f}</span></li>`).join("");
    $("#sum-tax").textContent = state.cur === "INR" ? "INR prices include 18% GST. You'll get a GST invoice." : "USD prices exclude local taxes, added at checkout where they apply.";
    $("#acct-submit").textContent = state.plan === "pro" ? "Create account and start trial" : paid() ? "Create account and continue" : "Create free account";
    // payment step
    const methods = state.cur === "INR"
      ? [["upi", "UPI", "Any UPI app, QR or ID"], ["card", "Card", "RuPay, Visa, Mastercard"], ["netbanking", "Net banking", "All major banks"], ["emi", "No-cost EMI", "3, 6 or 9 months"]]
      : [["card", "Card", "Visa, Mastercard, Amex"], ["applepay", "Apple Pay", "On supported devices"], ["googlepay", "Google Pay", "On supported devices"]];
    const prev = $("#paymethods input:checked")?.value;
    $("#paymethods").innerHTML = methods.map(([v, t, s], i) => `<label><input type="radio" name="pm" value="${v}" ${(prev ? prev === v : i === 0) ? "checked" : ""}><b>${t}</b><span class="muted">${s}</span></label>`).join("");
    $("#pay-intro").textContent = `${p.name}: ${pr.main} ${pr.per}. ${state.cur === "INR" ? "Pay in rupees through Razorpay." : "Pay in US dollars by international card."}`;
    $("#gst-field").style.display = state.cur === "INR" ? "" : "none";
    $("#split-wrap").style.display = inst ? "" : "none";
    if (inst) $("#split-label").textContent = `Pay in 3 monthly instalments of ${P.fmt(inst, state.cur)}`;
    $("#pay-btn").textContent = `Pay ${today} securely`;
    if (!$("#p-country").dataset.touched) $("#p-country").value = state.cur === "INR" ? "IN" : "US";
  }

  function finish() {
    try { localStorage.setItem("aia.plan", JSON.stringify(state.plan)); localStorage.setItem("aia.trialStart", JSON.stringify(Date.now())); } catch {}
    const p = plan();
    $("#done-title").textContent = state.plan === "pro" ? "Your 7-day Pro trial has started" : state.plan === "free" ? "Your free account is ready" : `Your ${p.name} seat is reserved`;
    $("#done-text").textContent = paid() ? "Payment received. We've emailed your receipt and invoice, and your facilitator will be in touch a week before the cohort starts. Pro is unlocked from today." : "We've sent a welcome email. Here's how to get the most from your first week.";
  }

  $$("[data-cur]").forEach(b => b.addEventListener("click", () => { state.cur = b.dataset.cur; try { localStorage.setItem("aia.currency", state.cur); } catch {} draw(); }));
  $$("[data-next]").forEach(b => b.addEventListener("click", () => go(b.dataset.next)));
  $$("[data-oauth]").forEach(b => b.addEventListener("click", () => {
    const who = b.dataset.oauth === "google" ? "Google" : "Microsoft";
    if (AIA.live) { const st = $("#acct-status"); st.className = "form-status bad"; st.textContent = `Signing up with ${who} isn't available yet. Use your email below.`; return; }
    toast(`Signed in with ${who} (demo).`); go(paid() ? "pay" : "done");
  }));
  $("#p-country").addEventListener("change", (e) => { e.target.dataset.touched = "1"; const inr = e.target.value === "IN"; if ((state.cur === "INR") !== inr) { state.cur = inr ? "INR" : "USD"; toast(inr ? "Switched to INR for an Indian billing address." : "Switched to USD for an international billing address."); draw(); } });
  $("#p-split").addEventListener("change", (e) => { state.split = e.target.checked; draw(); });

  $("#acct-form").addEventListener("submit", async (e) => {
    e.preventDefault(); const st = $("#acct-status"); st.className = "form-status";
    const errs = { first: $("#a-first").value.trim() ? "" : "Enter your first name.", email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test($("#a-email").value) ? "" : "Enter an email address like name@example.com.", pass: $("#a-pass").value.length >= 12 && /[a-zA-Z]/.test($("#a-pass").value) && /[^a-zA-Z]/.test($("#a-pass").value) ? "" : "Use at least 12 characters, mixing letters with numbers or symbols." };
    let first;
    for (const [k, v] of Object.entries(errs)) { const i = $(`#a-${k}`); i.setAttribute("aria-invalid", String(!!v)); $(`#a-${k}-err`).textContent = v; if (v && !first) first = i; }
    if (first) { first.focus(); return; }
    if (!$("#a-terms").checked) { st.className = "form-status bad"; st.textContent = "Agree to the terms and privacy notice to create your account."; return; }
    if (AIA.live) {
      try { const r = await AIA.request("/auth/register", { method: "POST", body: { email: $("#a-email").value, password: $("#a-pass").value, firstName: $("#a-first").value, lastName: $("#a-last").value || undefined } }); AIA.store.set("aia.token", r.accessToken);
        if (state.plan === "pro") await AIA.request("/billing/trial", { method: "POST", body: {} });
      } catch (err) { st.className = "form-status bad"; st.textContent = err.message; return; }
    }
    go(paid() ? "pay" : "done");
  });

  $("#pay-btn").addEventListener("click", async () => {
    const btn = $("#pay-btn"), st = $("#pay-status"); btn.disabled = true; const label = btn.textContent; btn.textContent = "Opening secure checkout…";
    try {
      if (AIA.live) {
        const o = await AIA.request("/billing/checkout", { method: "POST", body: { plan: state.plan, currency: state.cur, installments: state.split, country: $("#p-country").value, gstin: $("#p-gst").value || undefined } });
        if (!window.Razorpay) await new Promise((ok, fail) => { const sc = document.createElement("script"); sc.src = "https://checkout.razorpay.com/v1/checkout.js"; sc.onload = ok; sc.onerror = () => fail(new Error("The payment window couldn't load. Check your connection and try again.")); document.head.appendChild(sc); });
        await new Promise((resolve, reject) => { const rz = new window.Razorpay({ key: o.keyId, order_id: o.orderId, subscription_id: o.subscriptionId, name: "AI Academy by AK", description: plan().name, currency: o.currency, amount: o.amount, theme: { color: "#5563D8" }, handler: resolve, modal: { ondismiss: () => reject(new Error("Payment was cancelled. Nothing was charged.")) } }); rz.open(); });
      } else await new Promise(r => setTimeout(r, 900));
      go("done");
    } catch (err) { st.className = "form-status bad"; st.textContent = err.message; }
    finally { btn.disabled = false; btn.textContent = label; }
  });

  go(state.step);
})();
