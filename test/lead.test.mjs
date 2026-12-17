// Leadership: plans, approvals, changes, progress, questions and quarterly scores.
import assert from "node:assert/strict";
import "../public/people-core.js";
import "../public/lead-core.js";
const L = globalThis.LeadCore, P = globalThis.PeopleCore;

// Quarters.
assert.deepEqual(L.monthsOf("2026-Q4"), ["2026-10", "2026-11", "2026-12"]); assert.equal(L.startOf("2026-Q1"), "2026-01-01"); assert.equal(L.endOf("2026-Q1"), "2026-03-31");
assert.equal(L.monthIndex("2026-Q4", "2026-09-30"), 0); assert.equal(L.monthIndex("2026-Q4", "2026-11-02"), 2); assert.equal(L.monthIndex("2026-Q4", "2027-01-02"), 4);
assert.equal(L.reportDue("2026-Q4", 3), "2027-01-07"); assert.equal(L.nextQuarter("2026-Q4"), "2027-Q1"); assert.equal(L.prevQuarter("2026-Q1"), "2025-Q4"); assert.equal(L.quarterOf("2026-11-15"), "2026-Q4");

// People: Boss (leadership) > Lena (leads Asha and Ravi); Eve elsewhere; Hana HR.
const boss = { id: "b", name: "Boss", access: "leadership", track: "lead" }, hana = { id: "h", name: "Hana", access: "hr", track: "lead" };
const lena = { id: "l", name: "Lena Lead", access: "manager", track: "lead", manager_id: "b" }, asha = { id: "a", name: "Asha Verma", access: "employee", track: "execution", manager_id: "l" };
const ravi = { id: "r", name: "Ravi Rao", access: "employee", track: "execution", manager_id: "l" }, eve = { id: "e", name: "Eve", access: "employee", track: "execution", manager_id: "b" };
const people = [boss, hana, lena, asha, ravi, eve], T = "2026-12-18";

// Access, as the database.
const A = (me) => L.access(me, people, T);
assert.ok(A(lena).canAdd({ kind: "plan", leader_id: "l" })); assert.ok(!A(asha).canAdd({ kind: "plan", leader_id: "l" }));
assert.ok(A(lena).canAdd({ kind: "goal", leader_id: "l", person_id: "a" })); assert.ok(!A(lena).canAdd({ kind: "goal", leader_id: "l", person_id: "e" }));
assert.ok(!A(lena).canAdd({ kind: "approve", leader_id: "l" })); assert.ok(A(boss).canAdd({ kind: "approve", leader_id: "l" })); assert.ok(!A(eve).canAdd({ kind: "approve", leader_id: "l" }));
assert.ok(A(asha).canAdd({ kind: "progress", person_id: "a" })); assert.ok(!A(asha).canAdd({ kind: "progress", person_id: "r" }));
assert.ok(!A(lena).canAdd({ kind: "evaluation", person_id: "l", leader_id: "l" })); assert.ok(A(lena).canAdd({ kind: "evaluation", person_id: "a", leader_id: "l" }));
assert.ok(!A(lena).canAdd({ kind: "final", person_id: "l" })); assert.ok(A(hana).canAdd({ kind: "final", person_id: "l" }));
assert.ok(A(lena).canAdd({ kind: "question", person_id: "l", leader_id: "l" })); assert.ok(!A(lena).canAdd({ kind: "question", person_id: "e", leader_id: "l" }));
assert.ok(A(asha).sees({ person_id: "a", leader_id: "l" })); assert.ok(!A(asha).sees({ person_id: "l", leader_id: "l" })); assert.ok(A(boss).sees({ person_id: "l", leader_id: "l" })); assert.ok(!A(eve).sees({ person_id: "a", leader_id: "l" }));
assert.ok(A(lena).isLeader && !A(asha).isLeader);
// The trigger's stamp: leader and quarter come from the plan; only HR makes a final official.
const planE = { id: "p1", kind: "plan", quarter: "2026-Q4", plan_id: "p1", leader_id: "l", person_id: "l", data: { title: "Q4 content" }, created_at: "2026-09-20T10:00:00Z" };
{ const s = A(lena).stamp({ kind: "goal", plan_id: "p1", leader_id: "b", quarter: "2025-Q1", person_id: "a", data: { okAt: "x", person_id: "h" } }, [planE]); assert.equal(s.leader_id, "l"); assert.equal(s.quarter, "2026-Q4"); assert.ok(!("okAt" in s.data) && !("person_id" in s.data));
  assert.throws(() => A(lena).stamp({ kind: "goal", plan_id: "p1", person_id: "l", data: { level: "org" } }, [planE]), /organisation/);
  assert.throws(() => A(hana).stamp({ kind: "final", plan_id: "p1", person_id: "a", data: { score: "<img>" } }, [planE]), /number/);
  assert.throws(() => A(boss).stamp({ kind: "approve", plan_id: "p1", data: {} }, [planE]), /changed after/);
  assert.equal(A(boss).stamp({ kind: "approve", plan_id: "p1", person_id: "a", data: { submit_id: "s9" } }, [planE, { id: "s9", kind: "submit", plan_id: "p1", created_at: "2026-09-01" }]).person_id, "l");
  assert.equal(A(boss).stamp({ kind: "approve", plan_id: "p1", data: { submit_id: "s9", rejected: true, note: "x" } }, [planE, { id: "s9", kind: "submit", plan_id: "p1", created_at: "2026-09-01" }]).data.rejected, true);   // sending back keeps its flag
  assert.ok(!("rejected" in A(lena).stamp({ kind: "report", plan_id: "p1", data: { rejected: true } }, [planE]).data));
  assert.equal(A(lena).stamp({ kind: "final", plan_id: "p1", person_id: "a", data: { score: 70, official: true } }, [planE]).data.official, false);
  assert.equal(A(hana).stamp({ kind: "final", plan_id: "p1", person_id: "a", data: { score: 70 } }, [planE]).data.official, true);
  assert.equal(A(lena).stamp({ kind: "report", plan_id: "p1", person_id: "a", data: {} }, [planE]).person_id, "l");
  assert.throws(() => A(lena).stamp({ kind: "goal", plan_id: "nope", person_id: "a" }, [planE]), /Unknown plan/); }

// A plan: drafted, submitted, edited (back to draft), resubmitted, approved before the quarter, then a change.
let n = 0; const E = (kind, person, data, at) => ({ id: "x" + (++n), kind, quarter: "2026-Q4", plan_id: "p1", leader_id: "l", person_id: person, data: data || {}, author_id: kind === "approve" || kind === "change_ok" ? "b" : person, author_name: kind === "approve" ? "Boss" : "Lena Lead", created_at: at });
const g = (key, person, extra, at) => E("goal", person, Object.assign({ key, level: "individual", category: "individual", title: key, owner_id: person, deadline: "2026-12-31" }, extra), at);
let es = [planE,
  g("blogs", "a", { title: "Ship 30 blogs", target: 30, unit: "blogs", metric: "files", kpi: "Blogs handed in" }, "2026-09-21T10:00:00Z"),
  g("pass", "a", { title: "First-time QC pass 80%", target: 80, unit: "%", metric: "first_pass", category: "learning" }, "2026-09-21T10:01:00Z"),
  g("auto", "l", { level: "team", category: "ai", title: "Automate 3 reports", target: 3, unit: "automations" }, "2026-09-21T10:02:00Z"),
  g("abc", "l", { level: "team", category: "client", title: "ABC back to Healthy", target: 85, metric: "health", client: "ABC" }, "2026-09-21T10:03:00Z"),
  E("submit", "l", {}, "2026-09-22T10:00:00Z")];
assert.equal(L.planState(planE, es).status, "submitted");
es.push(g("ravi", "r", { title: "Train on schema", category: "learning" }, "2026-09-23T10:00:00Z"));
assert.equal(L.planState(planE, es).status, "draft");                         // edited after submitting: needs resubmitting
const sub2 = E("submit", "l", {}, "2026-09-24T10:00:00Z"); es.push(sub2);
// An approval that names a stale submission does nothing.
es.push(E("approve", "l", { submit_id: es.find((e) => e.kind === "submit").id }, "2026-09-25T10:00:00Z")); assert.equal(L.planState(planE, es).status, "submitted");
es.push(E("approve", "l", { submit_id: sub2.id }, "2026-09-28T10:00:00Z"));
let st = L.planState(planE, es);
assert.equal(st.status, "approved"); assert.ok(!st.approvedLate); assert.equal(st.approved.length, 5); assert.equal(st.approvedBy, "Boss");
// A goal record written after approval does not change the approved plan or the current goals.
es.push(g("auto", "l", { level: "team", category: "ai", title: "Automate 1 report", target: 1 }, "2026-10-05T10:00:00Z"));
st = L.planState(planE, es); assert.equal(st.goals.find((x) => x.key === "auto").target, 3);
// A change needs a reason and an approval; the original stays for comparison.
const ch = E("change", "l", { key: "auto", goal: { target: 2, title: "Automate 2 reports" }, reason: "One report tool was retired by the client" }, "2026-11-02T10:00:00Z");
es.push(ch); st = L.planState(planE, es); assert.equal(st.pendingChanges.length, 1); assert.equal(st.goals.find((x) => x.key === "auto").target, 3);
es.push(E("change_ok", "l", { change_id: ch.id }, "2026-11-03T10:00:00Z")); st = L.planState(planE, es);
assert.equal(st.goals.find((x) => x.key === "auto").target, 2); assert.equal(st.approved.find((x) => x.key === "auto").target, 3);
assert.ok(st.goals.find((x) => x.key === "auto").changed); assert.equal(st.pendingChanges.length, 0);
// A rejected change changes nothing.
const ch2 = E("change", "l", { key: "abc", goal: { target: 60 }, reason: "Lower the bar" }, "2026-11-04T10:00:00Z"); es.push(ch2, E("change_ok", "l", { change_id: ch2.id, rejected: true, note: "Keep the target" }, "2026-11-05T10:00:00Z"));
st = L.planState(planE, es); assert.equal(st.goals.find((x) => x.key === "abc").target, 85);
// Approved late: flagged in planning quality.
{ const s0 = E("submit", "l", {}, "2026-09-02T00:00:00Z"); assert.ok(L.planState(planE, [planE, g("z", "l", {}, "2026-09-01T00:00:00Z"), s0, E("approve", "l", { submit_id: s0.id }, "2026-10-01T00:00:00Z")]).approvedLate); }   // day 1 of the quarter is late
// A goal added after submitting and before approval is not in the approved plan, and that approval does not count.
{ const s0 = E("submit", "l", {}, "2026-09-02T00:00:00Z"), gl = g("late", "l", {}, "2026-09-03T00:00:00Z"); const st0 = L.planState(planE, [planE, g("z", "l", {}, "2026-09-01T00:00:00Z"), s0, gl, E("approve", "l", { submit_id: s0.id }, "2026-09-04T00:00:00Z")]);
  assert.equal(st0.status, "draft"); }
// A plan sent back is a draft again, with the note.
{ const s0 = E("submit", "l", {}, "2026-09-02T00:00:00Z"); const st0 = L.planState(planE, [planE, g("z", "l", {}, "2026-09-01T00:00:00Z"), s0, E("approve", "l", { submit_id: s0.id, rejected: true, note: "Add KPIs" }, "2026-09-03T00:00:00Z")]);
  assert.equal(st0.status, "draft"); assert.equal(st0.returnedNote, "Add KPIs"); }
// Data cannot claim what the record is: a change that says it was approved is still pending; data.person_id does not move a final.
{ const fake = E("change", "l", { key: "abc", goal: { target: 1, owner_id: "e", level: "org" }, reason: "x", okAt: "2026-10-01", okBy: "Boss" }, "2026-10-02T00:00:00Z");
  const fin = E("final", "a", { score: 90, person_id: "h", official: true }, "2026-10-03T00:00:00Z");
  const sx = L.planState(planE, es.concat([fake, fin])); assert.ok(sx.pendingChanges.some((c) => c.id === fake.id)); assert.equal(sx.finals.at(-1).person_id, "a");
  const okd = L.planState(planE, es.concat([fake, E("change_ok", "l", { change_id: fake.id }, "2026-10-04T00:00:00Z")])).goals.find((x) => x.key === "abc");
  assert.equal(okd.target, 1); assert.equal(okd.owner_id, "l"); assert.equal(okd.level, "team"); }   // only wording, target and deadline change

// GARUD's records for the measures: 12 blogs handed in, first-time pass 50%, ABC at 58.
const items = [], runs = [];
for (let k = 1; k <= 12; k++) { const d = `2026-${String(10 + (k % 3)).padStart(2, "0")}-${String(k + 1).padStart(2, "0")}`; items.push({ id: "i" + k, client: "ABC", name: "Blog " + k, group: "Blogs", owner: "Asha Verma", due: d, status: "sent", sent_at: d, run_id: "r" + k });
  runs.push({ id: "r" + k, client: "ABC", name: "QC blog " + k, date: d, fails: k % 2 ? { Q4: 1 } : {}, cleared: true }); }
const pctx = { today: T, people, items, runs, sev: () => "Major", clients: [{ name: "ABC", am: "Lena Lead", band: "High Risk", score: 58 }], recoveries: [], opps: [], invoices: [], entries: [], settings: null };
const ctx = { people, pctx, settings: null };
// Month 2 reports: Asha claims 20 blogs (records show 12); the automations are half done; ABC not reported.
es.push(E("report", "l", { month: 1, goals: { auto: { status: "in_progress", actual: 0 } }, achieved: "Kick-off" }, "2026-11-03T10:00:00Z"));
es.push(E("progress", "a", { month: 2, goals: { blogs: { status: "in_progress", actual: 20, note: "On track" }, pass: { status: "in_progress" } } }, "2026-11-30T10:00:00Z"));
es.push(E("report", "l", { month: 2, goals: { auto: { status: "in_progress", actual: 1, note: "Report 2 blocked on API access" }, ravi: { status: "not_started" } }, blockers: "API access" }, "2026-12-05T10:00:00Z"));
st = L.planState(planE, es);
const res = (key, m) => L.goalResult(st, st.goals.find((x) => x.key === key), m, ctx, T);
let r = res("blogs", 2); assert.equal(r.verified.value, 12); assert.equal(r.reported, 20); assert.equal(r.achievement, 40); assert.ok(r.mismatch);   // the record wins
r = res("pass", 2); assert.equal(r.verified.value, 50); assert.equal(r.achievement, 63);
r = res("auto", 2); assert.equal(r.achievement, 50); assert.equal(r.update.from, "report");
r = res("abc", 2); assert.equal(r.verified.value, 58); assert.equal(r.achievement, 68);                   // records exist even with no update
r = res("ravi", 2); assert.equal(r.achievement, 0); assert.equal(r.status, "not_started");
// An owner's newer update wins over an older report.
assert.equal(L.updateOf(st, st.goals.find((x) => x.key === "blogs"), 2).from, "owner");

// Questions for month 2: each tied to a goal, sent to its owner (team goals to the leader), with the reason.
const qs = L.questionsFor(st, 2, ctx, T);
const q = (goal, type) => qs.find((x) => x.goal === goal && x.type === type);
assert.ok(q("blogs", "mismatch") && q("blogs", "mismatch").to === "a" && /GARUD's records show 12/.test(q("blogs", "mismatch").text));
assert.ok(q("ravi", "not_started") && q("ravi", "not_started").to === "r");
assert.ok(q("auto", "behind") === undefined || q("auto", "behind").to === "l");
assert.ok(qs.every((x) => st.goals.some((g2) => g2.key === x.goal) && x.why));
// The same question is not asked twice.
const asked = Object.assign(E("question", "a", { goal: "blogs", type: "mismatch", month: 2, text: "..." }, "2026-12-06T10:00:00Z"));
es.push(asked); st = L.planState(planE, es); assert.ok(!L.newQuestions(st, L.questionsFor(st, 2, ctx, T)).some((x) => x.goal === "blogs" && x.type === "mismatch" && x.to === "a"));
// Answers attach to their question, and only the person asked can answer it.
es.push(E("answer", "a", { question_id: asked.id, text: "The other 8 were in a client folder" }, "2026-12-07T10:00:00Z"), E("answer", "r", { question_id: asked.id, text: "Not mine" }, "2026-12-07T10:00:00Z"));
st = L.planState(planE, es); assert.equal(st.questions.find((x) => x.id === asked.id).answers.length, 1);

// Scores.
const ps = L.personScore(asha, "2026-Q4", [st], ctx, T);
assert.equal(ps.parts.find((x) => x.key === "goals").score, 40);                                         // the learning goal counts under initiatives only
assert.ok(ps.parts.find((x) => x.key === "work").score != null);
assert.equal(ps.parts.find((x) => x.key === "initiatives").score, 63);                                   // the learning goal
assert.equal(ps.parts.find((x) => x.key === "response").score, 100);
assert.ok(ps.score != null && ps.score > 0 && ps.score < 100);
// No data is not a zero: Eve has no goals and no files, so she has no score, and nothing is counted against her.
const pe = L.personScore(eve, "2026-Q4", [st], ctx, T); assert.equal(pe.score, null); assert.match(pe.why, /No data|left out/);
const ls = L.leaderScore(st, ctx, T);
assert.equal(ls.parts.find((x) => x.key === "planning").score, 90);   // approved on time; 4 of 5 goals have a target or KPI
assert.equal(ls.parts.find((x) => x.key === "targets").score, Math.round((50 + 68) / 2));
assert.equal(ls.parts.find((x) => x.key === "ai").score, 50); assert.equal(ls.parts.find((x) => x.key === "client").score, 68);
assert.match(ls.parts.find((x) => x.key === "growth").detail, /2 of 2 monthly reports on time/);
assert.ok(ls.score != null); assert.equal(ls.team.length, 2);
const ts = L.teamScore(st, ctx, T, [st]); assert.ok(ts.score != null && ts.members >= 1);
// A draft plan scores nothing yet for people.
assert.equal(L.personScore(asha, "2026-Q4", [L.planState(planE, es.filter((e) => e.kind !== "approve"))], ctx, T).parts.find((x) => x.key === "goals").score, null);

// What the AI may read: the person's goals, the report, the answers. The rules summary says it is from rules.
const fa = L.evalFacts(st, "a", 2, ctx, T, people); assert.equal(fa.goals.length, 2); assert.equal(fa.answers.length, 1); assert.deepEqual(fa.report, {});
const fl = L.evalFacts(st, "l", 2, ctx, T, people); assert.ok(fl.goals.every((x) => x.level !== "Individual")); assert.equal(fl.report.blockers, "API access");
const rs = L.ruleSummary(fa); assert.ok(rs.rules); assert.match(rs.summary, /Asha Verma, month 2/);

// People performance takes the HR-approved quarterly score as one signal.
{ const fin = { kind: "final", person_id: "a", quarter: "2026-Q4", data: { score: 77, official: true }, created_at: "2026-12-30T00:00:00Z" };
  const s1 = P.score(asha, "2026", Object.assign({}, pctx, { leadFinals: [fin] })); const sig = s1.dims.find((d) => d.key === "ownership").signals.find((x) => x.key === "quarterGoals");
  assert.equal(sig.score, 77);
  const s2 = P.score(asha, "2026", Object.assign({}, pctx, { leadFinals: [Object.assign({}, fin, { data: { score: 77, official: false } })] }));
  assert.ok(!s2.dims.find((d) => d.key === "ownership").signals.some((x) => x.key === "quarterGoals")); }

// The AI evaluation step: facts in, a draft out; questions only for goals it was given.
{ const { qc } = await import("../supabase/functions/_shared/qc.js"); let seen = null;
  const fake = async (system, user) => { seen = { system, user }; return JSON.stringify({ summary: "Good", strengths: ["a"], gaps: ["b"], questions: [{ goal: "blogs", text: "Q1?" }, { goal: "made-up", text: "Q2?" }, { goal: "pass", text: "x".repeat(900) }] }); };
  const out = await qc({ step: "lead", facts: fa }, fake);
  assert.equal(out.status, 200); assert.equal(out.body.questions.length, 2); assert.ok(out.body.questions.every((x) => ["blogs", "pass"].includes(x.goal))); assert.ok(out.body.questions[1].text.length <= 400);
  assert.match(seen.system, /recommendation/); assert.match(seen.system, /Never invent/); assert.match(seen.user, /Asha Verma/);
  assert.equal((await qc({ step: "lead" }, fake)).status, 400); }
// Someone below the leader cannot approve or score the leader, even with leadership access.
{ const up = Object.assign({}, asha, { access: "leadership" }), A2 = L.access(up, people.map((p) => (p.id === "a" ? up : p)), T);
  assert.ok(!A2.canAdd({ kind: "approve", leader_id: "l" })); assert.ok(!A2.canAdd({ kind: "final", person_id: "l" })); assert.ok(A2.canAdd({ kind: "final", person_id: "e" })); }
// No board rows for an owner: no data, not 0%.
{ const eg = { key: "x", title: "x", owner_id: "e", target: 10, metric: "files", level: "individual" }; assert.equal(L.verified(eg, "2026-Q4", ctx, T), null);
  assert.equal(L.verified({ key: "u", owner_id: "a", target: 10, metric: "upsell" }, "2026-Q4", ctx, T), null); }
// Updates after the quarter's last report date are ignored.
{ const late = E("progress", "a", { month: 3, goals: { blogs: { status: "done", actual: 30 } } }, "2027-02-01T00:00:00Z");
  const sl = L.planState(planE, es.concat([late])); assert.notEqual(L.updateOf(sl, sl.goals.find((x) => x.key === "blogs"), 3).at, late.created_at); }
// An untouched goal in a report is no update.
{ const rep = E("report", "l", { month: 3, goals: { abc: { status: "", actual: null } } }, "2026-12-10T00:00:00Z"); const sr = L.planState(planE, es.concat([rep]));
  assert.equal(L.updateOf(sr, sr.goals.find((x) => x.key === "abc"), 3), null); }
console.log("lead tests passed");
