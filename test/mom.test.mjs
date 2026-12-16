// MoM analysis: the months, page and query types, the seven tabs in the team's format, the insights, and
// the server pull against a fake Search Console. Figures are Gostop's November 2026 sheet.
import assert from "node:assert/strict";
import "../public/mom-core.js";
import { googleMom } from "../supabase/functions/_shared/google.js";
const M = globalThis.MomCore;

// The last full month, with Search Console's three unfinished days allowed for.
assert.deepEqual(M.months("2026-12-16"), { cur: { start: "2026-11-01", end: "2026-11-30" }, prev: { start: "2026-10-01", end: "2026-10-31" } });
assert.deepEqual(M.months("2026-12-02").cur, { start: "2026-10-01", end: "2026-10-31" });
assert.deepEqual(M.months("2027-01-20"), { cur: { start: "2026-12-01", end: "2026-12-31" }, prev: { start: "2026-11-01", end: "2026-11-30" } });
assert.equal(M.label({ start: "2026-11-01", end: "2026-11-30" }), "01st Nov - 30th Nov 26");
assert.equal(M.label({ start: "2026-10-01", end: "2026-10-31" }), "01st Oct - 31st Oct 26");

// Page types: the client's own rules first, then the usual shapes.
const rules = M.parseRules("/stay/home = Home page\n/itinerary/ = Itinerary\n^/stay/[^/]+/[^/]+$ = Listing pages\n^/stay/[^/]+$ = Destination");
assert.equal(M.pageType("https://gostops.com/stay/home", rules), "Home page");
assert.equal(M.pageType("https://gostops.com/stay/Goa", rules), "Destination");
assert.equal(M.pageType("https://gostops.com/stay/goa/pluscandolim-hostel", rules), "Listing pages");
assert.equal(M.pageType("https://gostops.com/stay/Goa/itinerary/butterflybeach", rules), "Itinerary");
assert.equal(M.pageType("https://gostops.com/blog/things-to-do-in-rishikesh/", rules), "Blog");
assert.equal(M.pageType("https://x.com/"), "Home page");

const row = (key, clicks, impressions, ctr, position) => ({ key, clicks, impressions, ctr, position });
const raw = { months: [{ start: "2026-11-01", end: "2026-11-30" }, { start: "2026-10-01", end: "2026-10-31" }],
  totals: { overall: [row("", 45969, 3110092, 0.0148, 7.4), row("", 46744, 1622896, 0.0288, 7.3)],
    branded: [row("", 40039, 1190432, 0.0336, 7.2), row("", 41798, 826490, 0.0506, 6.9)],
    nonBranded: [row("", 5930, 1919660, 0.0031, 7.6), row("", 4946, 796406, 0.0062, 7.8)] },
  pages: [[row("https://gostops.com/stay/home", 12938, 119099, 0.1086, 10.46), row("https://gostops.com/stay/Goa", 1097, 44071, 0.0249, 6.04),
    row("https://gostops.com/blog/best-winter-destinations-in-india/", 580, 100154, 0.0058, 7.6), row("https://gostops.com/blog/snowfall-vaishno-devi-winter-guide/", 592, 72501, 0.0082, 4.43)],
    [row("https://gostops.com/stay/home", 15053, 80220, 0.1876, 8.79), row("https://gostops.com/stay/Goa", 1395, 44087, 0.0316, 5.35),
    row("https://gostops.com/blog/snowfall-vaishno-devi-winter-guide/", 47, 6759, 0.007, 4.27)]],
  queries: [[row("gostops", 7272, 13767, 0.5282, 1.13), row("go stops", 1436, 2913, 0.493, 1.05), row("butterfly beach", 86, 20379, 0.0042, 1.97)],
    [row("gostops", 8458, 13928, 0.6073, 1.06), row("go stops", 1691, 3108, 0.5441, 1.07), row("butterfly beach", 0, 23, 0, 2.13)]],
  nbPages: [[row("https://gostops.com/blog/best-winter-destinations-in-india/", 306, 62087, 0.0049, 7.8)], []],
  nbQueries: [[row("butterfly beach", 86, 20379, 0.0042, 1.97), row("places to visit in december in india", 45, 6755, 0.0067, 8.19)], [row("butterfly beach", 0, 23, 0, 2.13)]] };
const m = M.build(raw, ["gostops", "go stops", "gostop"], rules);

// The tabs, named and ordered as in the team's sheet.
const S = M.sheets(m);
assert.deepEqual(Object.keys(S), ["Summary", "Branded Queries", "Blogs Wins", "Pages", "Queries", "Non-Branded Pages", "Non-Branded Queries"]);
assert.deepEqual(S.Summary[0], ["Month", "01st Nov - 30th Nov 26", "01st Oct - 31st Oct 26", "Diff.", "% Change"]);
assert.deepEqual(S.Summary[1], ["Clicks", 45969, 46744, -775, "-1.66%"]);
assert.deepEqual(S.Summary[2], ["Impressions", 3110092, 1622896, 1487196, "91.64%"]);
assert.deepEqual(S.Summary[3], ["CTR", "1.48%", "2.88%", "-1.40%", "-48.61%"]);
assert.deepEqual(S.Summary[4], ["Avg Position", 7.4, 7.3, -0.1, "-1.35%"]);
assert.deepEqual(S.Summary[8], ["Non-branded Position", 7.6, 7.8, 0.2, "2.63%"]);
assert.deepEqual(S.Pages[1].slice(0, 5), ["Top Pages", "Page type", "01st Nov - 30th Nov 26", "01st Oct - 31st Oct 26", "Diff."]);
assert.deepEqual(S.Pages[2], ["https://gostops.com/stay/home", "Home page", 12938, 15053, -2115, 119099, 80220, 38879, "10.86%", "18.76%", "-7.90%", 10.46, 8.79, -1.67]);
assert.equal(S.Queries[2][1], "Branded"); assert.equal(S.Queries[2][0], "gostops", "biggest loss first");
assert.deepEqual(S["Branded Queries"].slice(2).map((r) => r[0]), ["gostops", "go stops"]);
assert.equal(S["Blogs Wins"][2][0], "https://gostops.com/blog/best-winter-destinations-in-india/", "biggest blog gain first (+580)");
assert.equal(S["Blogs Wins"][3][0], "https://gostops.com/blog/snowfall-vaishno-devi-winter-guide/");
assert.equal(S["Blogs Wins"][2][12], "", "no position change shown when a month has no position");
assert.equal(S["Non-Branded Queries"].length, 4); assert.equal(S["Non-Branded Queries"][2][0], "butterfly beach");

// Insights a strategist would say, each with its numbers.
const ins = M.insights(m).map((x) => x.text);
assert.ok(ins[0].startsWith("Clicks fell 1.7% month on month: 46,744 → 45,969 (-775)"), ins[0]);
assert.ok(ins.some((t) => /Impressions \+91\.6% but CTR -48\.6%/.test(t)), "visibility up, CTR down is explained");
assert.ok(ins.some((t) => /Branded clicks -4.2% \(-1,759\); non-branded \+19.9% \(\+984\)\. The fall is in branded search/.test(t)));
assert.ok(!ins.some((t) => /hides for privacy/.test(t)), "branded + non-branded is the whole here");
assert.ok(M.insights(Object.assign({}, m, { totals: Object.assign({}, m.totals, { branded: [row("", 26129, 0, 0, 0), row("", 29468, 0, 0, 0)], nonBranded: [row("", 6243, 0, 0, 0), row("", 5347, 0, 0, 0)] }) })).some((t) => /13,597 clicks \(30%\) came from searches Google hides/.test(t.text)));
assert.ok(ins.some((t) => /Ranking slipped on \/stay\/home \(8\.8 → 10\.5\)/.test(t)));
assert.ok(ins.some((t) => /Blog wins: \/blog\/best-winter-destinations-in-india\/ \(\+580\), \/blog\/snowfall-vaishno-devi-winter-guide\/ \(\+545\)/.test(t)));

// The server pull: two months, fourteen calls, branded split with one case-insensitive pattern.
const seen = [];
globalThis.fetch = async (url, opt) => {
  if (/oauth2/.test(url)) return new Response(JSON.stringify({ access_token: "t" }), { status: 200 });
  const b = JSON.parse(opt.body); seen.push(b);
  const f = b.dimensionFilterGroups && b.dimensionFilterGroups[0].filters[0];
  const nov = b.startDate === "2026-11-01", base = nov ? 100 : 120;
  const rows = b.dimensions ? [{ keys: [b.dimensions[0] === "page" ? "https://g.com/blog/a" : f ? "beach" : "gostops"], clicks: base, impressions: 1000, ctr: base / 1000, position: 3 }]
    : [{ clicks: f ? (f.operator === "includingRegex" ? base * 0.8 : base * 0.2) : base, impressions: 1000, ctr: 0.1, position: 4 }];
  return new Response(JSON.stringify({ rows }), { status: 200 });
};
const out = await googleMom({ refresh_token: "r", site: "sc-domain:g.com", brand: ["gostops", "go stops"], months: raw.months }, { clientId: "c", clientSecret: "s" });
assert.equal(out.status, 200, JSON.stringify(out.body));
assert.equal(seen.length, 14);
assert.ok(seen.some((b) => b.dimensionFilterGroups && b.dimensionFilterGroups[0].filters[0].expression === "(?i)(gostops|go stops)"));
assert.equal(out.body.totals.branded[0].clicks, 80); assert.equal(out.body.totals.nonBranded[1].clicks, 24);
assert.equal(out.body.pages[0][0].key, "https://g.com/blog/a");
assert.equal((await googleMom({ refresh_token: "r", site: "x", months: [] }, {})).status, 400);

console.log("MoM tests passed.");

// Email: addresses checked, the Excel attached, nothing sent without a key.
const { mailBody, sendReport } = await import("../supabase/functions/_shared/mail.js");
assert.ok(mailBody({ to: "not an email", subject: "x", file: "AAA" }).error);
const mb = mailBody({ to: "a@b.com, c@d.in", subject: "Gostop MoM", lines: ["Clicks fell <b>1.7%</b>"], file: "AAA", filename: "Gostop MoM.xlsx" });
assert.deepEqual(mb.to, ["a@b.com", "c@d.in"]); assert.equal(mb.attachments[0].filename, "Gostop MoM.xlsx"); assert.ok(mb.html.includes("&lt;b&gt;"), "lines are escaped");
assert.equal((await sendReport({ to: "a@b.com", subject: "x", file: "A" }, {})).status, 400);
let sent = null; globalThis.fetch = async (u, o) => { sent = JSON.parse(o.body); return new Response(JSON.stringify({ id: "m1" }), { status: 200 }); };
assert.equal((await sendReport({ to: "a@b.com", subject: "x", file: "A" }, { RESEND_API_KEY: "k", MAIL_FROM: "R <r@x.com>" })).body.id, "m1");
assert.equal(sent.from, "R <r@x.com>"); assert.equal(sent.attachments[0].content, "A");
console.log("Mail tests passed.");

// Search Console takes only "and" filter groups: the branded split is one case-insensitive pattern.
{ const { googleStats } = await import("../supabase/functions/_shared/google.js"); const bodies = [];
  globalThis.fetch = async (u, o) => { if (/oauth2/.test(u)) return new Response(JSON.stringify({ access_token: "t" }), { status: 200 }); bodies.push(JSON.parse(o.body)); return new Response(JSON.stringify({ rows: [{ clicks: 1, impressions: 2, ctr: 0.5, position: 1 }] }), { status: 200 }); };
  const r = await googleStats({ refresh_token: "r", site: "x", start: "2026-11-01", end: "2026-11-30", brand: ["gostops", "go stops"] }, {});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(bodies.filter((b) => b.dimensionFilterGroups).every((b) => !b.dimensionFilterGroups[0].groupType && b.dimensionFilterGroups[0].filters.length === 1 && b.dimensionFilterGroups[0].filters[0].expression === "(?i)(gostops|go stops)")); }
console.log("Branded filter test passed.");
