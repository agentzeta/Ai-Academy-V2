/* Runtime configuration.
   Leave apiBase empty to run the site in demo mode (GitHub Pages, no backend).
   When the backend is deployed, set apiBase to its origin, e.g. "https://api.aiacademy.in". */
window.AIA_CONFIG = Object.freeze({
  apiBase: "",
  contactEmail: "hello@aiacademy.in",
  pilotCohortStart: "February 2027",
  pilotSeats: 30,
  version: "2.1.0",
  /* "Ask any model" on builders.html. The first model is tried first; OpenRouter falls back down the list.
     Model IDs: https://openrouter.ai/models. Visitors supply their own key; the site never contains keys. */
  openrouter: {
    models: {
      auto: ["openrouter/auto"],
      claude: ["~anthropic/claude-sonnet-latest", "~openai/gpt-latest"],
      gpt: ["~openai/gpt-latest", "~anthropic/claude-sonnet-latest"],
      gemini: ["google/gemini-2.5-flash", "~anthropic/claude-sonnet-latest"]
    }
  }
});
