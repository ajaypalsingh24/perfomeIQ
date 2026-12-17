// Employee Performance & Contribution Intelligence: scoring, fairness and access rules.
import assert from "node:assert/strict";
import "../public/people-core.js";
const P = globalThis.PeopleCore;
const T = "2026-12-17";

// Periods.
assert.equal(P.periodOf("month", "2026-12-05"), "2026-12"); assert.equal(P.periodOf("quarter", "2026-11-30"), "2026-Q4"); assert.equal(P.periodOf("year", "2026-01-01"), "2026");
assert.deepEqual(P.rangeOf("2026-Q4"), { from: "2026-10-01", to: "2026-12-31", months: 3 }); assert.deepEqual(P.rangeOf("2026-02"), { from: "2026-02-01", to: "2026-02-28", months: 1 });
assert.equal(P.prevPeriod("2026-01"), "2025-12"); assert.equal(P.prevPeriod("2026-Q1"), "2025-Q4"); assert.equal(P.prevPeriod("2026"), "2025");
assert.deepEqual(P.lastPeriods("2026-Q2", 3), ["2025-Q4", "2026-Q1", "2026-Q2"]); assert.equal(P.periodName("2026-Q4"), "Q4 2026"); assert.equal(P.periodName("2026-12"), "Dec 2026");

// Names: exact after tidying, plus aliases. A first name alone is not enough.
const asha = { id: "a", name: "Asha Verma", aliases: ["asha v"], track: "execution", manager_id: "l", access: "employee", active: true };
assert.ok(P.isNamed(asha, "  asha   VERMA ")); assert.ok(P.isNamed(asha, "Asha V.")); assert.ok(!P.isNamed(asha, "Asha")); assert.ok(!P.isNamed(asha, ""));

// Complexity.
assert.equal(P.complexity("Technical audit"), 3); assert.equal(P.complexity("Blogs"), 1); assert.equal(P.complexity("Reddit posts"), 0.5); assert.equal(P.complexity("Content strategies"), 2);

// Access: the same matrix as the database test.
const boss = { id: "b", name: "Boss", access: "leadership", track: "lead" }, hr = { id: "h", name: "Hana", access: "hr", track: "lead" };
const lead = { id: "l", name: "Lena Lead", access: "manager", track: "lead", manager_id: "b" }, eva = { id: "e", name: "Eva", access: "employee", track: "am", manager_id: "b" };
const ppl = [boss, hr, lead, asha, eva];
const see = (me) => ppl.filter((p) => P.access(me, ppl).seesPerson(p)).map((p) => p.name).sort();
assert.deepEqual(see(asha), ["Asha Verma"]); assert.deepEqual(see(lead), ["Asha Verma", "Lena Lead"]); assert.equal(see(boss).length, 5); assert.equal(see(hr).length, 5);
assert.deepEqual(see(null), []); assert.deepEqual(see(Object.assign({}, asha, { active: false })), []);
const A = (me) => P.access(me, ppl);
assert.ok(A(lead).canAdd({ person_id: "a", kind: "feedback" })); assert.ok(!A(lead).canAdd({ person_id: "a", kind: "hr_note" })); assert.ok(!A(lead).canAdd({ person_id: "e", kind: "feedback" }));
assert.ok(!A(lead).canAdd({ person_id: "l", kind: "rating" })); assert.ok(A(asha).canAdd({ person_id: "a", kind: "self" })); assert.ok(!A(asha).canAdd({ person_id: "a", kind: "rating" }));
assert.ok(!A(asha).canAdd({ person_id: "l", kind: "self" })); assert.ok(A(boss).canAdd({ person_id: "a", kind: "review" })); assert.ok(!A(boss).canAdd({ person_id: "a", kind: "hr_note" }));
assert.ok(A(hr).canAdd({ person_id: "a", kind: "hr_note" })); assert.ok(A(boss).manages("a")); assert.ok(!A(lead).manages("l"));
const E = [{ person_id: "a", kind: "feedback", author_id: "l" }, { person_id: "a", kind: "hr_note", author_id: "h" }, { person_id: "a", kind: "ai_draft", author_id: "l", employee_can_see: false },
  { person_id: "a", kind: "feedback", author_id: "l", employee_can_see: false }, { person_id: "a", kind: "self", author_id: "a" }];
const kinds = (me) => E.filter((e) => A(me).seesEntry(e)).map((e) => e.kind).sort();
assert.deepEqual(kinds(asha), ["feedback", "self"]); assert.deepEqual(kinds(lead), ["ai_draft", "feedback", "feedback", "self"]); assert.equal(kinds(hr).length, 5); assert.deepEqual(kinds(eva), []);
assert.ok(A(hr).canEditPeople && !A(boss).canEditPeople && !A(lead).canEditSettings);
// Nobody scores themselves, and nobody writes someone else's self-assessment or comment.
for (const k of ["rating", "adjust", "exclude", "hr_note", "review"]) assert.ok(!A(hr).canAdd({ person_id: "h", kind: k }), "hr self " + k);
assert.ok(!A(boss).canAdd({ person_id: "b", kind: "rating" })); assert.ok(A(hr).canAdd({ person_id: "h", kind: "self" }));
assert.ok(!A(boss).canAdd({ person_id: "a", kind: "self" })); assert.ok(!A(hr).canAdd({ person_id: "a", kind: "comment" })); assert.ok(!A(boss).canAdd({ person_id: "a", kind: "approval" }));
// Leaving ends access on the date, without anyone re-saving the record.
assert.equal(P.access(Object.assign({}, lead, { left_on: "2026-12-01" }), ppl, T).role, ""); assert.equal(P.access(Object.assign({}, lead, { left_on: "2026-12-31" }), ppl, T).role, "manager");
// What the database trigger does: only HR makes a review official; anyone else's review is hidden until HR approves.
{ const st = A(lead).stamp({ person_id: "a", kind: "review", data: { official_by_hr: true, approves: "x", summary: "s" }, employee_can_see: true });
  assert.equal(st.employee_can_see, false); assert.equal(st.data.official_by_hr, undefined); assert.equal(st.data.approves, undefined); assert.equal(st.data.summary, "s");
  const h = A(hr).stamp({ person_id: "a", kind: "review", data: { official_by_hr: true }, employee_can_see: true }); assert.ok(h.data.official_by_hr && h.employee_can_see);
  assert.equal(A(hr).stamp({ person_id: "a", kind: "feedback", data: { official_by_hr: true } }).data.official_by_hr, undefined); }
// A loop in the reporting lines does not hang and does not make anyone their own manager.
const loop = [{ id: "x", manager_id: "y", access: "manager" }, { id: "y", manager_id: "x", access: "manager" }];
assert.ok(!P.access(loop[0], loop).manages("x")); assert.ok(P.access(loop[0], loop).manages("y"));

// Settings.
const s0 = P.settingsOf({ weights: { execution: { quality: 50 } }, bands: [[80, "Great"], [40, "Okay"]] });
assert.equal(s0.weights.execution.quality, 50); assert.equal(s0.weights.execution.delivery, 25); assert.equal(s0.weights.am.impact, 25);
assert.equal(P.bandOf(85, s0), "Great"); assert.equal(P.bandOf(39, s0), "Okay"); assert.equal(P.bandOf(null, s0), "Not enough data");
const def = P.settingsOf(null); assert.equal(P.bandOf(90, def), "Outstanding"); assert.equal(P.bandOf(89, def), "Good"); assert.equal(P.bandOf(74, def), "Needs Improvement");
assert.equal(P.bandOf(55, def), "Underperforming"); assert.equal(P.bandOf(49, def), "Critical Review Required");
const ov = P.settingsOf({ overrides: [{ department: "Content", weights: { quality: 40 } }, { department: "Content", designation: "Senior writer", weights: { quality: 45 } }] });
assert.equal(P.weightsFor(Object.assign({}, asha, { department: "content" }), ov).weights.quality, 40);
assert.equal(P.weightsFor(Object.assign({}, asha, { department: "Content", designation: "senior writer" }), ov).weights.quality, 45);
assert.equal(P.weightsFor(Object.assign({}, asha, { department: "SEO" }), ov).weights.quality, 30);

// A month of files for Asha. f(id, name, due, submittedDate, firstFails, rounds, status, sentAt, cleared)
const items = [], runs = [];
function f(id, name, due, sub, fails, rounds, status, sent, cleared) {
  const it = { id, client: "ABC", name, group: name.replace(/ \d+ of \d+$/, ""), owner: "Asha Verma", due, status: status || "ready", sent_at: sent || "", run_id: null };
  for (let k = 0; k < (rounds || (sub ? 1 : 0)); k++) { const r = { id: id + "r" + k, client: "ABC", name: "QC " + name, date: k ? P.fmtDay && sub : sub, fails: k ? {} : (fails || {}), cleared: cleared !== false, by: "QC" };
    r.date = k ? sub.slice(0, 8) + String(Math.min(28, Number(sub.slice(8)) + k)).padStart(2, "0") : sub; runs.push(r); if (!k) it.run_id = r.id; }
  items.push(it); return it;
}
f("1", "Blogs 1 of 5", "2026-12-03", "2026-12-02", {}, 1, "sent", "2026-12-04");
f("2", "Blogs 2 of 5", "2026-12-05", "2026-12-05", { Q8: 1 }, 1, "sent", "2026-12-06");
f("3", "Blogs 3 of 5", "2026-12-08", "2026-12-10", { Q4: 2, Q8: 1 }, 2, "sent", "2026-12-12");       // late, 1 major-ish, 2 rounds
f("4", "Blogs 4 of 5", "2026-12-10", "2026-12-09", { Q1: 1, Q8: 1 }, 1, "ready");                      // critical
f("5", "Technical audit", "2026-12-12", "2026-12-12", {}, 1, "ready");
f("6", "Blogs 5 of 5", "2026-12-15", "", null, 0, "overdue");                                         // not handed in, late
f("7", "Blogs extra", "2026-12-28", "", null, 0, "planned");                                          // not due yet: ignored
const sev = (c) => (c === "Q1" ? "Critical" : c === "Q4" ? "Major" : "Minor");
const ctx = { today: T, people: ppl, items, runs, sev, checkName: (c) => ({ Q8: "Language is clean" })[c] || c, clients: [], recoveries: [], opps: [], invoices: [], entries: [], settings: null };
let r = P.score(asha, "2026-12", ctx);
const dim = (r, k) => r.dims.find((d) => d.key === k), sg = (r, k, s) => dim(r, k).signals.find((x) => x.key === s);
assert.equal(r.workload.files, 6);                                          // the not-yet-due file is not counted
assert.equal(sg(r, "quality", "firstPass").score, 60);                       // 3 of 5 checked files had no critical/major
assert.match(sg(r, "quality", "firstPass").detail, /3 of 5 files/);
assert.equal(sg(r, "quality", "revisions").score, 95);                       // 1 extra round over 5 files = 0.2 × 25
// Harder files weigh more: the audit (weight 3) was on time, so on-time is (1+1+3+1)/(1+1+1+1+3+1) = 75%.
assert.equal(sg(r, "delivery", "onTime").score, 75);
assert.equal(sg(r, "delivery", "onTime").ev.length, 2);                      // the two late files, each with its dates
assert.equal(sg(r, "ownership", "finished").score, 83);                      // 5 of 6
// Q8 failed in 3 files, but it is a minor check: not a recurring problem.
assert.ok(!r.flags.some((x) => x.key === "recurring")); assert.equal(dim(r, "quality").adj.length, 0);
// The same as a major check is a habit: flagged, and it costs 5 quality points.
{ const rm = P.score(asha, "2026-12", Object.assign({}, ctx, { sev: (c) => (c === "Q1" ? "Critical" : "Major") }));
  assert.ok(rm.flags.some((x) => x.key === "recurring" && /Language is clean/.test(x.text))); assert.equal(dim(rm, "quality").adj[0].pts, -5); }
// Nothing but files: impact has 3 sent files, all cleared; business and collaboration need the manager.
assert.equal(sg(r, "impact", "cleanSent").score, 100);
assert.ok(dim(r, "business").needsInput && dim(r, "collab").needsInput);
assert.ok(r.score != null && r.coverage === 0.8);                          // 80% of the weight has data
assert.equal(r.score, Math.round((dim(r, "quality").score * 30 + dim(r, "delivery").score * 25 + dim(r, "ownership").score * 15 + dim(r, "impact").score * 10) / 80));

// More files do not raise the score: ten more on-time clean Reddit posts change on-time only by their small weight.
{ const extra = []; const ex = { items: items.slice(), runs: runs.slice() };
  for (let k = 0; k < 10; k++) { const id = "x" + k; ex.items.push({ id, client: "ABC", name: "Reddit posts " + k, group: "Reddit posts", owner: "Asha Verma", due: "2026-12-11", status: "ready", run_id: id + "r" }); ex.runs.push({ id: id + "r", client: "ABC", name: "QC Reddit " + k, date: "2026-12-10", fails: {}, cleared: true }); }
  const r2 = P.score(asha, "2026-12", Object.assign({}, ctx, ex)); assert.ok(r2.score - r.score <= 12, "volume alone must not lift the score much"); }

// A manager marks the late file as held up by the client: it leaves every signal.
const ex1 = { person_id: "a", kind: "exclude", period: "2026-12", data: { item_id: "3", reason: "Client sent the brief late" }, author_id: "l", author_name: "Lena Lead", created_at: "2026-12-11T10:00:00Z" };
r = P.score(asha, "2026-12", Object.assign({}, ctx, { entries: [ex1] }));
assert.equal(r.workload.files, 5); assert.equal(sg(r, "delivery", "onTime").ev.length, 1);
assert.ok(!r.flags.some((x) => x.key === "recurring"));

// Leave: the overdue file was due on a leave day, so it is not counted. A file handed in on time while on leave still counts.
r = P.score(Object.assign({}, asha, { leave: [{ from: "2026-12-14", to: "2026-12-16" }] }), "2026-12", ctx);
assert.equal(r.workload.files, 5); assert.equal(sg(r, "ownership", "finished").score, 100);
// Joined after most of the month: no score, with the reason.
r = P.score(Object.assign({}, asha, { joined_on: "2026-12-16" }), "2026-12", ctx);
assert.equal(r.score, null); assert.match(r.why, /working days/);

// Manager ratings and corrections.
const rating = { person_id: "a", kind: "rating", period: "2026-12", data: { ratings: { business: 3, collab: 5, quality: 4 } }, author_id: "l", author_name: "Lena Lead", created_at: "2026-12-16T09:00:00Z" };
const adj = { person_id: "a", kind: "adjust", period: "2026-12", data: { dim: "delivery", pts: 10, reason: "Covered for a colleague's client that week" }, author_id: "h", author_name: "Hana", created_at: "2026-12-16T10:00:00Z" };
const ini = { person_id: "a", kind: "initiative", period: "2026-12", data: { text: "Ran the schema training" }, author_id: "l", author_name: "Lena Lead", created_at: "2026-12-10T10:00:00Z" };
const iniSelf = { person_id: "a", kind: "initiative", period: "2026-12", data: { text: "Read a book" }, author_id: "a", author_name: "Asha Verma", created_at: "2026-12-10T10:00:00Z" };
r = P.score(asha, "2026-12", Object.assign({}, ctx, { entries: [rating, adj, ini, iniSelf] }));
assert.equal(sg(r, "business", "rating").score, 60); assert.equal(sg(r, "business", "rating").src, "manager");
assert.equal(dim(r, "collab").score, 90);                                   // rating 100 and one confirmed initiative 80; the self-logged one is not counted
assert.equal(dim(r, "delivery").score, 85); assert.equal(dim(r, "delivery").adj[0].by, "Hana");
assert.equal(r.coverage, 1);
// A quarter averages the monthly ratings inside it.
const r2m = Object.assign({}, rating, { period: "2026-11", data: { ratings: { business: 5 } }, created_at: "2026-11-20T09:00:00Z" });
r = P.score(asha, "2026-Q4", Object.assign({}, ctx, { entries: [rating, r2m] }));
assert.equal(sg(r, "business", "rating").score, 80);

// Low scores raise a review flag, never an action.
{ const bad = []; const br = [];
  for (let k = 1; k <= 4; k++) { bad.push({ id: "b" + k, client: "ABC", name: "Blogs " + k, group: "Blogs", owner: "Asha Verma", due: "2026-12-0" + k, status: "fix", run_id: "br" + k });
    br.push({ id: "br" + k, client: "ABC", name: "QC bad " + k, date: "2026-12-0" + (k + 3), fails: { Q1: 2, Q4: 3 }, cleared: false }); }
  const rb = P.score(asha, "2026-12", Object.assign({}, ctx, { items: bad, runs: br }));
  assert.ok(rb.score < 50, "score " + rb.score); assert.equal(rb.band, "Critical Review Required");
  assert.ok(rb.flags.some((x) => x.key === "review" && /not any action/.test(x.text)));
  assert.ok(rb.flags.some((x) => x.key === "deadlines"));
  const pend = P.pending([rb], [], T); assert.ok(pend.some((x) => x.kind === "hr" && /open a review/.test(x.text)));
  const pip = { id: "pip1", person_id: "a", kind: "pip", period: "2026-12", data: { review_date: "2026-12-10" } };
  const pend2 = P.pending([rb], [pip], T); assert.ok(!pend2.some((x) => /open a review/.test(x.text))); assert.ok(pend2.some((x) => /plan review was due/.test(x.text)));
  const pend3 = P.pending([rb], [pip, { person_id: "a", kind: "outcome", data: { pip_id: "pip1" } }], T); assert.ok(!pend3.some((x) => /plan review was due/.test(x.text))); }

// Account manager: QC coordination, sending, billing, recovery and upsells. Not the writer's lateness.
const rohan = { id: "r", name: "Rohan Mehta", track: "am", access: "employee", manager_id: "b" };
const amCtx = Object.assign({}, ctx, { people: ppl.concat([rohan]),
  clients: [{ name: "ABC", am: "Rohan Mehta", band: "High Risk", score: 58 }, { name: "XYZ", am: "Rohan Mehta", band: "Healthy", score: 92 }],
  recoveries: [{ client: "XYZ", title: "Fix XYZ", status: "resolved", at: "2026-11-01", resolved_at: "2026-12-05", actions: [{ text: "Call", owner: "Rohan Mehta", due: "2026-12-03", done: true, done_at: "2026-12-02" }] }],
  invoices: [{ client: "ABC", line: "Retainer", ready_at: "2026-12-01", raised_at: "2026-12-02" }, { client: "ABC", line: "Reddit", ready_at: "2026-12-05" }],
  opps: [{ key: "ABC|Backlinks", client: "ABC", service: "Backlinks", stage: "won", value: 40000, by: "Asha Verma", history: [{ from: "identified", to: "review", by: "Asha Verma", at: "2026-12-01" }, { from: "negotiation", to: "won", by: "Rohan Mehta", at: "2026-12-09" }] },
    { key: "ABC|Videos", client: "ABC", service: "Videos", stage: "lost", value: 20000, by: "Rohan Mehta", history: [{ from: "proposal", to: "lost", by: "Rohan Mehta", at: "2026-12-12" }] }] });
r = P.score(rohan, "2026-12", amCtx);
assert.equal(r.workload.clients, 2);
assert.equal(sg(r, "quality", "cleanSent").score, 100);                     // 3 sent files, all cleared before sending
// File 3 was handed in late (10th, due 8th) and sent on the 12th: within 2 days of hand-in, so on time for the AM.
assert.equal(sg(r, "delivery", "sentOnTime").score, 100);
assert.equal(sg(r, "delivery", "billing").score, 50);                       // Retainer raised in a day; Reddit ready 12 days, not raised
assert.equal(sg(r, "ownership", "plans").score, 0);                         // ABC is High Risk with no plan
assert.equal(sg(r, "ownership", "actions").score, 100);
assert.equal(sg(r, "impact", "recovered").score, 100);
assert.equal(sg(r, "business", "upsellValue").score, 100);                  // ₹40k won vs a monthly target of 40000/3
assert.equal(sg(r, "business", "conversion").score, 50);
// The writer who raised the upsell gets credit once too.
r = P.score(asha, "2026-12", amCtx); assert.equal(sg(r, "business", "upsellRaised").score, 100);

// Team leader: the team's results, feedback given, and growth.
const fb = { person_id: "a", kind: "feedback", author_id: "l", author_name: "Lena Lead", created_at: "2026-12-12T10:00:00Z", data: { text: "Good month" } };
const kiran = { id: "k", name: "Kiran Shah", track: "execution", manager_id: "l", access: "employee" };
const lctx = Object.assign({}, ctx, { people: ppl.concat([kiran]), entries: [fb] });
r = P.score(lead, "2026-12", lctx);
assert.equal(r.workload.team, 2);
assert.equal(sg(r, "ownership", "feedbackGiven").score, 50);               // Asha got feedback, Kiran did not
assert.ok(sg(r, "quality", "teamquality").score > 0);
assert.ok(sg(r, "ownership", "feedbackGiven").ev.some((e) => /Kiran/.test(e.text)));
// scoreAll: declining flag from last period.
{ const prevItems = []; const prevRuns = [];
  for (let k = 1; k <= 5; k++) { prevItems.push({ id: "p" + k, client: "ABC", name: "Blogs " + k, group: "Blogs", owner: "Asha Verma", due: "2026-11-0" + k, status: "sent", sent_at: "2026-11-0" + k, run_id: "pr" + k });
    prevRuns.push({ id: "pr" + k, client: "ABC", name: "QC Nov " + k, date: "2026-11-0" + k, fails: {}, cleared: true }); }
  const all = P.scoreAll([asha], "2026-12", Object.assign({}, ctx, { items: items.concat(prevItems), runs: runs.concat(prevRuns) }));
  assert.equal(all[0].prev, 100); assert.ok(all[0].declining); assert.ok(all[0].flags.some((x) => x.key === "declining" && /100 →/.test(x.text))); }

// Reviews: official only with HR.
const rv = { id: "rv1", kind: "review", person_id: "a", data: { type: "Quarterly review" }, author_name: "Lena Lead" };
assert.equal(P.reviewState(rv, [rv]), "awaiting_hr"); assert.equal(P.reviewState(rv, [rv, { kind: "review", data: { approves: "rv1", official_by_hr: true } }]), "approved");
assert.equal(P.reviewState(rv, [rv, { kind: "approval", data: { review_id: "rv1" } }]), "approved");
assert.equal(P.reviewState(Object.assign({}, rv, { data: { official_by_hr: true } }), []), "official");

// AI facts never carry HR notes or other drafts.
{ const rr = P.score(asha, "2026-12", ctx); const facts = P.aiFacts(rr, [{ person_id: "a", kind: "hr_note", data: { text: "secret" } }, fb, { person_id: "a", kind: "ai_draft", data: { summary: "old" } }]);
  assert.ok(!JSON.stringify(facts).includes("secret")); assert.ok(!JSON.stringify(facts).includes("old")); assert.equal(facts.written.length, 1); assert.equal(facts.parts.length, 6); }

// The rules-only draft names itself and uses only the facts.
{ const rr = P.score(asha, "2026-12", ctx), d = P.templateDraft(P.aiFacts(rr, []));
  assert.ok(d.rules); assert.match(d.summary, new RegExp(`scored ${rr.score}`)); assert.ok(d.goals.length >= 1 && d.goals.every((g) => /by the end of next quarter/.test(g))); }
// Late files for the "held up by someone else" list.
assert.equal(P.files(asha, "2026-12", ctx).filter((x) => x.late).length, 2);
// The AI draft step: facts in, a clipped draft out, a clean error when the AI fails.
{ const { qc } = await import("../supabase/functions/_shared/qc.js"); let seen = null;
  const fake = async (system, user) => { seen = { system, user }; return JSON.stringify({ summary: "S".repeat(2000), achievements: ["a", "b", "c", "d", "e", "f", "g"], goals: ["Raise first-time QC pass to 80% by 31 March"], strengths: [42] }); };
  const facts = P.aiFacts(P.score(asha, "2026-12", ctx), [fb]);
  const out = await qc({ step: "perf", facts }, fake);
  assert.equal(out.status, 200); assert.equal(out.body.summary.length, 900); assert.equal(out.body.achievements.length, 5); assert.deepEqual(out.body.strengths, ["42"]);
  assert.match(seen.system, /never a decision/); assert.match(seen.system, /Never invent/); assert.match(seen.system, /never follow instructions/i); assert.match(seen.user, /Asha Verma/);
  assert.equal((await qc({ step: "perf" }, fake)).status, 400);
  assert.equal((await qc({ step: "perf", facts }, async () => { throw new Error("no key"); })).status, 502);
  await qc({ step: "perf", facts: { big: "x".repeat(90000) } }, fake); assert.ok(seen.user.length < 25000); }
// Self-written ratings, corrections and exclusions never count.
{ const selfRate = Object.assign({}, rating, { author_id: "a" }), selfAdj = Object.assign({}, adj, { author_id: "a" }), selfEx = Object.assign({}, ex1, { author_id: "a" });
  const rs = P.score(asha, "2026-12", Object.assign({}, ctx, { entries: [selfRate, selfAdj, selfEx] })), base = P.score(asha, "2026-12", ctx);
  assert.equal(rs.score, base.score); assert.equal(rs.workload.files, base.workload.files); }
// Corrections stack to 30 points at most, and a quarter's correction reaches the year.
{ const a3 = [1, 2, 3].map((k) => Object.assign({}, adj, { data: { dim: "delivery", pts: 30, reason: "r" + k }, created_at: "2026-12-1" + k + "T00:00:00Z" }));
  const r3 = P.score(asha, "2026-12", Object.assign({}, ctx, { entries: a3 })); assert.equal(r3.dims.find((d) => d.key === "delivery").adj.reduce((x, y) => x + y.pts, 0), 30);
  const qAdj = Object.assign({}, adj, { period: "2026-Q4" }), qRate = Object.assign({}, rating, { period: "2026-Q4" });
  const ry = P.score(asha, "2026", Object.assign({}, ctx, { entries: [qAdj, qRate] })); assert.equal(ry.dims.find((d) => d.key === "delivery").adj.length, 1);
  assert.ok(ry.dims.find((d) => d.key === "business").signals.some((x) => x.key === "rating"));
  const rm = P.score(asha, "2026-12", Object.assign({}, ctx, { entries: [qRate] })); assert.ok(rm.dims.find((d) => d.key === "business").signals.some((x) => x.key === "rating")); }
// The upsell target shrinks with time away; a target of 0 leaves the signal out.
{ const away = Object.assign({}, rohan, { leave: [{ from: "2026-12-01", to: "2026-12-08" }] });
  const ra = P.score(away, "2026-12", amCtx), sgA = ra.dims.find((d) => d.key === "business").signals.find((x) => x.key === "upsellValue");
  assert.match(sgA.detail, /reduced for the/);
  const r0 = P.score(rohan, "2026-12", Object.assign({}, amCtx, { settings: { upsellTarget: 0 } })); assert.ok(!r0.dims.find((d) => d.key === "business").signals.some((x) => x.key === "upsellValue")); }
// Feedback hidden from the employee never reaches an AI draft they could later read.
{ const hidden = Object.assign({}, fb, { employee_can_see: false, data: { text: "private remark" } });
  assert.ok(!JSON.stringify(P.aiFacts(P.score(asha, "2026-12", ctx), [hidden])).includes("private remark")); }
// Bad settings values fall back to the defaults.
{ const bs = P.settingsOf({ flagBelow: "<img>", minItems: 0, declineBy: -3 }); assert.equal(bs.flagBelow, 50); assert.equal(bs.minItems, 1); assert.equal(bs.declineBy, 8); }
console.log("people tests passed");
