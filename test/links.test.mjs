// Backlinks QC (GARUD Shield): the nine checks K1 to K9, the page reader and the server step.
import assert from "node:assert/strict";
import "../public/link-core.js";
import { linkFacts } from "../supabase/functions/_shared/page.js";
const L = globalThis.LinkCore;
const T = "2026-12-17";

const head = ["S.No", "Date", "Referring Page URL", "Target URL", "Anchor Text", "Link Type", "Status"];
const R = (n, date, page, target, anchor, type, status) => [String(n), date, page, target, anchor, type, status];
const aoa = [head,
  R(1, "02/12/2026", "https://blogone.com/seo-tips", "https://client.com/services/seo", "best seo agency", "Article", "Live"),
  R(2, "03/12/2026", "https://newsdaily.org/post/1", "https://client.com/services/seo", "best seo agency", "Article", "Live"),
  R(3, "04/12/2026", "https://forum.example.net/t/22", "https://client.com/services/seo", "best seo agency", "Comment", "Live"),
  R(4, "2026-12-05", "https://blogone.com/seo-tips", "https://client.com/", "Client Co", "Article", "Live"),
  R(5, "", "https://dir.example.io/listing/client", "https://client.com/contact", "client.com", "Directory", "Pending"),
  R(6, "31/12/2026", "https://site6.com/a", "https://other.com/page", "best seo agency", "Profile", "Removed"),
  R(7, "07/12/2026", "https://blogone.com/another", "https://client.com/blog/link-building-guide", "cheap flights to goa", "Article", "Live"),
  R(8, "sometime", "https://site8.com/x", "", "click here", "", "Live"),
  R(9, "09/12/2026", "https://blogone.com/third", "https://client.com/services/seo", "seo services", "Footer", "Live"),
  R(10, "10/12/2026", "https://site10.com/b", "https://client.com/services/seo", "seo services", "Article", "Live")];

// The table is found, with every column named.
const t = L.findTable(aoa);
assert.ok(t); assert.equal(t.hi, 0);
assert.deepEqual([t.c.page, t.c.target, t.c.anchor, t.c.place, t.c.date, t.c.status], [2, 3, 4, 5, 1, 6]);
assert.equal(L.isBacklinkSheet([["Keyword", "Volume"], ["seo", "100"]]), false);
// A header lower down (after a title row) is found too.
assert.equal(L.findTable([["Backlinks for December"], head].concat(aoa.slice(1))).hi, 1);

const colours = { 1: "00FF00", 2: "00FF00", 3: "00FF00", 4: "00FF00", 7: "00FF00", 9: "FF0000", 10: "00FF00", 5: "FFFF00", 6: "00FF00", 8: "" };
const run = L.sheetChecks({ aoa, brand: "Client Co", site: "https://client.com", today: T, colourOf: (x) => colours[x.n - 1] || "" });
const by = (code) => run.findings.filter((f) => f.check === code);
assert.equal(run.rows.length, 10);

// K1: "best seo agency" is 4 of 10 anchors, over a fifth.
const k1 = by("K1"); assert.ok(k1.some((f) => /“best seo agency” is used on 4 of 10/.test(f.problem) && f.sev === "Major"), JSON.stringify(k1));
assert.equal(L.anchorKind("Client Co", "Client Co", "https://client.com"), "brand"); assert.equal(L.anchorKind("client.com", "", ""), "url");
assert.equal(L.anchorKind("click here", "", ""), "generic"); assert.equal(L.anchorKind("seo services", "Client Co", "https://client.com"), "keyword");

// K2: the same page twice is Major; blogone.com supplies 4 links, a Minor.
const k2 = by("K2"); assert.ok(k2.some((f) => f.sev === "Major" && f.rows.join() === "2,5"), JSON.stringify(k2));
assert.ok(k2.some((f) => f.sev === "Minor" && /blogone\.com/.test(f.problem)));

// K3: a blank placement, and 4 of 10 weak placements (comment, directory, profile, footer).
const k3 = by("K3"); assert.ok(k3.some((f) => f.sev === "Minor" && f.rows.join() === "9")); assert.ok(k3.some((f) => f.sev === "Major" && /4 of 10/.test(f.problem)));

// K5: a missing target is Major; a target on another website is Critical.
const k5 = by("K5"); assert.ok(k5.some((f) => f.sev === "Major" && f.rows.join() === "9")); assert.ok(k5.some((f) => f.sev === "Critical" && f.rows.join() === "7"));

// K7: a blank date, a non-date, a future date, and mixed formats.
const k7 = by("K7");
assert.ok(k7.some((f) => /no date/.test(f.problem) && f.rows.join() === "6"));
assert.ok(k7.some((f) => /not a real date/.test(f.problem) && f.rows.join() === "9"));
assert.ok(k7.some((f) => /future/.test(f.problem) && f.rows.join() === "7"));
assert.ok(k7.some((f) => /2 formats/.test(f.problem) && f.sev === "Minor"));
assert.equal(L.dateFormat("2026-12-05"), "YYYY-MM-DD"); assert.equal(L.dateValue("05/12/2026", "DD/MM/YYYY"), "2026-12-05");
assert.equal(L.dateValue("31/02/2026", "DD/MM/YYYY") === null, false); // the format is right; day 31 in Feb is not checked
assert.equal(L.dateFormat("5 Dec 2026"), "D Month YYYY");
assert.equal(L.dateChecks([], { head: ["URL"], c: { date: -1 } }, T)[0].check, "K7"); // no date column at all

// K8: "cheap flights to goa" pointing at a link-building guide does not match.
const k8 = by("K8"); assert.ok(k8.some((f) => f.rows.includes(8)), JSON.stringify(k8));
assert.ok(!k8.some((f) => f.rows.includes(2)), "seo anchor to /services/seo matches");

// K9: the sheet's habit is Live = green; the red Live row 10 is flagged. Removed but green is flagged by meaning.
const k9 = by("K9");
assert.ok(k9.some((f) => f.rows.join() === "10" && /coloured red/.test(f.problem) && /other “Live” rows are green/.test(f.problem)), JSON.stringify(k9));
assert.ok(k9.some((f) => f.rows.join() === "7" && /Removed/.test(f.problem) && /green/.test(f.problem)));
assert.equal(L.colourName("00B050"), "green"); assert.equal(L.colourName("FFC000"), "orange"); assert.equal(L.colourName(""), "no colour");
// No colours at all (a CSV copy): nothing to say.
assert.equal(L.sheetChecks({ aoa, today: T, colourOf: () => "" }).findings.filter((f) => f.check === "K9").length, 0);
// An agency that colours Live rows yellow, consistently, is not wrong.
const yellow = L.colourChecks(L.rowsOf(aoa, t), t, (x) => (x.r[6] === "Live" ? "FFFF00" : ""));
assert.equal(yellow.length, 0);

// Every finding names its rows, a problem and a fix.
run.findings.forEach((f) => { assert.ok(f.problem && f.fix && f.where, JSON.stringify(f)); assert.ok(["Critical", "Major", "Minor"].includes(f.sev)); });
// The checklist has the nine checks; five are left to code only.
assert.deepEqual(L.CHECKS.map((c) => c[0]), ["K1", "K2", "K3", "K4", "K5", "K6", "K7", "K8", "K9"]);
assert.deepEqual([...L.RULE_ONLY].sort(), ["K1", "K2", "K6", "K7", "K9"]);

// The page reader: the link to the client, its anchor, rel and zone, and the other sites it links to.
const page = `<html><head><title>SEO tips</title><script>var x='<a href="https://client.com/x">no</a>'</script></head><body>
  <nav><a href="https://navsite.com">Nav</a></nav>
  <article class="post"><p>Read <a href="https://client.com/services/seo/" rel="nofollow">best SEO agency</a> today.</p>
  <p><a href="https://wiki.org/a">wiki</a> <a href="https://blogone.com/inner">inner</a></p></article>
  <div class="comments"><div class="comment-body"><a href="https://www.client.com/contact">my site</a></div></div>
  <footer><a href="https://client.com/">Client Co</a> ${Array.from({ length: 60 }, (_, i) => `<a href="https://spam${i}.net/">s</a>`).join(" ")}</footer></body></html>`;
const f = linkFacts(page, "https://blogone.com/seo-tips", ["https://client.com/services/seo"], "");
assert.equal(f.matches.length, 1); assert.equal(f.matches[0].text, "best SEO agency"); assert.equal(f.matches[0].rel, "nofollow"); assert.equal(f.matches[0].zone, "content");
assert.deepEqual(f.clientLinks.map((l) => l.zone), ["content", "comment", "footer"]);
assert.equal(f.externalDomains, 62, "navsite, wiki and 60 spam sites, the client itself not counted, the page's own host not counted, script text ignored");

// The live checks: removed, wrong target, link farm, placement, anchor, nofollow.
const facts = [
  { n: 2, row: aoa[1], page: aoa[1][2], target: aoa[1][3], ok: true, status: 200, matches: f.matches, clientLinks: f.clientLinks, externalDomains: f.externalDomains },
  { n: 3, row: aoa[2], page: aoa[2][2], target: aoa[2][3], ok: false, status: 404, matches: [], clientLinks: [] },
  { n: 4, row: aoa[3], page: aoa[3][2], target: aoa[3][3], ok: true, status: 200, matches: [], clientLinks: [], externalDomains: 3 },
  { n: 8, row: aoa[7], page: aoa[7][2], target: aoa[7][3], ok: true, status: 200, matches: [], clientLinks: [{ href: "https://client.com/blog/other", text: "cheap flights to goa", rel: "", zone: "footer" }], externalDomains: 4 }];
const live = L.liveChecks(facts, t, "Client Co"), lc = (code) => live.filter((x) => x.check === code);
assert.ok(lc("K6").some((x) => x.sev === "Critical" && /HTTP 404/.test(x.problem) && x.rows.join() === "3"));
assert.ok(lc("K6").some((x) => x.sev === "Critical" && /no link to the client/.test(x.problem) && x.rows.join() === "4"));
assert.ok(lc("K5").some((x) => x.rows.join() === "8" && /not to the target/.test(x.problem)));
assert.ok(lc("K4").some((x) => x.rows.join() === "2" && /62 different websites/.test(x.problem)));
assert.ok(lc("K3").some((x) => x.rows.join() === "8" && /sits in the footer/.test(x.problem)));
assert.ok(lc("K3").some((x) => /nofollow/.test(x.problem) && x.rows.join() === "2"));

// The server step: fetches each page, refuses private addresses, and returns the facts.
const { qc } = await import("../supabase/functions/_shared/qc.js");
const realFetch = globalThis.fetch;
globalThis.fetch = async (u) => { const url = String(u);
  if (url.includes("gone.example.com")) return new Response("missing", { status: 404, headers: { "content-type": "text/html" } });
  return new Response(page, { status: 200, headers: { "content-type": "text/html" } }); };
try {
  const res = await qc({ step: "backlinks", site: "client.com", links: [{ page: "https://blogone.com/seo-tips", target: "https://client.com/services/seo" }, { page: "https://gone.example.com/x", target: "" }, { page: "http://127.0.0.1/admin", target: "" }] }, async () => "");
  assert.equal(res.status, 200); const [a, b, c] = res.body.links;
  assert.equal(a.ok, true); assert.equal(a.matches.length, 1); assert.equal(a.matches[0].rel, "nofollow"); assert.equal(a.externalDomains, 62);
  assert.equal(b.ok, false); assert.equal(b.status, 404);
  assert.equal(c.ok, false); assert.match(c.note || "", /not allowed|private|blocked/i);
} finally { globalThis.fetch = realFetch; }

console.log("Backlinks QC tests passed.");
