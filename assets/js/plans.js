/* Plans and prices — single source of truth for the website (mirrors backend/src/modules/billing/plans.ts).
   USD is the list currency. INR prices are set per market (not a straight conversion) and include 18% GST. */
(function () {
  const PLANS = [
    {
      id: "free", name: "Free", for: "Get a feel for AI and the way we teach.",
      price: { USD: { month: 0, year: 0 }, INR: { month: 0, year: 0 } }, billing: "free",
      cta: "Start free", href: "signup.html#plan=free",
      features: ["Modules 1 and 2: how AI works and how to learn fast", "AI tutor, 10 messages a day", "Free learning materials library", "Weekly AI-at-work newsletter"]
    },
    {
      id: "pro", name: "Pro", for: "Learn at your own pace with every tool unlocked.",
      price: { USD: { month: 19, year: 149 }, INR: { month: 999, year: 7999 } }, billing: "subscription", trial: 7,
      cta: "Start 7-day free trial", href: "signup.html#plan=pro",
      features: ["All 50 modules, self-paced", "AI tutor and multi-model playground, 200 calls a day", "Premium technical library and study paths", "Completion certificates", "Cancel anytime"]
    },
    {
      id: "cohort", name: "Career Cohort", featured: true, for: "16 weeks, live, with a facilitator and real company briefs.",
      price: { USD: { once: 799, installment: 279 }, INR: { once: 49999, installment: 17499 } }, billing: "once", installments: 3,
      cta: "Reserve my seat", href: "signup.html#plan=cohort",
      features: ["Everything in Pro for 12 months", "Live sessions in a pod of 15 with a facilitator", "Portfolio reviewed and verified credentials", "Real briefs from partner companies", "Introductions and interview prep", "3x productivity benchmark, week 1 vs week 16"]
    },
    {
      id: "executive", name: "Executive", for: "For leaders who need to steer AI adoption.",
      price: { USD: { once: 1999 }, INR: { once: 124999 } }, billing: "once",
      cta: "Apply for Executive", href: "signup.html#plan=executive",
      features: ["8 weekends, small group of 12", "Four 1:1 coaching sessions", "An AI strategy for your own team", "Everything in Pro for 12 months"]
    }
  ];
  const TEAMS = { price: { USD: { month: 39, year: 29 }, INR: { month: 1999, year: 1499 } }, min: 5 };

  const fmt = (n, cur) => n === 0 ? (cur === "INR" ? "₹0" : "$0")
    : cur === "INR" ? "₹" + n.toLocaleString("en-IN") : "$" + n.toLocaleString("en-US");

  function guessCurrency() {
    try {
      const saved = localStorage.getItem("aia.currency"); if (saved) return saved;
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      return tz === "Asia/Kolkata" || tz === "Asia/Calcutta" ? "INR" : "USD";
    } catch { return "USD"; }
  }

  /** Price block for a plan: { main, per, sub } */
  function priceOf(plan, cur, period) {
    const p = plan.price[cur];
    if (plan.billing === "free") return { main: fmt(0, cur), per: "forever", sub: "No card needed" };
    if (plan.billing === "subscription") {
      if (period === "year") return { main: fmt(Math.round(p.year / 12), cur), per: "/ month", sub: `Billed ${fmt(p.year, cur)} yearly after your 7-day trial` };
      return { main: fmt(p.month, cur), per: "/ month", sub: "After your 7-day free trial" };
    }
    return { main: fmt(p.once, cur), per: "one-time", sub: p.installment ? `or 3 payments of ${fmt(p.installment, cur)}${cur === "INR" ? ", or no-cost EMI" : ""}` : (cur === "INR" ? "No-cost EMI available" : "") };
  }

  const check = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-11"/></svg>';

  function renderTiers(el, { cur, period, ids }) {
    const list = PLANS.filter(p => !ids || ids.includes(p.id));
    el.innerHTML = list.map(p => {
      const pr = priceOf(p, cur, period);
      return `<article class="tier ${p.featured ? "featured" : ""}">
        ${p.featured ? '<span class="flag">Most popular</span>' : ""}
        <h3>${p.name}</h3><p class="for">${p.for}</p>
        <div class="amount"><b>${pr.main}</b><span>${pr.per}</span></div><p class="sub">${pr.sub}</p>
        <ul>${p.features.map(f => `<li>${check}<span>${f}</span></li>`).join("")}</ul>
        <a class="btn ${p.featured || p.id === "pro" ? "btn-primary" : "btn-quiet"}" href="${p.href}">${p.cta}</a>
      </article>`;
    }).join("");
  }

  window.AIA_PLANS = { PLANS, TEAMS, fmt, guessCurrency, priceOf, renderTiers };
})();
