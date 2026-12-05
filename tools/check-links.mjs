#!/usr/bin/env node
/* Checks every external link in assets/data/*.json (learning materials and builder resources).
   Run: node tools/check-links.mjs [--json report.json]
   Exits 1 if any link is broken, so the monthly workflow opens an issue. Uses only Node 20 built-ins. */
import { readFile, writeFile } from "node:fs/promises";

const files = ["assets/data/resources.json", "assets/data/builders.json"];
// Sites that block automated requests: a 403/429 from these isn't treated as broken.
const BOT_WALLS = ["x.com", "linkedin.com", "medium.com", "reddit.com", "udemy.com", "coursera.org", "openai.com", "chatgpt.com", "perplexity.ai", "devfolio.co", "unstop.com"];
const CONCURRENCY = 8, TIMEOUT = 15_000;

const items = (await Promise.all(files.map(async f => JSON.parse(await readFile(f, "utf8")).map(r => ({ file: f, id: r.id, title: r.title, url: r.url })))))
  .flat().filter(r => /^https?:/.test(r.url));

async function check(r) {
  const opts = { redirect: "follow", signal: AbortSignal.timeout(TIMEOUT), headers: { "User-Agent": "Mozilla/5.0 (link-check; AI Academy by AK)" } };
  try {
    let res = await fetch(r.url, { ...opts, method: "HEAD" });
    if (res.status === 405 || res.status === 403) res = await fetch(r.url, { ...opts, method: "GET" });
    const host = new URL(r.url).hostname.replace(/^www\./, "");
    const walled = BOT_WALLS.some(h => host === h || host.endsWith("." + h));
    const ok = res.ok || (walled && [401, 403, 429, 999].includes(res.status));
    return { ...r, status: res.status, ok, finalUrl: res.url !== r.url ? res.url : undefined };
  } catch (e) { return { ...r, status: 0, ok: false, error: e.name === "TimeoutError" ? "timeout" : e.message }; }
}

const results = []; let i = 0;
await Promise.all(Array.from({ length: CONCURRENCY }, async () => { while (i < items.length) results.push(await check(items[i++])); }));
const broken = results.filter(r => !r.ok), moved = results.filter(r => r.ok && r.finalUrl);
console.log(`Checked ${results.length} links: ${broken.length} broken, ${moved.length} redirected.`);
for (const b of broken) console.log(`BROKEN ${b.status || b.error}  ${b.id}  ${b.title}  ${b.url}`);
for (const m of moved) console.log(`MOVED  ${m.id}  ${m.url} -> ${m.finalUrl}`);
const out = process.argv.indexOf("--json"); if (out > 0) await writeFile(process.argv[out + 1], JSON.stringify({ checkedAt: new Date().toISOString(), broken, moved }, null, 2));
process.exit(broken.length ? 1 : 0);
