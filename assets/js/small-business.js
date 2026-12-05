/* small-business.html: moved out of the page so a strict Content Security Policy (script-src 'self') can apply. */
document.querySelectorAll("[data-pick]").forEach(a => a.addEventListener("click", () => { const s = document.getElementById("s-type"); if (s) s.value = a.dataset.pick; }));
