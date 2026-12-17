// GARUD Leadership: quarterly plans, monthly progress, evaluation questions and quarterly scores. Pure functions only.
// The screens (lead.js), the local server and test/lead.test.mjs use this file; the database rules are in
// supabase/migrations/2026-12-18-leadership.sql. Every record is permanent, so the state of a plan is worked out from
// its records in time order: the approved plan stays as it was approved, and each later change shows its reason.
// Scores are recommendations: a manager and HR approve the final one. A goal with no data is left out, never scored 0.
(function (root) {
  "use strict";
  const PC = root.PeopleCore;
  const LEVELS = { org: "Organisation or department", team: "Team", individual: "Individual" };
  const CATEGORIES = { objective: "Objective and target", client: "Client goal or deliverable", initiative: "Team initiative", individual: "Individual responsibility",
    process: "Process improvement", ai: "AI and automation", strategy: "Client performance strategy", revenue: "Revenue, upsell and growth",
    learning: "Learning and development", leader: "Leadership contribution" };
  const METRICS = { none: "Reported by the owner", first_pass: "First-time QC pass, % (from GARUD Shield)", on_time: "Files handed in on time, % (from the board)",
    files: "Files handed in, count (from the board)", upsell: "Upsell value won, ₹ a month (from Upsell Intelligence)", health: "Client health score (from Risk Intelligence)" };
  const STATUS = { not_started: "Not started", in_progress: "In progress", blocked: "Blocked", done: "Done" };
  const STATUS_SCORE = { done: 100, in_progress: 50, blocked: 30, not_started: 0 };
  const d10 = (x) => String(x || "").slice(0, 10);
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtDay = (d) => (d ? `${Number(d10(d).slice(8, 10))} ${MON[Number(d10(d).slice(5, 7)) - 1]} ${d10(d).slice(0, 4)}` : "");
  const by = (a, b) => String(a.created_at).localeCompare(String(b.created_at)) || String(a.id).localeCompare(String(b.id));
  const num = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
  const money = (n) => "₹" + Math.round(n).toLocaleString("en-IN");

  /* ---------- quarters ---------- */
  const quarterOf = (date) => `${d10(date).slice(0, 4)}-Q${Math.ceil(Number(d10(date).slice(5, 7)) / 3)}`;
  function monthsOf(q) { const y = q.slice(0, 4), s = (Number(q.slice(-1)) - 1) * 3; return [1, 2, 3].map((i) => `${y}-${String(s + i).padStart(2, "0")}`); }
  const startOf = (q) => monthsOf(q)[0] + "-01";
  function endOf(q) { const m = monthsOf(q)[2], y = Number(m.slice(0, 4)), mm = Number(m.slice(5)); return `${m}-${String(new Date(Date.UTC(y, mm, 0)).getUTCDate()).padStart(2, "0")}`; }
  function nextQuarter(q) { const y = Number(q.slice(0, 4)), n = Number(q.slice(-1)); return n === 4 ? `${y + 1}-Q1` : `${y}-Q${n + 1}`; }
  function prevQuarter(q) { const y = Number(q.slice(0, 4)), n = Number(q.slice(-1)); return n === 1 ? `${y - 1}-Q4` : `${y}-Q${n - 1}`; }
  // 0 before the quarter, 1 to 3 inside it, 4 after it.
  function monthIndex(q, today) { const t = d10(today); if (t < startOf(q)) return 0; if (t > endOf(q)) return 4; return monthsOf(q).indexOf(t.slice(0, 7)) + 1; }
  // A month's report is due by the 7th of the next month.
  function reportDue(q, m) { const [y, mm] = monthsOf(q)[m - 1].split("-").map(Number); const n = mm === 12 ? [y + 1, 1] : [y, mm + 1]; return `${n[0]}-${String(n[1]).padStart(2, "0")}-07`; }
  const quarterName = (q) => `${q.slice(-2)} ${q.slice(0, 4)}`;
  const monthName = (q, m) => { const s = monthsOf(q)[m - 1]; return `${MON[Number(s.slice(5)) - 1]} ${s.slice(0, 4)}`; };

  /* ---------- access: the same rules as the database ---------- */
  function access(me, people, today) {
    const ac = PC.access(me, people, today), id = me && me.id;
    const all = ac.all, byId = new Map((people || []).map((p) => [p.id, p]));
    // True when the signed-in person reports to `boss`, directly or further up the line.
    const under = (boss) => { let cur = me && me.manager_id, n = 0; while (cur && n++ < 50) { if (cur === boss) return true; cur = (byId.get(cur) || {}).manager_id; } return false; };
    // `entries` lets a person see that a plan they have goals in exists and was approved, and changes to their own goals.
    const mineIn = (entries, plan, key) => (entries || []).some((g) => g.kind === "goal" && g.plan_id === plan && g.person_id === id && (key == null || (g.data && g.data.key) === key));
    const shared = (e, entries) => { if (["plan", "submit", "approve"].includes(e.kind)) return mineIn(entries, e.plan_id || e.id);
      if (e.kind === "change") return mineIn(entries, e.plan_id, e.data && e.data.key);
      if (e.kind === "change_ok") { const c = (entries || []).find((x) => x.kind === "change" && x.id === (e.data && e.data.change_id) && x.plan_id === e.plan_id); return Boolean(c) && mineIn(entries, e.plan_id, c.data && c.data.key); }
      return false; };
    const sees = (e, entries) => Boolean(ac.role) && (all || e.person_id === id || e.leader_id === id || ac.manages(e.leader_id) || ac.manages(e.person_id) || shared(e, entries));
    const canAdd = (e) => { if (!ac.role) return false; const k = e.kind;
      if (k === "plan") return e.leader_id === id;
      if (k === "submit" || k === "change" || k === "report") return e.leader_id === id;
      if (k === "goal") return e.leader_id === id && (e.person_id === id || ac.manages(e.person_id));
      if (k === "approve" || k === "change_ok") return e.leader_id !== id && !under(e.leader_id) && (all || ac.manages(e.leader_id));
      if (k === "progress" || k === "answer") return e.person_id === id;
      if (k === "question") return (e.leader_id === id && e.person_id === id) || ac.manages(e.person_id) || all;
      if (k === "evaluation" || k === "final") return e.person_id !== id && !under(e.person_id) && (ac.manages(e.person_id) || all);
      return false; };
    // What the database trigger does before saving, for the local server.
    const stamp = (e, entries) => {
      if (e.data != null && (typeof e.data !== "object" || Array.isArray(e.data))) throw new Error("Bad data.");
      const o = Object.assign({}, e, { data: Object.assign({}, e.data || {}) });
      ["official", "id", "person_id", "leader_id", "at", "by", "okAt", "okBy"].forEach((k) => delete o.data[k]); if (o.kind !== "change_ok" && o.kind !== "approve") delete o.data.rejected;
      if (o.kind === "plan") { o.person_id = o.leader_id; }
      else { const p = entries.find((x) => x.id === o.plan_id && x.kind === "plan"); if (!p) throw new Error("Unknown plan."); o.leader_id = p.leader_id; o.quarter = p.quarter; }
      if (["submit", "report", "change", "approve", "change_ok"].includes(o.kind)) o.person_id = o.leader_id;
      if (o.kind === "goal" && o.data.level === "org" && !all) throw new Error("Only leadership sets organisation goals.");
      if (o.kind === "approve") { const subs = entries.filter((x) => x.plan_id === o.plan_id && x.kind === "submit").sort(by), last = subs.at(-1);
        if (!last || o.data.submit_id !== last.id || entries.some((g) => g.plan_id === o.plan_id && g.kind === "goal" && String(g.created_at) > String(last.created_at))) throw new Error("This plan changed after it was submitted. Reload and review it again."); }
      if ((o.kind === "final" || o.kind === "evaluation") && o.data.score != null && !(typeof o.data.score === "number" && o.data.score >= 0 && o.data.score <= 100)) throw new Error("A score is a number from 0 to 100.");
      if (o.kind === "final") { if (typeof o.data.score !== "number") throw new Error("A final score is a number from 0 to 100."); o.data.official = ac.role === "hr"; }
      return o; };
    return Object.assign({}, ac, { sees, canAdd, stamp, isLeader: (people || []).some((p) => p.manager_id === id && p.active !== false) || all });
  }

  /* ---------- the state of one plan ---------- */
  function planState(plan, entries) {
    const es = entries.filter((e) => e.plan_id === plan.id && e.id !== plan.id).sort(by);
    const goalEs = es.filter((e) => e.kind === "goal" && e.data && e.data.key), subs = es.filter((e) => e.kind === "submit");
    // An approval counts only for the submission it names, when that was the latest one and no goal came after it.
    const valid = (a) => { const sb = subs.find((x) => x.id === (a.data && a.data.submit_id)); return sb && subs.filter((x) => by(x, a) < 0).at(-1) === sb && !goalEs.some((g) => by(g, sb) > 0 && by(g, a) < 0) ? sb : null; };
    const approvals = es.filter((e) => e.kind === "approve" && valid(e));
    const approve = approvals.find((a) => !a.data.rejected) || null, approvedSub = approve ? valid(approve) : null;
    const returned = !approve ? approvals.filter((a) => a.data.rejected).at(-1) || null : null;
    const latest = (list) => { const m = new Map(); list.forEach((e) => m.set(e.data.key, Object.assign({}, e.data, { owner_id: e.person_id, at: e.created_at, by: e.author_name }))); return [...m.values()].filter((g) => !g.removed); };
    // The approved plan: every goal as it stood at the approved submission. Later goal records do not change it.
    const approved = approve ? latest(goalEs.filter((e) => by(e, approvedSub) <= 0)) : null;
    const changes = es.filter((e) => e.kind === "change").map((c) => { const ok = es.find((x) => x.kind === "change_ok" && x.data && x.data.change_id === c.id);
      return Object.assign({}, c.data, { id: c.id, at: c.created_at, by: c.author_name, okBy: ok ? ok.author_name : "", okAt: ok ? ok.created_at : "", rejected: Boolean(ok && ok.data.rejected), note: ok ? ok.data.note || "" : "" }); });
    let goals;
    if (approved) { goals = approved.map((g) => Object.assign({}, g));
      changes.filter((c) => c.okAt && !c.rejected).sort((a, b) => String(a.okAt).localeCompare(String(b.okAt))).forEach((c) => {
        const i = goals.findIndex((g) => g.key === c.key);
        if (c.remove) { if (i >= 0) goals.splice(i, 1); return; }
        if (i < 0) return; // a change edits an approved goal; new goals go through a new plan
        // Only the wording, the target and the deadline can change; the owner and level stay as approved.
        const g = c.goal || {}, allowed = {}; ["title", "target", "deadline"].forEach((k) => { if (g[k] != null && g[k] !== "") allowed[k] = g[k]; });
        goals[i] = Object.assign({}, goals[i], allowed, { key: c.key, changed: true, changeReason: c.reason }); }); }
    else goals = latest(goalEs);
    const lastSubmit = subs.at(-1), lastGoal = goalEs.at(-1);
    const status = approve ? "approved" : lastSubmit && (!lastGoal || by(lastGoal, lastSubmit) <= 0) && !(returned && valid(returned) === lastSubmit) ? "submitted" : "draft";
    const reports = {}; es.filter((e) => e.kind === "report" && e.data && [1, 2, 3].includes(Number(e.data.month))).forEach((e) => { reports[Number(e.data.month)] = Object.assign({}, e.data, { at: e.created_at, by: e.author_name, id: e.id }); });
    const progress = es.filter((e) => e.kind === "progress" && e.data);
    const questions = es.filter((e) => e.kind === "question").map((q) => Object.assign({}, q.data, { id: q.id, person_id: q.person_id, at: q.created_at, by: q.author_name,
      answers: es.filter((a) => a.kind === "answer" && a.data && a.data.question_id === q.id && a.person_id === q.person_id).map((a) => Object.assign({}, a.data, { at: a.created_at, by: a.author_name })) }));
    const list = (x) => (Array.isArray(x) ? x.map(String) : []);
    const evaluations = es.filter((e) => e.kind === "evaluation").map((e) => Object.assign({}, e.data, { id: e.id, person_id: e.person_id, at: e.created_at, by: e.author_name, strengths: list(e.data.strengths), gaps: list(e.data.gaps) }));
    const finals = es.filter((e) => e.kind === "final").map((e) => Object.assign({}, e.data, { id: e.id, person_id: e.person_id, at: e.created_at, by: e.author_name, score: Number(e.data.score), official: e.data.official === true }));
    return { plan, id: plan.id, quarter: plan.quarter, leader_id: plan.leader_id, title: (plan.data && plan.data.title) || "Quarterly plan", status,
      submittedAt: lastSubmit ? lastSubmit.created_at : "", submitId: lastSubmit ? lastSubmit.id : "", approvedAt: approve ? approve.created_at : "", approvedBy: approve ? approve.author_name : "",
      returnedNote: returned && status === "draft" ? String(returned.data.note || "") : "", returnedBy: returned ? returned.author_name : "",
      approvedLate: Boolean(approve && d10(approve.created_at) >= startOf(plan.quarter)), goals, approved, changes, pendingChanges: changes.filter((c) => !c.okAt),
      reports, progress, questions, evaluations, finals };
  }

  /* ---------- one goal ---------- */
  // What GARUD's own records say for a goal's measure, when it has one.
  function verified(goal, q, ctx, today) {
    const m = goal.metric || "none"; if (m === "none") return null;
    const owner = (ctx.people || []).find((p) => p.id === goal.owner_id);
    const pctx = ctx.pctx; if (!pctx) return null;
    try {
      if (m === "first_pass" || m === "on_time") { if (!owner) return null; const r = PC.score(owner, q, pctx); const d = r.dims.find((x) => x.key === (m === "first_pass" ? "quality" : "delivery"));
        const s = d && d.signals.find((x) => x.key === (m === "first_pass" ? "firstPass" : "onTime")); return s && s.score != null ? { value: s.score, text: s.detail } : null; }
      if (m === "files") { if (!owner) return null; const all = PC.files(owner, q, pctx); if (!all.length) return null; // nothing on the board for them: no data, not zero
        const f = all.filter((x) => x.submitted); return { value: f.length, text: `${f.length} files handed in this quarter, from the Deliverables board.` }; }
      if (m === "upsell") { const w = { from: startOf(q), to: endOf(q) }; if (!(pctx.opps || []).length) return null;
        const won = (pctx.opps || []).filter((o) => { const at = PC.wonAt(o); if (!at || at < w.from || at > w.to) return false;
          if (goal.client) return o.client === goal.client; return owner && (PC.isNamed(owner, o.by) || (pctx.clients || []).some((c) => c.name === o.client && PC.isNamed(owner, c.am))); });
        const v = won.reduce((a, o) => a + (Number(o.value) || 0), 0); return { value: v, text: `${money(v)} a month won this quarter${goal.client ? ` for ${goal.client}` : ""}, from Upsell Intelligence (${won.length} deal${won.length === 1 ? "" : "s"}).` }; }
      if (m === "health") { const c = (pctx.clients || []).find((x) => x.name === goal.client); return c ? { value: c.score, text: `${c.name} is ${c.band} at ${c.score}, from Risk Intelligence.` } : null; }
    } catch (e) { return null; }
    return null;
  }
  // The newest update for a goal up to a month: the owner's own progress or the leader's report, whichever came last.
  function updateOf(st, goal, m) {
    const ups = [], last = reportDue(st.quarter, 3), inTime = (at) => d10(at) <= last;
    for (let k = 1; k <= m; k++) { const r = st.reports[k]; if (r && r.goals && r.goals[goal.key] && inTime(r.at) && (r.goals[goal.key].status || r.goals[goal.key].actual != null)) ups.push(Object.assign({ month: k, at: r.at, from: "report", by: r.by }, r.goals[goal.key])); }
    st.progress.filter((p) => p.person_id === goal.owner_id && Number(p.data.month) <= m && p.data.goals && p.data.goals[goal.key] && inTime(p.created_at) && (p.data.goals[goal.key].status || p.data.goals[goal.key].actual != null))
      .forEach((p) => ups.push(Object.assign({ month: Number(p.data.month), at: p.created_at, from: "owner", by: p.author_name }, p.data.goals[goal.key])));
    return ups.sort((a, b) => a.month - b.month || String(a.at).localeCompare(String(b.at))).at(-1) || null;
  }
  // How far a goal has got, 0 to 100, up to month m. null means no data: it is left out, never counted as 0.
  function goalResult(st, goal, m, ctx, today) {
    const up = updateOf(st, goal, m), ver = verified(goal, st.quarter, ctx, today), target = num(goal.target);
    const reported = up ? num(up.actual) : null, value = ver ? ver.value : reported;
    let ach = null, how = "";
    const u = (v) => `${v}${goal.unit ? (goal.unit === "%" ? "%" : " " + goal.unit) : ""}`;
    if (target && value != null) { ach = clamp((value / target) * 100); how = `${ver ? "GARUD's records show" : "The update says"} ${u(value)} against a target of ${u(target)}.`; }
    else if (up && STATUS_SCORE[up.status] != null) { ach = STATUS_SCORE[up.status]; how = `Reported as ${STATUS[up.status].toLowerCase()}.`; }
    if (up && up.status === "done" && target && value != null && value < target) how += " Marked done but below target.";
    const mismatch = Boolean(ver && reported != null && target && Math.abs(reported - ver.value) > Math.max(1, target * 0.1));
    const pace = m >= 1 && m <= 3 ? m / 3 : 1;
    const late = Boolean(goal.deadline && d10(goal.deadline) < d10(today) && (ach == null || ach < 100));
    return { goal, update: up, verified: ver, reported, value, target, achievement: ach, how, mismatch, behind: ach != null && ach < 100 && ach / 100 < pace - 0.2, late,
      status: up ? up.status : "", note: up ? up.note || "" : "" };
  }

  /* ---------- questions the evaluation asks ---------- */
  // Each question is tied to one goal the person owns (or, for the leader, a team or organisation goal) and says why it is asked.
  function questionsFor(st, m, ctx, today) {
    const out = [], ask = (g, to, type, text, why) => out.push({ goal: g.key, goalTitle: g.title, to, type, month: m, text, why });
    st.goals.forEach((g) => { const r = goalResult(st, g, m, ctx, today), to = g.level === "individual" ? g.owner_id : st.leader_id, t = `“${g.title}”`;
      if (r.mismatch) ask(g, to, "mismatch", `The update for ${t} says ${r.reported}${g.unit ? " " + g.unit : ""}, but GARUD's records show ${r.verified.value}${g.unit ? " " + g.unit : ""}. Which is right, and what is the evidence?`, r.verified.text);
      if (r.late) ask(g, to, "late", `${t} was due on ${fmtDay(g.deadline)} and is not complete. What happened, and what is the new completion date?`, `Deadline ${fmtDay(g.deadline)}, ${r.achievement == null ? "no update" : r.achievement + "% done"}.`);
      else if (r.status === "blocked") ask(g, to, "blocked", `What is blocking ${t}, and what support is needed to unblock it?`, `Marked blocked${r.note ? ": " + r.note : ""}.`);
      else if (r.status === "not_started" && m >= 2) ask(g, to, "not_started", `${t} has not started by month ${m}. What is the plan, and what is the revised timeline?`, `Month ${m} of 3 and not started.`);
      else if (r.behind) ask(g, to, "behind", `What progress has been made on ${t}, what is slowing it down, and what is the revised completion timeline?`, `${r.achievement}% done by month ${m} of 3; about ${Math.round((m / 3) * 100)}% was expected.`);
      if (r.status === "done" && !r.verified && !(r.update && r.update.evidence)) ask(g, to, "impact", `${t} is marked done. What measurable impact has it created, and what is the evidence?`, "Done, with no evidence or GARUD data attached.");
      if (!r.update && m >= 1 && !(m === 1 && monthIndex(st.quarter, today) === 1)) ask(g, to, "no_update", `There is no update on ${t} for month ${m}. Where does it stand?`, "No progress recorded yet.");
    });
    return out;
  }
  // Leaves out questions already asked for the same goal, person, month and reason.
  function newQuestions(st, qs) { return qs.filter((q) => !st.questions.some((o) => o.goal === q.goal && o.person_id === q.to && Number(o.month) === q.month && o.type === q.type)); }

  /* ---------- scores ---------- */
  const avg = (xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  function part(key, label, weight, score, detail, ev) { return { key, label, weight, score: score == null ? null : clamp(score), detail, ev: (ev || []).slice(0, 8) }; }
  function combine(parts, s) {
    const used = parts.filter((p) => p.score != null), total = parts.reduce((a, p) => a + p.weight, 0), have = used.reduce((a, p) => a + p.weight, 0);
    const score = have && have / total >= 0.5 ? Math.round(used.reduce((a, p) => a + p.score * p.weight, 0) / have) : null;
    return { score, band: PC.bandOf(score, PC.settingsOf(s)), coverage: total ? have / total : 0, parts,
      why: score == null ? (have ? `Only ${Math.round((have / total) * 100)}% of the score has data yet; missing data is left out, not counted against anyone.` : "No data yet.") : "" };
  }
  const goalEv = (r) => ({ text: `${r.goal.title}: ${r.achievement == null ? "no data" : r.achievement + "%"}${r.verified ? " (checked against GARUD)" : r.update ? " (as reported)" : ""}`, to: "lead?plan=" + (r.planId || "") });
  const SIDE = ["process", "ai", "learning", "initiative", "strategy"];
  // One person in one quarter, across every plan they have goals in.
  function personScore(p, q, states, ctx, today) {
    const m = Math.min(3, Math.max(1, monthIndex(q, today))), rs = [];
    states.filter((st) => st.quarter === q && st.status === "approved").forEach((st) => st.goals.filter((g) => g.owner_id === p.id).forEach((g) => rs.push(Object.assign(goalResult(st, g, m, ctx, today), { planId: st.id }))));
    const withData = rs.filter((r) => r.achievement != null), side = withData.filter((r) => SIDE.includes(r.goal.category)), own = withData.filter((r) => !SIDE.includes(r.goal.category));
    let work = null, workText = "";
    if (ctx.pctx) { try { const s = PC.score(p, q, ctx.pctx), ds = ["quality", "delivery"].map((k) => s.dims.find((d) => d.key === k)).filter((d) => d && d.score != null);
      if (ds.length) { work = avg(ds.map((d) => d.score)); workText = ds.map((d) => `${d.label} ${d.score}`).join(", ") + ", from People performance."; } } catch (e) { /* no People data */ } }
    const asked = states.flatMap((st) => st.questions.filter((x) => x.person_id === p.id && st.quarter === q && (x.answers.length || PC.availableOn(p, today) && (Date.parse(today) - Date.parse(x.at)) / 864e5 > 3)));
    const answered = asked.filter((x) => x.answers.length);
    return Object.assign(combine([
      part("goals", "Achievement against personal goals", 45, avg(own.map((r) => r.achievement)), own.length ? `Average of ${own.length} goal${own.length === 1 ? "" : "s"} with data.` : "No goal has an update yet.", own.map(goalEv)),
      part("work", "Quality and delivery", 30, work, workText || "No QC or deadline data this quarter."),
      part("initiatives", "Initiatives and learning", 15, avg(side.map((r) => r.achievement)), side.length ? `${side.length} process, AI, learning or initiative goal${side.length === 1 ? "" : "s"}.` : "No initiative or learning goal this quarter.", side.map(goalEv)),
      part("response", "Answers to evaluation questions", 10, asked.length ? (answered.length / asked.length) * 100 : null, asked.length ? `${answered.length} of ${asked.length} questions answered.` : "No questions waiting longer than 3 days."),
    ], ctx.settings), { person: p, quarter: q, results: rs, kind: "individual" });
  }
  // A leader's quarter: the plan itself, the team's targets and delivery, AI and process work, client results, team growth.
  function leaderScore(st, ctx, today) {
    const q = st.quarter, m = Math.min(3, Math.max(1, monthIndex(q, today))), people = ctx.people || [], leader = people.find((p) => p.id === st.leader_id);
    const rs = st.goals.map((g) => Object.assign(goalResult(st, g, m, ctx, today), { planId: st.id })), with_ = (f) => rs.filter((r) => f(r.goal) && r.achievement != null);
    const complete = st.goals.length ? st.goals.filter((g) => g.owner_id && (g.target || g.kpi) && g.deadline).length / st.goals.length : 0;
    const timing = st.status !== "approved" ? 0 : st.approvedLate ? 60 : 100;
    const team = people.filter((p) => p.manager_id === st.leader_id && p.active !== false);
    let delivery = null, delText = "";
    if (ctx.pctx && team.length) { const xs = team.map((p) => { try { const s = PC.score(p, q, ctx.pctx); return avg(["quality", "delivery"].map((k) => (s.dims.find((d) => d.key === k) || {}).score)); } catch (e) { return null; } }).filter((x) => x != null);
      if (xs.length) { delivery = avg(xs); delText = `Average quality and delivery of ${xs.length} team member${xs.length === 1 ? "" : "s"}, from People performance.`; } }
    const indiv = with_((g) => g.level === "individual" && g.owner_id !== st.leader_id);
    const dueReports = [1, 2, 3].filter((k) => reportDue(q, k) < d10(today) || st.reports[k]);
    const onTime = dueReports.filter((k) => st.reports[k] && d10(st.reports[k].at) <= reportDue(q, k));
    const growth = avg([indiv.length ? avg(indiv.map((r) => r.achievement)) : null, dueReports.length ? (onTime.length / dueReports.length) * 100 : null]);
    const teamGoals = with_((g) => g.level !== "individual");
    return Object.assign(combine([
      part("planning", "Quarterly planning quality", 15, st.goals.length ? (timing + complete * 100) / 2 : null,
        `${st.status === "approved" ? (st.approvedLate ? "Approved after the quarter started" : "Approved before the quarter started") : "Not approved yet"}; ${Math.round(complete * 100)}% of goals have an owner, a target or KPI and a deadline.`),
      part("targets", "Achievement against team targets", 30, avg(teamGoals.map((r) => r.achievement)), teamGoals.length ? `${teamGoals.length} team and organisation goals with data.` : "No team goal has an update yet.", teamGoals.map(goalEv)),
      part("delivery", "Team delivery and quality", 20, delivery, delText || "No team QC or deadline data this quarter."),
      part("ai", "AI, automation and process improvement", 10, avg(with_((g) => g.category === "ai" || g.category === "process").map((r) => r.achievement)), "Goals in AI, automation and process.", with_((g) => g.category === "ai" || g.category === "process").map(goalEv)),
      part("client", "Client and business impact", 15, avg(with_((g) => ["client", "revenue", "strategy"].includes(g.category)).map((r) => r.achievement)), "Client, strategy and revenue goals.", with_((g) => ["client", "revenue", "strategy"].includes(g.category)).map(goalEv)),
      part("growth", "Team development and reporting", 10, growth, `${indiv.length} individual goals in the team; ${onTime.length} of ${dueReports.length} monthly reports on time (due by the 7th of the next month).`),
    ], ctx.settings), { person: leader, quarter: q, results: rs, kind: "leader", team });
  }
  function teamScore(st, ctx, today, states) {
    const ls = leaderScore(st, ctx, today), members = ls.team.map((p) => personScore(p, st.quarter, states, ctx, today)).filter((r) => r.score != null);
    const t = ls.parts.find((x) => x.key === "targets").score;
    const v = avg([t, members.length ? avg(members.map((r) => r.score)) : null]);
    return { score: v == null ? null : clamp(v), targets: t, members: members.length, memberAvg: members.length ? clamp(avg(members.map((r) => r.score))) : null };
  }
  // What the AI may read for an evaluation: the goals, their results, the report and the answers. Nothing else.
  function evalFacts(st, who, m, ctx, today, people) {
    const p = (people || []).find((x) => x.id === who) || {}, leader = who === st.leader_id;
    const goals = st.goals.filter((g) => (leader ? g.level !== "individual" || g.owner_id === who : g.owner_id === who));
    const rep = st.reports[m] || {};
    return { person: p.name || "", role: leader ? "Team leader" : "Team member", quarter: quarterName(st.quarter), month: m,
      goals: goals.map((g) => { const r = goalResult(st, g, m, ctx, today); return { key: g.key, title: g.title, level: LEVELS[g.level], category: CATEGORIES[g.category], target: g.target || "", unit: g.unit || "", deadline: g.deadline || "",
        kpi: g.kpi || "", achievement: r.achievement, status: r.status, reported: r.reported, garud: r.verified ? r.verified.text : "", note: String(r.note || "").slice(0, 400) }; }),
      report: leader ? Object.fromEntries(["achieved", "pending", "initiatives", "clients", "ai", "team", "blockers", "delays", "next"].map((k) => [k, String(rep[k] || "").slice(0, 800)])) : {},
      answers: st.questions.filter((q) => q.person_id === who).flatMap((q) => q.answers.map((a) => ({ question: String(q.text).slice(0, 300), answer: String(a.text || "").slice(0, 800) }))).slice(-12) };
  }
  // A summary from the rules alone, when the AI is off. It says so.
  function ruleSummary(facts) {
    const g = facts.goals, done = g.filter((x) => x.achievement === 100), behind = g.filter((x) => x.achievement != null && x.achievement < 60), none = g.filter((x) => x.achievement == null);
    return { summary: `${facts.person}, month ${facts.month} of ${facts.quarter}: ${done.length} of ${g.length} goals complete${behind.length ? `, ${behind.length} behind` : ""}${none.length ? `, ${none.length} with no data yet (not counted against them)` : ""}.`,
      strengths: done.slice(0, 4).map((x) => `${x.title}: complete${x.garud ? " (" + x.garud + ")" : ""}`), gaps: behind.slice(0, 4).map((x) => `${x.title}: ${x.achievement}%`), rules: true };
  }

  root.LeadCore = { LEVELS, CATEGORIES, METRICS, STATUS, STATUS_SCORE, quarterOf, monthsOf, startOf, endOf, nextQuarter, prevQuarter, monthIndex, reportDue, quarterName, monthName, fmtDay,
    access, planState, verified, updateOf, goalResult, questionsFor, newQuestions, personScore, leaderScore, teamScore, evalFacts, ruleSummary };
})(typeof window !== "undefined" ? window : globalThis);
