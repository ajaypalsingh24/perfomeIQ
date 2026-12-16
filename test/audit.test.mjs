// GSC audit: periods, findings with their logic, the plan, the score, the charts and the workbook, from a fake pull.
import assert from "node:assert/strict";
import "../public/audit-core.js";
import { googleAudit, googleInspect } from "../supabase/functions/_shared/google.js";
const A = globalThis.AuditCore;

const P = A.periods("2026-12-16");
assert.deepEqual(P.cur, { start: "2026-09-15", end: "2026-12-13" });
assert.deepEqual(P.prev, { start: "2026-06-17", end: "2026-09-14" });
assert.deepEqual(P.months.map((m) => m.start), ["2026-09-01", "2026-10-01", "2026-11-01"]);
assert.equal(P.trend.start, "2025-08-20");
assert.ok(A.expected(1) > A.expected(3) && A.expected(3) > A.expected(10) && A.expected(15) < A.expected(10));

const r = (keys, clicks, impressions, position) => ({ keys: [].concat(keys), clicks, impressions, ctr: impressions ? clicks / impressions : 0, position });
const days = []; for (let t = Date.parse(P.trend.start); t <= Date.parse(P.trend.end); t += 864e5) days.push(new Date(t).toISOString().slice(0, 10));
const trend = days.map((d) => r(d, d >= P.cur.start ? 380 : 520, d >= P.cur.start ? 30000 : 18000, 8)), brandTrend = days.map((d) => r(d, d >= P.cur.start ? 300 : 320, 2000, 1.5));
const raw = { site: "sc-domain:gostops.com", periods: P, terms: ["gostops", "go stops"], trend, brandTrend,
  devCur: [r("MOBILE", 20000, 2000000, 9.5), r("DESKTOP", 14000, 700000, 6.1)], devPrev: [r("MOBILE", 27000, 1100000, 8.7), r("DESKTOP", 19000, 520000, 6.0)],
  country: [r("ind", 32000, 2500000, 7.6), r("usa", 1200, 90000, 12)], appearance: [],
  pagesCur: [r("https://gostops.com/stay/home", 9000, 120000, 10.4), r("https://gostops.com/blog/winter", 600, 100000, 7.6), r("https://gostops.com/blog/old-guide", 40, 60000, 22)],
  pagesPrev: [r("https://gostops.com/stay/home", 13000, 80000, 8.8), r("https://gostops.com/blog/old-guide", 900, 70000, 9)],
  queriesCur: [r("gostops", 7000, 13000, 1.1), r("places to visit in december in india", 20, 7000, 7.1), r("hostels in goa", 90, 9000, 12.4), r("how to reach kasol", 15, 3000, 9.2), r("goa hostel", 60, 4000, 4.2)],
  queriesPrev: [r("gostops", 8400, 13900, 1.06), r("hostels in goa", 140, 8000, 11), r("old query", 60, 900, 6)],
  queryPage: [r(["hostels in goa", "https://gostops.com/stay/Goa"], 50, 5000, 11.8), r(["hostels in goa", "https://gostops.com/blog/goa-hostels"], 40, 4000, 13.1), r(["places to visit in december in india", "https://gostops.com/blog/winter"], 20, 7000, 7.1)],
  months: [[r("https://gostops.com/blog/old-guide", 400, 30000, 8)], [r("https://gostops.com/blog/old-guide", 250, 26000, 12)], [r("https://gostops.com/blog/old-guide", 90, 22000, 19)]],
  sitemaps: [{ path: "https://gostops.com/sitemap.xml", lastSubmitted: "2026-01-02", lastDownloaded: "2026-10-01T00:00:00Z", isPending: false, isIndex: true, warnings: 3, errors: 0, submitted: 900 }] };
const inspect = [{ url: "https://gostops.com/stay/home", verdict: "PASS", coverage: "Submitted and indexed", googleCanonical: "https://gostops.com/stay/home", userCanonical: "https://gostops.com/stay/home", lastCrawl: "2026-12-10T00:00:00Z", richIssues: [] },
  { url: "https://gostops.com/blog/old-guide", verdict: "NEUTRAL", coverage: "Crawled - currently not indexed", googleCanonical: "https://gostops.com/blog/old", userCanonical: "https://gostops.com/blog/old-guide", lastCrawl: "2026-08-01T00:00:00Z", richIssues: ["FAQ: Missing field \"acceptedAnswer\""] }];
const a = A.analyse(raw, inspect, { today: "2026-12-16" });

assert.equal(Math.round(a.cur.clicks), 380 * 90); assert.equal(Math.round(a.prev.clicks), 520 * 90);
assert.ok(a.yoy, "16 months of days gives a year-ago figure");
const t = (re) => a.findings.find((x) => re.test(x.title));
assert.equal(t(/Clicks down/).sev, "Critical"); assert.match(t(/Clicks down/).title, /-27%/);
assert.ok(t(/Impressions \+67% while CTR/), "visibility up, CTR down");
assert.ok(t(/of clicks are branded/), "branded dependency");
assert.ok(t(/Mobile does worse/), "mobile gap");
assert.deepEqual(a.ctrGaps.map((q) => q.key).sort(), ["goa hostel", "how to reach kasol", "places to visit in december in india"], "page one with too few clicks");
assert.ok(a.ctrGaps.every((q, i, xs) => !i || xs[i - 1].gain >= q.gain), "biggest gain first");
// On a site where page-one CTR is low across the board (maps and boxes above every result), its own curve is the yardstick.
{ const qs = Array.from({ length: 8 }, (_, i) => r(`destination ${i}`, 30, 10000, 5.2)); const low = A.analyse(Object.assign({}, raw, { queriesCur: qs.concat([r("destination x", 10, 10000, 5.1)]), queriesPrev: [] }), [], { today: "2026-12-16" });
  assert.deepEqual(low.ctrGaps.map((q) => q.key), ["destination x"], "only the query far below the site's own 0.3% at position 5");
  assert.equal(low.ctrGaps[0].expectedCtr, 0.003); } assert.ok(a.ctrGaps.every((q) => !/gostops/.test(q.key)), "branded queries are left out");
assert.deepEqual(a.striking.map((q) => q.key).slice(0, 2), ["hostels in goa", "how to reach kasol"]);
assert.equal(a.cannibal[0].query, "hostels in goa"); assert.equal(a.cannibal[0].pages.length, 2);
assert.equal(a.decay[0].key, "https://gostops.com/blog/old-guide"); assert.equal(a.decay[0].lost, 310);
assert.equal(a.questions[0].key, "how to reach kasol");
assert.ok(a.lostQ.some((q) => q.key === "old query"));
assert.ok(t(/Sitemap has 3 warnings/) && t(/not been read for over a month/));
assert.equal(t(/not indexed/).sev, "Critical"); assert.ok(t(/different canonical/)); assert.ok(t(/not been crawled in 60 days/)); assert.ok(t(/Rich result issues/));
assert.ok(a.findings.every((x) => x.evidence && x.why && x.action), "every finding says what, why and what to do");
assert.equal(a.findings[0].sev, "Critical");
const issues = a.findings.filter((x) => x.kind === "issue");
assert.equal(a.score, Math.max(0, 100 - issues.reduce((s, x) => s + { Critical: 15, High: 8, Medium: 4, Low: 1 }[x.sev], 0)), "opportunities do not cost points");
assert.ok(a.plan.length && a.plan[0].when === "This week"); assert.ok(a.plan.every((x) => x.kind !== "insight"));
assert.ok(a.gain > 0 && a.gain < a.potential, "the realistic estimate sits under the potential");

assert.match(A.lineChart([{ name: "Clicks", color: "#4a3aff", values: [1, 5, 3] }], ["a", "b", "c"]), /^<svg[\s\S]*polyline[\s\S]*<\/svg>$/);
assert.match(A.barChart([{ label: "Mobile", value: 3 }]), /<rect/); assert.match(A.stackChart([{ label: "Nov", a: 2, b: 3 }]), /<rect/);
const S = A.sheets(a);
assert.deepEqual(Object.keys(S).slice(0, 4), ["Summary", "Findings", "Action plan", "Monthly trend"]);
assert.equal(S.Findings.length, a.findings.length + 1); assert.equal(S["Index inspection"].length, 3);

// The server pulls: one round of Search Console calls, the sitemaps, and URL Inspection in fives.
const calls = [];
globalThis.fetch = async (u, o) => { if (/oauth2/.test(u)) return new Response(JSON.stringify({ access_token: "t" }), { status: 200 });
  calls.push(String(u)); if (/sitemaps/.test(u)) return new Response(JSON.stringify({ sitemap: [{ path: "s.xml", warnings: "2", errors: "0", contents: [{ submitted: "10" }] }] }), { status: 200 });
  if (/urlInspection/.test(u)) { const b = JSON.parse(o.body); return new Response(JSON.stringify({ inspectionResult: { indexStatusResult: { verdict: "PASS", coverageState: "Submitted and indexed", googleCanonical: b.inspectionUrl, userCanonical: b.inspectionUrl, lastCrawlTime: "2026-12-01T00:00:00Z" } } }), { status: 200 }); }
  return new Response(JSON.stringify({ rows: [{ keys: ["x"], clicks: 1, impressions: 2, ctr: 0.5, position: 3 }] }), { status: 200 }); };
const out = await googleAudit({ refresh_token: "r", site: "sc-domain:g.com", brand: ["g"], periods: P }, {});
assert.equal(out.status, 200, JSON.stringify(out.body)); assert.equal(calls.filter((c) => /searchAnalytics/.test(c)).length, 14); assert.equal(out.body.sitemaps[0].warnings, 2);
const ins = await googleInspect({ refresh_token: "r", site: "sc-domain:g.com", urls: ["https://g.com/a", "https://g.com/b"] }, {});
assert.equal(ins.body.results.length, 2); assert.equal(ins.body.results[0].verdict, "PASS");
assert.equal((await googleAudit({ refresh_token: "r", site: "x", periods: {} }, {})).status, 400);
console.log("Audit tests passed.");
