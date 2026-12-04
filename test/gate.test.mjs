// Offline test of the gate logic. Network and the Claude API are replaced with stand-ins.
import assert from "node:assert/strict";
import { extractPage, isBlockedHost, resolveUrl, runRule } from "../supabase/functions/_shared/page.js";
import { runGateBatch, makeCheck } from "../supabase/functions/_shared/gate.js";

const HTML = `<html><head><title>Weekend getaways near Mumbai &amp; Pune</title><meta name="description" content="Ten places to go."><meta name="robots" content="index,follow"><link rel="canonical" href="https://site.test/blog/a"></head>
<body><script>var x="<h2>fake</h2>"</script><h1>Weekend getaways</h1><h2>Lonavala</h2><h2>Where to stay: <em>our villas</em></h2><h3>FAQs</h3>
<p>${"word ".repeat(300)}</p><a href="/villas/lonavala">Villas</a><a href="https://other.test/x">x</a><img src="a.jpg"><img src="b.jpg" alt="pool"></body></html>`;

const p = extractPage(HTML, "https://site.test/blog/a");
assert.equal(p.title, "Weekend getaways near Mumbai & Pune");
assert.equal(p.metaDescription, "Ten places to go.");
assert.deepEqual(p.h2, ["Lonavala", "Where to stay: our villas"]);
assert.equal(p.internalLinkCount, 1);
assert.equal(p.images, 2); assert.equal(p.imagesWithoutAlt, 1);
assert.ok(p.words > 300 && !p.thin);

assert.ok(isBlockedHost("localhost") && isBlockedHost("10.0.0.5") && isBlockedHost("169.254.169.254") && isBlockedHost("[::1]"));
assert.ok(!isBlockedHost("www.example.com"));
assert.equal(resolveUrl("/blog/a", ""), null);
assert.equal(resolveUrl("/blog/a", "https://site.test"), "https://site.test/blog/a");
assert.equal(resolveUrl("http://127.0.0.1/admin", ""), null);
assert.equal(resolveUrl("javascript:alert(1)", "https://site.test"), null);

const row = { id: 1, url: "/a", flag: "Thin", rec: "Move the post to Draft", sessions: 3100, snap: "" };
assert.match(runRule("C2", row, null), /3,100 sessions/);
assert.equal(runRule("C2", { ...row, sessions: 0 }, null), "");
assert.ok(runRule("C4", row, null)); assert.equal(runRule("C4", { ...row, snap: "x" }, null), "");
assert.ok(runRule("C5", { ...row, rec: "" }, null));

// Stand-in network: one good page, one 404, one redirect into a private address.
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u === "https://site.test/blog/a") return new Response(HTML, { status: 200, headers: { "content-type": "text/html" } });
  if (u === "https://site.test/gone") return new Response("no", { status: 404, headers: { "content-type": "text/html" } });
  if (u === "https://site.test/jump") return new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest" } });
  throw new Error("unexpected fetch " + u);
};
const checks = [
  { code: "C1", name: "Flag matches the live page", how: "x", type: "ai" }, { code: "C2", name: "n", how: "x", type: "rule" },
  { code: "C4", name: "n", how: "x", type: "rule" }, { code: "C5", name: "n", how: "x", type: "rule" }, { code: "C7", name: "n", how: "x", type: "rule" },
];
const rows = [
  { id: 1, url: "/blog/a", flag: "No stay section", rec: "Add a stay section", sessions: 4200, snap: "" },
  { id: 2, url: "/gone", flag: "Thin", rec: "Delete the post", sessions: 50, snap: "" },
  { id: 3, url: "/jump", flag: "x", rec: "", sessions: 0, snap: "note" },
];
let seen = "";
const ask = async (system, user) => { seen = user; return 'Here you go: [{"id":1,"results":[{"check":"C1","status":"fail","note":"Page has a Where to stay H2."}],"objection":"Was this checked?","evidence":"Remove the row."},{"id":2,"results":[{"check":"C1","status":"unsure","note":"Page not readable."}],"objection":"","evidence":""}]'; };
const out = await runGateBatch({ rows, baseUrl: "https://site.test", checks }, ask);
assert.equal(out.status, 200);
const [a, b, c] = out.body.results;
assert.equal(out.body.mode, "ai");
assert.ok(seen.includes("Where to stay: our villas"), "live headings reach the AI");
assert.equal(a.page.ok, true); assert.equal(a.res.C1.s, "fail"); assert.equal(a.res.C7.s, "pass"); assert.equal(a.res.C4.s, "pass");
assert.equal(b.page.ok, false); assert.equal(b.res.C7.s, "fail"); assert.equal(b.res.C2.s, "fail"); assert.equal(b.res.C4.s, "fail"); assert.equal(b.res.C1.s, "skip");
assert.equal(c.page.ok, false); assert.match(c.page.note, /not allowed/); assert.equal(c.res.C5.s, "fail"); assert.equal(c.res.C1.s, "skip");

// No API key: rule checks still run, AI checks are skipped with a reason.
const noAi = await runGateBatch({ rows: [rows[0]], baseUrl: "https://site.test", checks }, async () => { throw new Error("ANTHROPIC_API_KEY is not set"); });
assert.equal(noAi.body.mode, "rules"); assert.equal(noAi.body.results[0].res.C1.s, "skip"); assert.equal(noAi.body.results[0].res.C7.s, "pass");

const mk = await makeCheck({ text: "We redirected a page with a live campaign" }, async () => '{"name":"No redirect on campaign pages","how":"Fail if the recommendation redirects a URL used by a live campaign."}');
assert.equal(mk.status, 200); assert.match(mk.body.how, /^Fail if/);
assert.equal((await makeCheck({ text: "" }, ask)).status, 400);
console.log("All gate tests passed.");

// --- Vercel functions ---
process.env.SUPABASE_URL = "https://proj.supabase.test"; process.env.SUPABASE_ANON_KEY = "anon"; delete process.env.ANTHROPIC_API_KEY;
const cfgFn = await import("../api/config.js");
const cfgRes = await (await cfgFn.GET()).json();
assert.equal(cfgRes.BACKEND, "supabase"); assert.equal(cfgRes.FUNCTIONS, "api"); assert.equal(cfgRes.AI, false);
assert.ok(!JSON.stringify(cfgRes).includes("service"), "no secret keys in public config");
const gateFn = await import("../api/run-gate.js");
globalThis.fetch = async (url, opt) => {
  const u = String(url);
  if (u === "https://proj.supabase.test/auth/v1/user") return opt.headers.Authorization === "Bearer good" ? Response.json({ id: "u1" }) : new Response("{}", { status: 401 });
  if (u === "https://site.test/blog/a") return new Response(HTML, { status: 200, headers: { "content-type": "text/html" } });
  throw new Error("unexpected fetch " + u);
};
const req = (token) => new Request("https://app.test/api/run-gate", { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: JSON.stringify({ rows: [rows[0]], baseUrl: "https://site.test", checks }) });
assert.equal((await gateFn.POST(req(""))).status, 401);
assert.equal((await gateFn.POST(req("bad"))).status, 401);
const okRes = await gateFn.POST(req("good")); assert.equal(okRes.status, 200);
const okBody = await okRes.json();
assert.equal(okBody.results[0].page.ok, true); assert.equal(okBody.mode, "rules"); assert.match(okBody.aiError, /ANTHROPIC_API_KEY/);
console.log("Vercel function tests passed.");

// --- Google Sheets / Drive links ---
const { sheetSource, fetchSheet } = await import("../supabase/functions/_shared/sheet.js");
const SID = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcd";
assert.equal(sheetSource(`https://docs.google.com/spreadsheets/d/${SID}/edit#gid=42`).url, `https://docs.google.com/spreadsheets/d/${SID}/export?format=csv&gid=42`);
assert.equal(sheetSource(`https://docs.google.com/spreadsheets/d/${SID}/edit?usp=sharing`).url, `https://docs.google.com/spreadsheets/d/${SID}/export?format=csv`);
assert.equal(sheetSource(`https://drive.google.com/file/d/${SID}/view`).kind, "file");
assert.equal(sheetSource("https://evil.example/spreadsheets/d/" + SID), null);
assert.equal(sheetSource("http://docs.google.com/spreadsheets/d/" + SID), null);
assert.equal(sheetSource("https://docs.google.com/spreadsheets/d/e/short"), null);
assert.equal((await fetchSheet({ url: "not a link" })).status, 400);
const CSV = "URL,Flag\n/a,Thin – content\n";
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.includes("/export?format=csv&gid=1")) return new Response(null, { status: 307, headers: { location: "https://doc-0a-sheets.googleusercontent.com/export/abc" } });
  if (u === "https://doc-0a-sheets.googleusercontent.com/export/abc") return new Response(CSV, { status: 200, headers: { "content-type": "text/csv" } });
  if (u.includes("/export?format=csv&gid=2")) return new Response(null, { status: 302, headers: { location: "https://accounts.google.com/ServiceLogin?x=1" } });
  if (u.includes("/export?format=csv&gid=3")) return new Response(null, { status: 302, headers: { location: "https://evil.example/steal" } });
  if (u.includes("/export?format=csv&gid=4")) return new Response("<html>Sign in</html>", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  throw new Error("unexpected fetch " + u);
};
const link = (gid) => ({ url: `https://docs.google.com/spreadsheets/d/${SID}/edit#gid=${gid}` });
const got = await fetchSheet(link(1));
assert.equal(got.status, 200);
assert.equal(new TextDecoder().decode(Uint8Array.from(atob(got.body.base64), (ch) => ch.charCodeAt(0))), CSV);
assert.equal((await fetchSheet(link(2))).status, 403);
assert.match((await fetchSheet(link(2))).body.error, /Anyone with the link/);
assert.equal((await fetchSheet(link(3))).status, 502);
assert.equal((await fetchSheet(link(4))).status, 403);
console.log("Sheet link tests passed.");

// --- facts read from the live page, no AI ---
const { factCheck } = await import("../supabase/functions/_shared/page.js");
const pg = extractPage(HTML, "https://site.test/blog/a"); // has title, meta description, one H1, a FAQs heading, 1 of 2 images without alt
assert.equal(factCheck("Meta description missing", pg).ok, false);
assert.match(factCheck("Meta description missing", pg).note, /Ten places to go/);
assert.equal(factCheck("No H1 on the page", pg).ok, false);
assert.equal(factCheck("Multiple H1 tags", pg).ok, false);
assert.equal(factCheck("Missing FAQ section", pg).ok, false);
assert.equal(factCheck("Images missing alt text", pg).ok, true);
assert.equal(factCheck("Canonical tag missing", pg).ok, false);
assert.equal(factCheck("Thin content, under 600 words", pg).ok, true, "the whole page is under 600 words, so the content is too");
assert.equal(factCheck("Thin content, under 200 words", pg), null, "about 317 words on the whole page settles nothing about a 200-word claim");
assert.equal(factCheck("Thin content, under 100 words", pg).ok, false);
assert.equal(factCheck("Thin content, under 5000 words", pg).ok, true);
assert.equal(factCheck("Outdated year in title (2024)", { ...pg, title: "Goa in December 2026" }).ok, false);
assert.equal(factCheck("Outdated year in title (2024)", { ...pg, title: "Goa in December 2024" }).ok, true);
assert.equal(factCheck("Page returns 404", pg).ok, false);
assert.equal(factCheck("Broken images", pg), null);
assert.equal(factCheck("No stay section", pg), null, "free-form claims are left to the AI or a person");
assert.equal(factCheck("Meta description missing", { ...pg, thin: true }), null, "JavaScript-built pages are not judged");
assert.equal(factCheck("Page is noindexed", pg).ok, false);

globalThis.fetch = async (url) => {
  const u = String(url);
  if (u === "https://site.test/blog/a") return new Response(HTML, { status: 200, headers: { "content-type": "text/html" } });
  if (u === "https://site.test/old") return new Response(null, { status: 301, headers: { location: "https://site.test/blog/a" } });
  if (u === "https://site.test/slash") return new Response(null, { status: 301, headers: { location: "https://www.site.test/slash/" } });
  if (u === "https://www.site.test/slash/") return new Response(HTML, { status: 200, headers: { "content-type": "text/html" } });
  if (u === "https://site.test/gone") return new Response("no", { status: 404, headers: { "content-type": "text/html" } });
  throw new Error("unexpected fetch " + u);
};
const allChecks = [...checks, { code: "C10", name: "dup", how: "x", type: "rule" }, { code: "C11", name: "redir", how: "x", type: "rule" }];
const factRows = [
  { id: 1, url: "/blog/a", flag: "Meta description missing", rec: "Write one", sessions: 10, snap: "" },
  { id: 2, url: "/old", flag: "No stay section", rec: "Add it", sessions: 10, snap: "" },
  { id: 3, url: "/slash", flag: "No stay section", rec: "Add it", sessions: 10, snap: "", dup: 2 },
  { id: 4, url: "/gone", flag: "Page returns 404", rec: "Redirect it", sessions: 0, snap: "" },
];
// The AI wrongly passes row 1; the fact from the page must win. With no AI at all the fact still decides.
for (const askFn of [async () => '[{"id":1,"results":[{"check":"C1","status":"pass","note":""}],"objection":"","evidence":""}]', async () => { throw new Error("ANTHROPIC_API_KEY is not set"); }]) {
  const r = (await runGateBatch({ rows: factRows, baseUrl: "https://site.test", checks: allChecks }, askFn)).body;
  assert.equal(r.facts, 2);
  assert.equal(r.results[0].res.C1.s, "fail"); assert.equal(r.results[0].res.C1.src, "page"); assert.match(r.results[0].evidence, /Remove the row/);
  assert.equal(r.results[1].res.C11.s, "fail"); assert.match(r.results[1].res.C11.note, /redirects to https:\/\/site\.test\/blog\/a/);
  assert.equal(r.results[2].res.C11.s, "pass", "www and trailing slash are not reported"); assert.equal(r.results[2].res.C10.s, "fail");
  assert.equal(r.results[3].res.C1.s, "pass"); assert.equal(r.results[3].res.C1.src, "page"); assert.equal(r.results[3].res.C7.s, "fail");
}
console.log("Fact check tests passed.");
