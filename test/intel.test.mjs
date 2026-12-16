// Upsell Intelligence and Client Risk Intelligence rules.
import assert from "node:assert/strict";
import "../public/ops-core.js";
import "../public/intel-core.js";
const O = globalThis.OpsCore, I = globalThis.IntelCore;
const T = "2026-12-16";

// Bands.
assert.equal(I.riskBand(100), "Healthy"); assert.equal(I.riskBand(85), "Healthy"); assert.equal(I.riskBand(84), "Attention");
assert.equal(I.riskBand(70), "Attention"); assert.equal(I.riskBand(69), "High Risk"); assert.equal(I.riskBand(50), "High Risk"); assert.equal(I.riskBand(49), "Critical"); assert.equal(I.riskBand(0), "Critical");

// Notes: complaints, leaving, requests and competitors are found by rules, each with the sentence it came from.
const n1 = { source: "email", at: "2026-12-12", text: "Hi Rohan, we are not happy that the blogs are late again this month. Please share a revised timeline. Also, could you also look at technical SEO? Our developers say pages are not indexed." };
const f1 = I.noteFacts(n1, O.serviceOf);
assert.equal(f1.concerns.length, 1); assert.equal(f1.concerns[0].kind, "complaint"); assert.match(f1.concerns[0].quote, /not happy/);
assert.deepEqual(f1.asks.map((a) => a.service), ["Technical audit"]); assert.match(f1.asks[0].quote, /could you also look at technical SEO/);
const f2 = I.noteFacts({ text: "They said they may move to another agency in January. Fine otherwise." }, O.serviceOf);
assert.equal(f2.concerns[0].kind, "churn");
const f3 = I.noteFacts({ source: "competitor", text: "ShopEase is all over Reddit threads. They grew their backlinks fast." }, O.serviceOf);
assert.deepEqual(f3.competitors.map((c) => c.service).sort(), ["Backlinks", "Reddit threads"]);
const calm = I.noteFacts({ text: "Monthly call. Happy with the blog quality. Next review on the 20th." }, O.serviceOf);
assert.equal(calm.concerns.length + calm.asks.length + calm.competitors.length, 0);
// An AI quote that is not in the note is dropped; a real one is kept and marked as read by AI.
const fa = I.noteFacts({ text: "We would love more help with local search in Pune.", ai: { asks: [{ service: "Local SEO", quote: "We would love more help with local search in Pune." }, { service: "Backlinks", quote: "We want 50 backlinks." }],
  concerns: [{ kind: "churn", quote: "We are leaving." }] } }, O.serviceOf);
assert.deepEqual(fa.asks.map((a) => [a.service, a.by]), [["Local SEO", "ai"]]); assert.equal(fa.concerns.length, 0);

// Risk: the 2.0 reasons keep their points and gain evidence and a fix; new signals add their own.
const items = [
  { name: "Blogs 1 of 4", status: "overdue", due: "2026-12-10", owner: "Priya" },
  { name: "Guest post 1", status: "blocked", due: "2026-12-20", owner: "Rohan", run: { name: "Guest post QC", date: "2026-12-08" } },
  { name: "Blogs 2 of 4", status: "sent", due: "2026-12-05", sent_at: "2026-12-09", owner: "Priya" },
  { name: "Blogs 3 of 4", status: "sent", due: "2026-12-12", sent_at: "2026-12-11", owner: "Priya" }];
const lines = [{ name: "SEO retainer", amount: 70000, state: "ready", readyDays: 5 }];
const kpis = [{ key: "clicks", scope: "overall", kpi: "clicks", target: 12000, value: 10400, ok: false }];
const h = O.health({ items, lines, kpis, drop: null, repeats: 0 });
assert.equal(h.score, 100 - 12 - 15 - 10 - 5);
const invoices = [{ line: "Retainer", number: "INV-1", amount: 45000, stage: "raised", raised_at: "2026-10-20" }, { line: "X", amount: 1, stage: "paid", raised_at: "2026-09-01" }];
const mom = { curLabel: "Nov", totals: { overall: [{ clicks: 9000 }, { clicks: 10000 }], nonBranded: [{ clicks: 5000 }, { clicks: 6000 }] } };
const r = I.risk({ health: h, items, lines, invoices, kpis, mom, notes: [Object.assign({}, n1, { facts: f1 })], today: T, terms: 30, am: "Meera" });
const keys = r.reasons.map((x) => x.key).sort();
assert.deepEqual(keys, ["blocked", "feedback", "kpi", "late", "mom", "overdue", "stale", "unbilled", "unpaid"].sort());
assert.equal(r.score, 100 - 12 - 15 - 10 - 5 - 5 - 3 - 8 - 8 - 8);   // 26
assert.equal(r.band, "Critical");
r.reasons.forEach((x) => { assert.ok(x.ev.length, `${x.key} has evidence`); assert.ok(x.action, `${x.key} has a fix`); assert.ok(x.owner, `${x.key} has an owner`); assert.ok(x.pts < 0); });
assert.equal(r.reasons.find((x) => x.key === "overdue").ev[0].to, "board");
assert.equal(r.reasons.find((x) => x.key === "unpaid").ev[0].to, "billing");
assert.match(r.reasons.find((x) => x.key === "feedback").ev[0].text, /not happy/);
assert.equal(r.reasons.find((x) => x.key === "feedback").owner, "Meera");
assert.ok(r.reasons[0].pts <= r.reasons[r.reasons.length - 1].pts, "worst first");
// A clean month is Healthy with nothing to explain; an old complaint (over 60 days) no longer counts.
const clean = I.risk({ health: O.health({ items: [], lines: [], kpis: [], drop: null, repeats: 0 }), items: [], notes: [{ at: "2026-09-01", facts: f1 }], today: T });
assert.equal(clean.score, 100); assert.equal(clean.band, "Healthy"); assert.equal(clean.reasons.length, 0);
// Talking about leaving costs 20 points.
assert.equal(I.risk({ health: O.health({ items: [], lines: [], kpis: [], drop: null }), notes: [{ at: "2026-12-10", facts: f2 }], today: T }).score, 80);

// A recovery plan is drafted from the reasons: one action each, owned and dated.
const plan = I.draftRecovery(r, T);
assert.ok(plan.length >= 5 && plan.length <= 6); plan.forEach((a) => { assert.ok(a.text && a.owner && /^\d{4}-\d{2}-\d{2}$/.test(a.due)); assert.equal(a.done, false); });

// Upsell: from the audit, MoM, notes and the scope; nothing already in scope; value from the rate card.
const audit = { findings: [{ area: "Rankings", title: "6 queries are in striking distance (positions 8 to 20)", kind: "opportunity", sev: "High" },
  { area: "Indexing", title: "1 of the top pages is not indexed as it should be", kind: "issue", sev: "Critical" },
  { area: "Content", title: "2 pages have lost clicks three months running", kind: "issue", sev: "Medium" },
  { area: "Structured data", title: "Rich result issues on 2 pages", kind: "issue", sev: "Medium" }],
  striking: [1, 2, 3, 4, 5, 6], questions: [1, 2, 3], decay: [1, 2], ctrGaps: [] };
const momQ = { nbQueries: [{ key: "soc 2 guide", clicks: [180, 0] }, { key: "ai helpdesk", clicks: [170, 20] }] };
const rates = { "Content creation": 30000, "Technical audit": 35000, "On-page optimisation": 25000, "Backlinks": 40000, "Schema markup": 15000 };
const healthy = { band: "Healthy", score: 92 };
const ops = I.upsells({ client: "Global Tech", scope: ["Blogs", "Backlinks", "Technical audit"], audit, mom: momQ, notes: [], risk: healthy, rates, today: T });
const by = Object.fromEntries(ops.map((o) => [o.service, o]));
assert.ok(by["Content creation"] && by["On-page optimisation"] && by["Schema markup"]);
assert.ok(!by["Backlinks"] && !by["Technical audit"], "nothing already in scope");
assert.equal(by["Content creation"].value, 30000); assert.equal(by["Content creation"].priority, "High");
assert.ok(by["Content creation"].signals.includes("striking") && by["Content creation"].signals.includes("demand"));
ops.forEach((o) => { assert.ok(o.ev.length, `${o.service} has evidence`); assert.ok(o.reason.includes("not in the scope")); assert.equal(o.key, `Global Tech|${o.service}`); });
assert.ok(RANK(ops[0].priority) <= RANK(ops[ops.length - 1].priority));
function RANK(p) { return { High: 0, Medium: 1, Low: 2 }[p]; }
// A client request comes with its quote; a risky client's ideas are held back (Low), but a request stays Medium.
const asked = I.upsells({ client: "ABC", scope: ["Blogs"], audit: null, mom: null, notes: [Object.assign({}, n1, { facts: f1 })], risk: { band: "Critical", score: 40 }, rates, today: T });
assert.equal(asked.length, 1); assert.equal(asked[0].service, "Technical audit"); assert.equal(asked[0].priority, "Medium");
assert.match(asked[0].ev[0].text, /Client asked: “.*technical SEO/); assert.match(asked[0].reason, /fix delivery first/);
const held = I.upsells({ client: "ABC", scope: [], audit, mom: null, notes: [], risk: { band: "High Risk", score: 60 }, rates, today: T });
held.forEach((o) => assert.equal(o.priority, "Low"));
// No rate means no invented value.
assert.equal(I.upsells({ client: "A", scope: [], audit, notes: [], risk: healthy, rates: {}, today: T })[0].value, 0);

// The pipeline: a stored stage wins; a stored record whose signal has gone still shows; value counts only open stages.
const merged = I.mergeOpps(ops, [{ id: "r1", key: "Global Tech|Content creation", stage: "proposal", value: 35000, history: [{ from: "identified", to: "review" }] },
  { id: "r2", key: "Global Tech|Local SEO", client: "Global Tech", service: "Local SEO", stage: "won", value: 20000 }]);
const cc = merged.find((o) => o.key === "Global Tech|Content creation");
assert.equal(cc.stage, "proposal"); assert.equal(cc.value, 35000); assert.equal(cc.id, "r1"); assert.ok(cc.ev.length); assert.match(cc.next, /Follow up/);
assert.equal(merged.find((o) => o.key === "Global Tech|Local SEO").stage, "won");
assert.ok(merged.filter((o) => o.stage === "identified").length >= 2);
assert.equal(I.pipelineValue(merged), merged.filter((o) => ["identified", "review", "proposal", "negotiation"].includes(o.stage)).reduce((s, o) => s + o.value, 0));
assert.equal(I.STAGE_NEXT.negotiation, "won");

console.log("Intel tests passed.");

// GARUD Intelligence on the server: a quote the model made up, or a service not on the list, never leaves the server.
const { qc } = await import("../supabase/functions/_shared/qc.js");
const note = "Could you also quote for local SEO in Pune? We are frustrated with the slow replies.";
const fake = async () => JSON.stringify({ asks: [{ service: "Local SEO", quote: "Could you also quote for local SEO in Pune?" }, { service: "Backlinks", quote: "We need 100 backlinks." }, { service: "Teleportation", quote: "Could you also quote for local SEO in Pune?" }],
  concerns: [{ kind: "complaint", quote: "We are frustrated with the slow replies." }, { kind: "churn", quote: "We will cancel." }], competitors: [] });
const res = await qc({ step: "notes", text: note, client: "ABC", services: O.SERVICES.map((s) => s[0]) }, fake);
assert.equal(res.status, 200);
assert.deepEqual(res.body.asks, [{ service: "Local SEO", quote: "Could you also quote for local SEO in Pune?" }]);
assert.deepEqual(res.body.concerns, [{ kind: "complaint", quote: "We are frustrated with the slow replies." }]);
const down = await qc({ step: "notes", text: note, services: ["Local SEO"] }, async () => { throw new Error("no key"); });
assert.equal(down.status, 502);
console.log("GARUD Intelligence note tests passed.");
// A healthy score with a recent complaint is not "a good moment".
const upsetH = { band: "Healthy", score: 92, reasons: [{ key: "feedback", pts: -8 }] };
const u2 = I.upsells({ client: "K", scope: [], audit: null, notes: [Object.assign({}, n1, { facts: f1 })], risk: upsetH, rates, today: T });
assert.match(u2[0].reason, /complained recently/); assert.doesNotMatch(u2[0].reason, /good moment/);
console.log("Upset-client upsell test passed.");
