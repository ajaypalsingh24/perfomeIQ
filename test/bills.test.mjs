// Billing, tested without a browser: the period helpers and the rules that decide what is late.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
const grab = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); return src.slice(i, j); };
const code = grab("const pad2 = n =>", "// One day, in the shapes")
  + grab("/* ---------- Ops37 · Billing ----------", "/* ---------- agency QC checklist");
const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const build = (S) => new Function("S", "today", "plural", "esc", "fmtD", "V", "api", "render", "setStatus",
  code + "return {billLate, billStep, billPeriods, pName, pEnd, daysSince, BILL_LATE};")(
  S, () => day(0), (n, a, b) => `${n} ${n === 1 ? a : b}`, (x) => x, (d) => String(d), {}, {}, () => {}, () => {});

const base = () => ({ clients: ["MG Motors"], clientIds: { "MG Motors": "c1" }, clientMeta: { "MG Motors": {} }, bills: [], runs: [] });

// --- periods
let g = build(base());
assert.equal(g.billPeriods().length, 6);
assert.equal(g.pName("2026-09"), "September 2026");
assert.equal(g.pEnd("2024-02"), "2024-02-29");          // leap year
assert.equal(g.daysSince(day(30)), 30);
const lastMonth = g.billPeriods()[1];

// --- nothing known, nothing claimed
assert.deepEqual(g.billLate(), []);

// --- a client onboarded long ago that finance was never told about
let S = base(); S.clientMeta["MG Motors"].onboarded_on = day(30);
g = build(S);
let L = g.billLate();
assert.equal(L.length, 1); assert.equal(L[0].step, "told"); assert.equal(L[0].days, 30);
assert.match(L[0].name, /never told/);

// --- a day inside the waiting time is not late yet
S = base(); S.clientMeta["MG Motors"].onboarded_on = day(3);
assert.deepEqual(build(S).billLate(), [], "3 days is inside the 7 the rule allows");

// --- telling finance clears it
S = base(); S.clientMeta["MG Motors"] = { onboarded_on: day(30), finance_told_on: day(1), finance_told_by: "Priya" };
assert.deepEqual(build(S).billLate(), []);

// --- a month delivered with no invoice raised
S = base(); S.clientMeta["MG Motors"] = { finance_told_on: day(60) };
S.bills = [{ id: "b1", client: "MG Motors", period: lastMonth, steps: { delivered: { on: lastMonth + "-28", by: "AM" } } }];
L = build(S).billLate();
assert.equal(L.length, 1); assert.equal(L[0].step, "raised");

// --- raised, never sent
S.bills[0].steps.raised = { on: lastMonth + "-28", by: "Finance" };
L = build(S).billLate();
assert.equal(L.length, 1); assert.equal(L[0].step, "sent");

// --- sent: done
S.bills[0].steps.sent = { on: lastMonth + "-29", by: "AM" };
assert.deepEqual(build(S).billLate(), []);

// --- delivery fills itself from this tool's own QC runs, and says where it came from
S = base(); S.clientMeta["MG Motors"] = { finance_told_on: day(60) };
S.runs = [{ client: "MG Motors", date: lastMonth + "-14", cleared: true },
          { client: "MG Motors", date: lastMonth + "-20", cleared: true },
          { client: "MG Motors", date: lastMonth + "-21", cleared: false }];
g = build(S);
const d = g.billStep("MG Motors", lastMonth, "delivered");
assert.ok(d && d.auto, "two files passed QC that month, so delivery is evidenced");
assert.equal(d.on, lastMonth + "-20");
assert.match(d.by, /2 files/);
L = g.billLate();
assert.equal(L.length, 1); assert.equal(L[0].step, "raised", "evidenced delivery, so the missing invoice is the fault");

// --- a run that never cleared QC is not a delivery
S.runs = [{ client: "MG Motors", date: lastMonth + "-14", cleared: false }];
assert.equal(build(S).billStep("MG Motors", lastMonth, "delivered"), null);
assert.deepEqual(build(S).billLate(), [], "nothing was delivered, so nothing is owed");

// --- a person's mark beats the evidence
S.runs = [{ client: "MG Motors", date: lastMonth + "-14", cleared: true }];
S.bills = [{ id: "b2", client: "MG Motors", period: lastMonth, steps: { delivered: { on: lastMonth + "-02", by: "Ajaypal" } } }];
const m = build(S).billStep("MG Motors", lastMonth, "delivered");
assert.equal(m.by, "Ajaypal"); assert.equal(m.auto, false);

// --- the month still running is never judged
S = base(); S.clientMeta["MG Motors"] = { finance_told_on: day(60) };
S.runs = [{ client: "MG Motors", date: build(S).billPeriods()[0] + "-02", cleared: true }];
assert.deepEqual(build(S).billLate(), [], "this month has not closed yet");

console.log("Billing tests passed.");
