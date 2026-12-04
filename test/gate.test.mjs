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
// Files that were uploaded to Drive (Excel, Word, PowerPoint) are taken as the file itself.
{
  const idx = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
  const up = sheetSource(`https://docs.google.com/spreadsheets/d/${idx}/edit?usp=sharing&ouid=1&rtpof=true&sd=true`);
  assert.equal(up.url, `https://drive.google.com/uc?export=download&id=${idx}`);
  assert.ok(up.alt[0].includes("format=xlsx"));
  const nat = sheetSource(`https://docs.google.com/spreadsheets/d/${idx}/edit#gid=5`);
  assert.ok(nat.url.includes("format=csv&gid=5")); assert.equal(nat.alt.length, 2);
  assert.equal(sheetSource(`https://docs.google.com/document/d/${idx}/edit?rtpof=true`).kind, "file");
  assert.equal(sheetSource(`https://docs.google.com/presentation/d/${idx}/edit`).url, `https://drive.google.com/uc?export=download&id=${idx}`);
  assert.equal(sheetSource(`https://drive.google.com/file/d/${idx}/view?usp=drive_link`).id, idx);
  assert.equal(sheetSource(`https://drive.google.com/open?id=${idx}`).id, idx);
  assert.equal((await fetchSheet({ url: "https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz" })).status, 400);
  const realFetch = globalThis.fetch; const seen = [];
  globalThis.fetch = async (url) => { seen.push(String(url)); return String(url).includes("format=csv") ? new Response("no", { status: 400 }) : new Response(new Uint8Array([80, 75, 3, 4]), { status: 200, headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } }); };
  const out = await fetchSheet({ url: `https://docs.google.com/spreadsheets/d/${idx}/edit` });
  assert.equal(out.status, 200); assert.equal(seen.length, 2); assert.ok(seen[1].includes("format=xlsx"));
  globalThis.fetch = realFetch;
}
// The name Google gives a download becomes the file name in the tool.
{
  const { fileName } = await import("../supabase/functions/_shared/sheet.js");
  assert.equal(fileName('attachment; filename="Blog strategy.xlsx"'), "Blog strategy.xlsx");
  assert.equal(fileName("attachment; filename=\"x.csv\"; filename*=UTF-8''MG%20blogs%20-%20Sheet1.csv"), "MG blogs - Sheet1.csv");
  assert.equal(fileName(null), "");
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("a,b\n1,2\n", { status: 200, headers: { "content-type": "text/csv", "content-disposition": "attachment; filename=\"Plan - Tab1.csv\"" } });
  const out = await fetchSheet({ url: "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit" });
  assert.equal(out.body.name, "Plan - Tab1.csv");
  globalThis.fetch = realFetch;
}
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

// --- Universal QC ---
const { qc, htmlToDoc, docSection, embeddedDoc, csvRows, linkSource, kwList, kwUse, wordLimit, AI_TESTS, RULE_TESTS } = await import("../supabase/functions/_shared/qc.js");
const DOC = `<html><head><title>Best EV cars</title><style>.c1{color:red}</style></head><body>
<p class="c3 title" id="h.1"><span>Best Electric Cars in India</span></p>
<p><span>Meta Title: Best Electric Cars in India</span></p>
<h2 id="h.2"><span>What is an EV?</span></h2><p><span>An electric car runs on a battery &amp; motor. </span><a href="https://www.google.com/url?q=https://brand.test/ev-range&amp;sa=D&amp;ust=1">range guide</a></p>
<ul><li><span>Low running cost</span></li><li><span>[insert image here]</span></li></ul>
<h2><span>Charging at home</span></h2><p>${"Charging takes time. ".repeat(120)}</p><table><tr><td>Car</td><td>Range</td></tr></table></body></html>`;
const dd = htmlToDoc(DOC, false);
assert.deepEqual(dd.headings.map((h) => `${h.level} ${h.text}`), ["1 Best Electric Cars in India", "2 What is an EV?", "2 Charging at home"]);
assert.ok(dd.text.includes("H2: What is an EV?") && dd.text.includes("- Low running cost") && dd.text.includes("battery & motor") && dd.text.includes("Car | Range"));
assert.ok(!dd.text.includes("color:red"), "styles are not read as text");
assert.deepEqual(dd.links, [{ url: "https://brand.test/ev-range", text: "range guide", line: 3 }]);
assert.ok(!dd.text.includes("@@"), "no markers are left in the text");
assert.deepEqual(dd.headings.map((h) => h.id), ["h.1", "h.2", ""]);
const web = htmlToDoc(`<body><nav>Menu Home About</nav><article><h1>Post</h1><p>${"word ".repeat(400)}</p></article><footer>Footer links</footer></body>`, true);
assert.ok(!web.text.includes("Menu") && !web.text.includes("Footer") && web.words > 400);
assert.deepEqual(csvRows('a,"b, with comma","line\nbreak"\r\n1,2,"say ""hi"""\n'), [["a", "b, with comma", "line\nbreak"], ["1", "2", 'say "hi"']]);
const DID = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcd";
assert.equal(linkSource(`https://docs.google.com/document/d/${DID}/edit?tab=t.0#heading=h.x`).url, `https://docs.google.com/document/d/${DID}/export?format=html&tab=t.0`);
assert.equal(linkSource(`Brief https://docs.google.com/spreadsheets/d/${DID}/edit#gid=7`).url, `https://docs.google.com/spreadsheets/d/${DID}/export?format=csv&gid=7`);
assert.equal(linkSource(`https://docs.google.com/presentation/d/${DID}/edit`).kind, "gslides");
assert.equal(linkSource(`https://drive.google.com/file/d/${DID}/view`).kind, "unreadable");
assert.equal(linkSource("http://169.254.169.254/latest").kind, "unreadable");
assert.equal(linkSource("https://brand.test/blog/a").kind, "web");
assert.deepEqual(linkSource(`https://docs.google.com/document/u/0/d/${DID}/edit?tab=t.0#heading=h.x1o909frjfor`), { kind: "gdoc", anchor: "h.x1o909frjfor", url: `https://docs.google.com/document/d/${DID}/export?format=html&tab=t.0` });
assert.equal(linkSource(`https://www.google.com/url?q=https://docs.google.com/document/d/${DID}/edit&sa=D`).kind, "gdoc");
assert.equal(linkSource(`https://docs.google.com/spreadsheets/d/${DID}/edit#gid=802398145&range=G5`).url, `https://docs.google.com/spreadsheets/d/${DID}/export?format=csv&gid=802398145`);
assert.equal(linkSource(`https://docs.google.com/spreadsheets/d/${DID}/edit#sheet=MG%20Motors%20CS%201`).url, `https://docs.google.com/spreadsheets/d/${DID}/gviz/tq?tqx=out:csv&sheet=MG%20Motors%20CS%201`);
// one long document that holds several blogs
const para = (w, n) => `<p>${(w + " ").repeat(n)}</p>`;
const MANY = htmlToDoc(`<body><h1 id="h.aaa">What Is ADAS in Cars?</h1>${para("adas", 150)}<h2 id="h.a2">Levels</h2>${para("level", 100)}<p><a href="https://brand.test/adas">adas page</a></p>
<h1 id="h.bbb">360-Degree Camera in Cars: How It Works</h1>${para("camera", 200)}<h2>Is it worth it?</h2>${para("worth", 90)}<p><a href="https://brand.test/camera">camera page</a></p><h1 id="h.ccc">Sunroof Types</h1>${para("sunroof", 120)}</body>`, false);
const byLink = docSection(MANY, "h.bbb", "");
assert.equal(byLink.section, "360-Degree Camera in Cars: How It Works"); assert.ok(byLink.words > 290 && byLink.words < 320, "only that blog: " + byLink.words);
assert.ok(byLink.text.startsWith("H1: 360-Degree Camera") && !byLink.text.includes("adas") && !byLink.text.includes("sunroof"));
assert.deepEqual(byLink.links.map((l) => l.url), ["https://brand.test/camera"]); assert.deepEqual(byLink.headings.map((h) => h.line), [0, 2]);
assert.equal(docSection(MANY, "", "What Is ADAS in Cars? Features, Level 2 ADAS & Automation Levels Explained").section, undefined, "a loose title match is not enough");
assert.equal(docSection(MANY, "", "Sunroof types").section, "Sunroof Types");
assert.equal(docSection(MANY, "h.zzz", "Something else entirely"), MANY, "no match: the whole document");
assert.equal(docSection(dd, "", "Best Electric Cars in India"), dd, "a document with one piece is read whole");
// a page that builds itself in the browser
const article = "Electric cars are quiet and cheap to run in the city. ".repeat(30);
const SPA = `<html><head><title>EV guide</title><script type="application/ld+json">${JSON.stringify({ "@type": "BlogPosting", articleBody: article })}</script></head><body><div id="root"></div><script>window.x={"a":"${"x9{}[]:;".repeat(80)}"}</script></body></html>`;
const emb = embeddedDoc(SPA); assert.ok(emb && emb.words > 250 && emb.title === "EV guide"); assert.equal(embeddedDoc("<html><body><div id=root></div><script>var a=1</script></body></html>"), null);
assert.deepEqual(kwList("best ev cars\nEV range, best ev cars; https://x.test"), ["best ev cars", "EV range"]);
const tn = "the best electric cars in india have a long range", ws = new Set(tn.split(" "));
assert.equal(kwUse("Best Electric Cars", tn, ws), "exact"); assert.equal(kwUse("electric car range", tn, new Set([...ws, "car"])), "loose"); assert.equal(kwUse("ev charging", tn, ws), "missing");
assert.deepEqual(wordLimit("Word Limit: 1,500 - 1,800 words"), { min: 1500, max: 1800 }); assert.deepEqual(wordLimit("Word count – 2000"), { min: 2000, max: 2000 }); assert.equal(wordLimit("no limit here"), null);

// review: a blog row that links to its document and its brief
const STRAT = "Section,Remarks\nWord Limit,1500-1800\nH2,What is an EV?\nH2,Charging at home\nH2,Cost of ownership\n";
const net = { calls: [] };
globalThis.fetch = async (url) => {
  const u = String(url); net.calls.push(u);
  if (u === `https://docs.google.com/document/d/${DID}/export?format=html`) return new Response(DOC, { status: 200, headers: { "content-type": "text/html" } });
  if (u.startsWith(`https://docs.google.com/spreadsheets/d/${DID}/export?format=csv`)) return new Response(STRAT, { status: 200, headers: { "content-type": "text/csv" } });
  if (u.includes("/document/d/2")) return new Response(null, { status: 302, headers: { location: "https://accounts.google.com/ServiceLogin" } });
  if (u === "https://brand.test/blog/a") return new Response(HTML, { status: 200, headers: { "content-type": "text/html" } });
  throw new Error("unexpected fetch " + u);
};
const blogUnit = { id: 1, label: "Best Electric Cars in India", cells: [
  { h: "Title", v: "Best Electric Cars in India", role: "title" }, { h: "Keywords", v: "best electric cars in india\nev subsidy in delhi\nelectric car", role: "keyword" },
  { h: "CS Link", v: `https://docs.google.com/spreadsheets/d/${DID}/edit#gid=3`, role: "strategy_link" }, { h: "Blog Content Link", v: `https://docs.google.com/document/d/${DID}/edit`, role: "content_link" } ] };
let asked = "";
const reviewer = async (system, user) => { asked = user; return JSON.stringify([{ id: 1, results: [{ check: "Q5", status: "fail", note: "The section Cost of ownership is missing." }, { check: "Q2", status: "unsure", note: "Verify the range figure." }, { check: "C12", status: "fail", note: "Custom." }],
  remarks: [{ where: "Outline", problem: "Cost of ownership from the brief is not in the blog.", fix: "Add the section.", severity: "Major", check: "Q5" }], summary: "One brief section is missing." }]); };
const rv = await qc({ step: "review", client: "Brand", profile: "Sells EVs.", plan: { type: "blog_list", label: "Blog list", focus: ["outline"] }, checks: [{ code: "C12", name: "No dealer prices", how: "Fail if a price is quoted." }, { code: "Q9", name: "bad code", how: "x" }], units: [blogUnit] }, reviewer);
assert.equal(rv.status, 200);
const r1 = rv.body.results[0];
assert.ok(asked.includes("Cost of ownership") && asked.includes("H2: Charging at home") && asked.includes("Sells EVs.") && asked.includes("C12: No dealer prices") && !asked.includes("Q9: bad code"));
assert.equal(r1.opened.content.ok, true); assert.equal(r1.opened.strategy.ok, true); assert.equal(r1.res.R1.s, "pass");
assert.equal(r1.res.R2.s, "fail"); assert.match(r1.res.R2.note, /ev subsidy in delhi/); assert.ok(!/“electric car”/.test(r1.res.R2.note));
assert.equal(r1.res.R3.s, "fail"); assert.match(r1.res.R3.note, /insert image here/);
assert.equal(r1.res.R4.s, "fail"); assert.match(r1.res.R4.note, /1500 to 1800/);
assert.equal(r1.res.Q5.s, "fail"); assert.equal(r1.res.Q2.s, "skip"); assert.equal(r1.res.Q1.s, "pass"); assert.equal(r1.res.C12.s, "fail");
assert.ok(r1.remarks.some((r) => r.check === "R2") && r1.remarks.some((r) => r.check === "Q5") && !("measured" in r1));
// a link that jumps to one heading of a long document: only that blog is checked
const prevFetch = globalThis.fetch;
globalThis.fetch = async (url) => String(url).includes("/document/d/3") ? new Response(`<html><body><h1 id="h.aaa">What Is ADAS?</h1><p>${"adas ".repeat(200)}</p><h1 id="h.bbb">360-Degree Camera in Cars</h1><p>${"A 360 degree camera helps with parking. ".repeat(40)}</p></body></html>`, { status: 200, headers: { "content-type": "text/html" } }) : prevFetch(url);
const sec = await qc({ step: "review", units: [{ id: 1, label: "360-Degree Camera in Cars", cells: [{ h: "Title", v: "360-Degree Camera in Cars", role: "title" }, { h: "Keywords", v: "car 360 degree camera", role: "keyword" }, { h: "Content Link", v: "Link https://docs.google.com/document/d/3AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcd/edit?tab=t.0#heading=h.bbb", role: "content_link" }] }] }, async (sy, u) => { asked = u; return '[{"id":1,"results":[],"remarks":[],"summary":"ok"}]'; });
assert.equal(sec.body.results[0].opened.content.section, "360-Degree Camera in Cars"); assert.ok(asked.includes("helps with parking") && !asked.includes("adas adas"), "the other blog is not sent");
assert.equal(sec.body.results[0].res.R2.s, "pass", "words of the keyword are all in that section");
globalThis.fetch = prevFetch;
// a document that is not shared: nothing is sent to the AI for it
let called = 0;
const locked = await qc({ step: "review", units: [{ id: 4, label: "x", cells: [{ h: "Blog", v: "https://docs.google.com/document/d/2AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcd/edit", role: "content_link" }] }] }, async () => { called++; return "[]"; });
assert.equal(called, 0); assert.equal(locked.body.results[0].res.R1.s, "fail"); assert.match(locked.body.results[0].res.R1.note, /not shared by link/); assert.equal(locked.body.results[0].res.Q1.s, "skip");
// light rows: meta lengths and the live page, several rows in one AI call
const metaUnit = (id, t) => ({ id, label: "/blog/a", cells: [{ h: "URL", v: "https://brand.test/blog/a", role: "page_url" }, { h: "New title", v: t, role: "meta_title" }, { h: "New description", v: "Short.", role: "meta_description" }] });
const light = await qc({ step: "review", units: [metaUnit(1, "x".repeat(70)), metaUnit(2, "Fine title")] }, async (s, u) => { asked = u; return '[{"id":1,"results":[],"remarks":[],"summary":"ok"},{"id":2,"results":[],"remarks":[],"summary":"ok"}]'; });
assert.equal(light.body.results.length, 2); assert.match(light.body.results[0].res.R5.note, /70 characters/); assert.match(light.body.results[1].res.R5.note, /only 6 characters/);
assert.ok(asked.includes("Weekend getaways near Mumbai"), "live page facts reach the AI"); assert.equal(light.body.results[0].opened.page.ok, true);
// document parts, no AI key
const part = await qc({ step: "review", units: [{ id: 1, label: "Summary", text: "Traffic grew. TBD add numbers. Lorem ipsum dolor." }] }, async () => { throw new Error("ANTHROPIC_API_KEY is not set"); });
assert.equal(part.body.mode, "rules"); assert.equal(part.body.results[0].res.R3.s, "fail"); assert.equal(part.body.results[0].res.Q8.s, "skip"); assert.ok(!part.body.results[0].res.R1);
// understand and read
const und = await qc({ step: "understand", client: "Brand", name: "blog qc", table: { head: ["Sr. No.", "Title", "Keywords", "CS Link", "Blog Content Link"], sample: [["1", "Best EVs", "ev", "https://x", "https://y"]], rows: 14 } },
  async () => '{"type":"blog_list","label":"Blog list with strategies","what":"Each row is one blog.","unit":"row","columns":[{"i":1,"role":"title"},{"i":3,"role":"strategy_link"},{"i":4,"role":"content_link"},{"i":9,"role":"title"},{"i":2,"role":"nonsense"}],"focus":["Outline followed","Keywords used"]}');
assert.equal(und.body.plan.type, "blog_list"); assert.equal(und.body.plan.unit, "row"); assert.deepEqual(und.body.plan.columns.map((c) => c.i), [1, 3, 4]);
assert.equal((await qc({ step: "understand", table: { head: ["a"], sample: [], rows: 1 } }, async () => { throw new Error("no key"); })).body.plan, null);
const rd = await qc({ step: "read", url: `https://docs.google.com/document/d/${DID}/edit` });
assert.equal(rd.status, 200); assert.equal(rd.body.kind, "gdoc"); assert.ok(rd.body.words > 200 && rd.body.headings.length === 3);
assert.equal((await qc({ step: "read", url: "https://docs.google.com/document/d/2AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcd/edit" })).status, 422);
assert.equal((await qc({ step: "nope" })).status, 400);
const livePg = await qc({ step: "pages", urls: ["https://brand.test/blog/a", "http://10.0.0.1/x", "https://brand.test/gone"] });
assert.match(livePg.body.pages[0].title, /^Weekend getaways near Mumbai/); assert.equal(livePg.body.pages[0].h1Count, 1); assert.equal(livePg.body.pages[1].ok, false); assert.equal(livePg.body.pages[2].ok, false);
// after the QC: client questions, corrected rows, a revised part
const cq = await qc({ step: "client", client: "Brand", name: "Blog tracker", findings: ["Index row 6: meta says Kasol"], summary: "Index | 99 blogs" }, async (sy, u) => { asked = u; return '{"questions":[{"question":"Why does the Coorg page mention Kasol?","about":"Index row 6","why":"Meta names another place","answer":"Copy error, fixed.","fix":"Correct the meta."},{"question":""}]}'; });
assert.equal(cq.body.questions.length, 1); assert.deepEqual(cq.body.brief, { state: "", pattern: "", prevent: "" }); assert.ok(asked.includes("1. Index row 6") && asked.includes("99 blogs"));
const rvz = await qc({ step: "revise", units: [{ id: 6, cells: [{ h: "Meta title", v: "Best Time to Visit Coorg & How to Reach Kasol Easily" }, { h: "URL", v: "x" }], remarks: ["Meta says Kasol; blog is Coorg."] }, { id: 7, cells: [], remarks: [] }] },
  async () => '[{"id":6,"changes":[{"column":"Meta title","value":"Best Time to Visit Coorg & How to Reach Coorg Easily","why":"Wrong place"},{"column":"Made up","value":"x"},{"column":"URL","value":"x"}]},{"id":99,"changes":[]}]');
assert.deepEqual(rvz.body.rows, [{ id: 6, changes: [{ column: "Meta title", value: "Best Time to Visit Coorg & How to Reach Coorg Easily", why: "Wrong place" }] }]);
const long = "H2: Summary\n" + "Organic clicks grew twelve percent. ".repeat(20);
assert.equal((await qc({ step: "rewrite", text: long, remarks: ["Fix TBD"] }, async () => "short")).body.text, long, "a reply that drops most of the text is not used");
assert.equal((await qc({ step: "rewrite", text: long, remarks: ["x"] }, async () => long.replace("twelve", "12"))).body.changed, true);
assert.equal((await qc({ step: "client", summary: "x" }, async () => { throw new Error("no key"); })).status, 502);
// the web app names and grades every test the server can return
const appJs = (await import("node:fs")).readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
for (const t of AI_TESTS.concat(RULE_TESTS)) assert.ok(appJs.includes(`["${t[0]}","${t[1]}"`), `app.js knows test ${t[0]}`);
// Teams: only Microsoft workflow hosts are accepted, and the card carries the problems.
{
  const { notify, teamsUrl, teamsCard } = await import("../supabase/functions/_shared/notify.js");
  assert.equal(teamsUrl("https://evil.example.com/hook"), null);
  assert.equal(teamsUrl("http://prod-1.westus.logic.azure.com/workflows/x"), null);
  assert.equal(teamsUrl("https://logic.azure.com.evil.io/x"), null);
  assert.ok(teamsUrl("https://prod-146.westus.logic.azure.com:443/workflows/abc/triggers/manual/paths/invoke?sig=1"));
  assert.ok(teamsUrl("https://abc.12.environment.api.powerplatform.com/powerautomate/automations/direct/workflows/x"));
  const card = teamsCard({ title: "QC result: A · B", status: "Not ready", items: Array.from({ length: 14 }, (_, i) => ({ sev: "Major", where: "row " + i, problem: "p", fix: "f" })), link: "https://perfomeiq.vercel.app" });
  assert.equal(card.type, "message");
  assert.equal(card.attachments[0].contentType, "application/vnd.microsoft.card.adaptive");
  assert.equal(card.attachments[0].content.body.filter((b) => /^\d+\. /.test(b.text)).length, 10);
  assert.equal(card.attachments[0].content.actions[0].url, "https://perfomeiq.vercel.app/");
  assert.equal((await notify({ hook: "https://example.com/x", message: {} })).status, 400);
  const realFetch = globalThis.fetch; let sent = null;
  globalThis.fetch = async (url, o) => { sent = { url, o }; return new Response("", { status: 202 }); };
  const okOut = await qc({ step: "notify", hook: "https://prod-1.westus.logic.azure.com:443/workflows/abc?sig=1", message: { title: "T", items: [] } });
  assert.equal(okOut.status, 200); assert.equal(sent.o.method, "POST"); assert.equal(sent.o.redirect, "manual"); assert.equal(JSON.parse(sent.o.body).type, "message");
  globalThis.fetch = async () => new Response("", { status: 404 });
  assert.equal((await qc({ step: "notify", hook: "https://prod-1.westus.logic.azure.com/workflows/abc", message: {} })).status, 502);
  globalThis.fetch = realFetch;
}
console.log("Universal QC tests passed.");
