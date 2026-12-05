/* login.html: moved out of the page so a strict Content Security Policy (script-src 'self') can apply. */
document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault(); const st = document.getElementById("l-status"); st.className = "form-status";
  const email = document.getElementById("l-email").value.trim(), password = document.getElementById("l-pass").value;
  if (!email || !password) { st.className = "form-status bad"; st.textContent = "Enter your email and password."; return; }
  try { if (AIA.live) { const r = await AIA.request("/auth/login", { method: "POST", body: { email, password } }); AIA.store.set("aia.token", r.accessToken); } location.href = "app.html#/today"; }
  catch (err) { st.className = "form-status bad"; st.textContent = err.message; }
});
// OAuth buttons. Demo mode goes straight to the app. Live mode: Google/Microsoft sign-in isn't built in the API yet
// (see docs/PRD.md L-1), so say so plainly rather than sending people to a dead end.
document.querySelectorAll("[data-oauth]").forEach(b => b.addEventListener("click", () => {
  if (!(window.AIA_CONFIG || {}).apiBase) { location.href = "app.html#/today"; return; }
  const st = document.getElementById("l-status");
  st.className = "form-status bad";
  st.textContent = `Signing in with ${b.dataset.oauth === "google" ? "Google" : "Microsoft"} isn't available yet. Use your email and password.`;
}));
