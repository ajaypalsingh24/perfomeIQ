// PerformIQ 2.0 rules: plan, statuses, billing, health, drops, scope changes, Today.
import assert from "node:assert/strict";
import "../public/ops-core.js";
const O = globalThis.OpsCore;
const T = "2026-12-16";

// Scope text reads the way the team writes it, and files follow the kind of work.
const items = O.parseScope("Blogs 10\nBacklinks - 20\nReddit posts: 5");
assert.deepEqual(items.map((i) => [i.name, i.count]), [["Blogs", 10], ["Backlinks", 20], ["Reddit posts", 5]]);
assert.equal(O.defaultFiles("Blogs", 10), 10); assert.equal(O.defaultFiles("Backlinks", 20), 1); assert.equal(O.defaultFiles("Blogs", 30), 1);

// The plan: one line per file, deadlines inside the month, the last one on the due day.
const plan = O.buildPlan({ items: [{ name: "Blogs", count: 4, owner: "Priya", line: "SEO retainer" }, { name: "Backlinks", count: 20 }] }, "2026-02", "Rohan");
assert.equal(plan.length, 5);
assert.deepEqual(plan.map((p) => p.due), ["2026-02-05", "2026-02-12", "2026-02-18", "2026-02-25", "2026-02-25"]);
assert.equal(plan[0].name, "Blogs 1 of 4"); assert.equal(plan[4].name, "Backlinks (20)");
assert.equal(plan[4].owner, "Rohan", "falls back to the account manager"); assert.equal(plan[0].line, "SEO retainer");

// Built on the 16th, nothing is born overdue: deadlines run from the 19th to the 25th.
const mid = O.buildPlan({ items: [{ name: "Blogs", count: 3 }] }, "2026-12", "", "2026-12-16");
assert.deepEqual(mid.map((p) => p.due), ["2026-12-19", "2026-12-22", "2026-12-25"]);
assert.ok(mid.every((p) => O.itemStatus(p, null, "2026-12-16") !== "overdue"));
// A retainer approved on the 16th is ready from the 16th, not the 1st.
assert.equal(O.lineState({ name: "R", amount: 1, rule: "monthly" }, [], null, "2026-12", "2026-12-16", "2026-12-16").readyDays, 0);

// Statuses from the run, else from the date.
const run = (m, cleared) => ({ meta: Object.assign({ c: 0, m: 0, n: 0, v: 0, s: 0 }, m), cleared: Boolean(cleared) });
const it = { due: "2026-12-14", status: "planned" };
assert.equal(O.itemStatus(it, null, T), "overdue");
assert.equal(O.itemStatus({ due: "2026-12-18" }, null, T), "due_soon");
assert.equal(O.itemStatus({ due: "2026-12-25" }, null, T), "planned");
assert.equal(O.itemStatus(it, run({ c: 2 }), T), "blocked");
assert.equal(O.itemStatus(it, run({ m: 1 }), T), "fix");
assert.equal(O.itemStatus(it, run({ s: 1 }), T), "signoff");
assert.equal(O.itemStatus(it, run({ s: 3 }, true), T), "ready");
assert.equal(O.itemStatus(it, run({}), T), "qc");
assert.equal(O.itemStatus({ due: "2026-12-14", status: "sent" }, run({ c: 1 }), T), "sent");
assert.equal(O.columnOf("blocked"), "fix"); assert.equal(O.columnOf("overdue"), "todo");

// A run finds its plan line by the line's words and number.
const p2 = O.buildPlan({ items: [{ name: "Blogs", count: 3 }, { name: "Reddit posts", count: 5 }] }, "2026-12", "");
assert.equal(O.matchItem(p2, "Blog QC sheet #2").key, "Blogs#2");
assert.equal(O.matchItem(p2, "Reddit post 4 - December").key, "Reddit posts#4");
assert.equal(O.matchItem(p2, "Technical audit"), null);

// Billing: monthly lines are ready on the 1st; sign-off lines when every file is signed off.
const files = [{ line: "Reddit", status: "ready" }, { line: "Reddit", status: "sent" }, { line: "Content", status: "fix" }];
assert.equal(O.lineState({ name: "SEO", amount: 80000, rule: "monthly" }, files, null, "2026-12", T).readyDays, 15);
assert.equal(O.lineState({ name: "Reddit", amount: 30000, rule: "signoff" }, files, { stage: "ready", ready_at: "2026-12-13" }, "2026-12", T).readyDays, 3);
assert.equal(O.lineState({ name: "Content", amount: 20000, rule: "signoff" }, files, null, "2026-12", T).state, "not_due");
assert.equal(O.lineState({ name: "Empty", amount: 1, rule: "signoff" }, files, null, "2026-12", T).state, "not_due", "no files, nothing to bill on");
assert.equal(O.lineState({ name: "SEO", amount: 1, rule: "monthly" }, files, { stage: "raised" }, "2026-12", T).state, "raised");
assert.equal(O.chaseLadder(1), "Finance"); assert.equal(O.chaseLadder(3), "Account manager"); assert.equal(O.chaseLadder(15), "Finance head");

// Drops: week on week and on last year; a seasonal dip is not an alert.
const snap = { d7: { clicks: 2450 }, prev7: { clicks: 3400 }, yoy7: { clicks: 3300 },
  pages: [{ page: "/a", before: 900, now: 500 }, { page: "/b", before: 700, now: 450 }, { page: "/c", before: 400, now: 300 }, { page: "/d", before: 300, now: 233 }, { page: "/e", before: 1100, now: 1050 }] };
const dr = O.dropCheck(snap);
assert.equal(dr.kind, "site"); assert.equal(Math.round(dr.wow * 100), -28); assert.equal(dr.pages.length, 4);
assert.equal(Math.round(dr.share * 100), 86, "four pages carry 86% of the drop");
assert.equal(O.dropCheck(Object.assign({}, snap, { yoy7: { clicks: 2400 } })), null, "down on the week but up on last year");
assert.equal(O.dropCheck({ d7: { clicks: 980 }, prev7: { clicks: 1000 }, pages: [{ page: "/x", before: 400, now: 250 }] }).kind, "page");
assert.equal(O.dropCheck({ d7: { clicks: 980 }, prev7: { clicks: 1000 }, pages: [] }), null);
assert.equal(O.dropCheck({ d7: { clicks: 6 }, prev7: { clicks: 10 }, pages: [] }), null, "a small site's dip is noise");

// KPIs from the last 28 days; position is better when lower.
const k = O.kpiCheck([{ kpi: "clicks", target: 12000 }, { kpi: "position", target: 12 }, { kpi: "ctr", target: 0.02 }], { d28: { clicks: 10400, position: 9.8 } });
assert.deepEqual(k.map((x) => x.ok), [false, true, null]);
// Branded and non-branded targets read their own half; the month's figures when given.
const k2 = O.kpiCheck([{ kpi: "nonBranded.clicks", target: 6000 }, { kpi: "branded.ctr", target: 0.03 }, { kpi: "nonBranded.position", target: 8 }],
  { overall: { clicks: 45969 }, branded: { clicks: 40039, ctr: 0.0336 }, nonBranded: { clicks: 5930, position: 7.6 } });
assert.deepEqual(k2.map((x) => [x.scope, x.kpi, x.ok]), [["nonBranded", "clicks", false], ["branded", "ctr", true], ["nonBranded", "position", true]]);

// Health: the blueprint's four sample clients come out at 56, 65, 80 and 95.
const H = (o) => O.health(Object.assign({ items: [], lines: [], kpis: [], drop: null, repeats: 0 }, o));
const abc = H({ items: [{ status: "overdue" }, { status: "overdue" }, { status: "ready" }], kpis: [{ ok: false }, { ok: false }, { ok: true }], lines: [{ name: "Reddit", state: "ready", readyDays: 3 }] });
assert.equal(abc.score, 56); assert.equal(abc.band, "At risk"); assert.equal(abc.reasons.length, 3);
assert.equal(H({ drop: dr, kpis: [{ ok: false }, { ok: false }], lines: [{ name: "SEO", state: "ready", readyDays: 15 }] }).score, 65);
assert.equal(H({ items: [{ status: "blocked" }], repeats: 1 }).score, 80);
const nw = H({ kpis: [{ ok: false }] }); assert.equal(nw.score, 95); assert.equal(nw.band, "Healthy");
assert.equal(H({ lines: [{ name: "x", state: "ready", readyDays: 2 }] }).score, 100, "two days of grace");
assert.equal(H({ items: Array(10).fill({ status: "blocked" }) }).score, 0, "never below 0");
assert.equal(O.band(84), "Watch"); assert.equal(O.band(59), "At risk");

// Scope change: SOW v4 for ABC adds 5 blogs and 5 Reddit posts, fee 1,00,000 to 1,15,000.
const v3 = { items: [{ name: "Blogs", count: 10 }, { name: "Reddit posts", count: 5 }], lines: [{ amount: 70000 }, { amount: 30000 }] };
const v4 = { items: [{ name: "Blogs", count: 15 }, { name: "Reddit posts", count: 10 }], lines: [{ amount: 75000 }, { amount: 40000 }] };
const df = O.scopeDiff(v3, v4);
assert.deepEqual(df.changes.map((c) => [c.name, c.from, c.to]), [["Blogs", 10, 15], ["Reddit posts", 5, 10]]);
assert.equal(df.feeFrom, 100000); assert.equal(df.feeTo, 115000);

// Today: worst first, each with an owner and a source.
const acts = O.sortActions(O.actions({ name: "ABC", am: "Rohan", items: [{ name: "Blog 3", status: "overdue", due: "2026-12-12", owner: "Priya" }, { name: "Blog 9", status: "due_soon", due: "2026-12-18", owner: "Kabir" }],
  lines: [{ name: "Reddit", state: "ready", readyDays: 3, amount: 30000 }], drop: null }, T));
assert.deepEqual(acts.map((a) => a.kind), ["overdue", "bill", "due"]);
assert.equal(acts[0].level, "critical"); assert.equal(acts[1].owner, "Account manager"); assert.ok(acts.every((a) => a.src && a.owner));
assert.equal(O.money(110000), "₹1,10,000");

console.log("ops: all rules pass");

// Reading a scope-of-work file: a table with quantities and fees, and a text SOW.
assert.equal(O.serviceOf("Off-page link building"), "Backlinks"); assert.equal(O.serviceOf("Reddit Thread"), "Reddit threads"); assert.equal(O.serviceOf("GMB posting"), "Local SEO");
const sow = O.scopeFromTable([["Gostop SOW, December"], [], ["S.No", "Deliverable", "Quantity per month", "Owner", "Fee (INR)"],
  ["1", "Content Strategies", "7", "Priya Nair", ""], ["2", "Blog content creation", "7", "Priya Nair", "35,000"], ["3", "Backlinks", "30", "Rohan", "20,000"],
  ["4", "Guest Post", "5", "Rohan", "15,000"], ["5", "Reddit Thread", "5", "Kabir", "10,000"], ["", "Total", "", "", "80,000"]]);
assert.deepEqual(sow.items.map((i) => [i.name, i.count, i.owner]), [["Content strategies", 7, "Priya Nair"], ["Blogs", 7, "Priya Nair"], ["Backlinks", 30, "Rohan"], ["Guest posts", 5, "Rohan"], ["Reddit threads", 5, "Kabir"]]);
assert.deepEqual(sow.lines.map((l) => [l.name, l.amount, l.rule]), [["Blogs", 35000, "signoff"], ["Backlinks", 20000, "monthly"], ["Guest posts", 15000, "signoff"], ["Reddit threads", 10000, "signoff"]]);
const oneFee = O.scopeFromTable([["Service", "No. of deliverables"], ["Blogs", "10"], ["Technical SEO audit", "1"], ["Total fee", "₹70,000"]]);
assert.deepEqual(oneFee.items.map((i) => [i.name, i.count]), [["Blogs", 10], ["Technical audit", 1]]);
const txt = O.scopeFromText("Scope of work\nBlogs - 10 per month\nBacklinks: 20 links\nReddit threads x 5\nOur fee: Rs. 70,000 per month plus GST\nContract from 2026");
assert.deepEqual(txt.items.map((i) => [i.name, i.count, i.line]), [["Blogs", 10, "Retainer"], ["Backlinks", 20, "Retainer"], ["Reddit threads", 5, "Retainer"]]);
assert.deepEqual(txt.lines, [{ name: "Retainer", amount: 70000, rule: "monthly" }]);
assert.equal(O.amountOf("1.2 lakh"), 120000); assert.equal(O.amountOf("$2k"), 2000);
console.log("scope import: all rules pass");
