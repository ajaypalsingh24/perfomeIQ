// GARUD Leadership: quarterly plans, monthly progress, the AI evaluation agent and quarterly scores. The screens.
// Rules: lead-core.js. Table: lead_entries (supabase/migrations/2026-12-18-leadership.sql). Loaded after people.js.
// Every score here is a recommendation: a manager approves a final score and HR makes it official, and only then does
// it count in People performance and the annual appraisal.
(function () {
  "use strict";
  const LC = window.LeadCore, PC = window.PeopleCore, GP = () => window.GarudPeople;
  if (!LC || !PC) return;
  const MISSING_SQL = "The Leadership table is not in this workspace yet. In Supabase → SQL Editor → New query, paste supabase/migrations/2026-12-18-leadership.sql, run it once, then reload.";
  const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  IC.lead = SVG('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/><circle cx="16" cy="9" r="2"/>');
  if (NAV.findIndex((n) => n[0] === "lead") < 0) { const i = NAV.findIndex((n) => n[0] === "people"); NAV.splice(i < 0 ? NAV.length : i + 1, 0, ["lead"]); }
  TITLES.lead = "Leadership";

  S.lq = S.lq || { quarter: "", tab: "" };
  const _loadAll = window.loadAll;
  window.loadAll = async function () {
    await _loadAll();
    try { S.lead = (await api.list("lead_entries")) || []; S.leadMissing = false; }
    catch (err) { S.lead = []; S.leadMissing = /lead_entries|relation|schema|Unknown table|not find|does not exist/i.test(err.message || ""); }
  };
  const me = () => (GP() ? GP().me() : null);
  // Only the records this person may see, as the database returns them (the preview holds everything).
  const vis = () => { const raw = S.lead || [], ac = LC.access(me(), S.people || [], today()); return raw.filter((e) => ac.sees(e, raw)); };
  const AC = () => LC.access(me(), S.people || [], today());
  const Q = () => S.lq.quarter || LC.quarterOf(today());
  const nameOf = (id) => ((S.people || []).find((p) => p.id === id) || {}).name || (me() && id === me().manager_id ? S.managerName || "" : "") || "Someone";
  const pctx = () => { try { return GP().ctxOf(); } catch (e) { return null; } };
  const ctx = () => ({ people: S.people || [], pctx: pctx(), settings: S.perfSettings });
  const plansOf = (q) => vis().filter((e) => e.kind === "plan" && (!q || e.quarter === q)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const stateOf = (p) => LC.planState(p, vis());
  const states = (q) => plansOf(q).map(stateOf);
  const mIdx = (q) => Math.min(3, Math.max(1, LC.monthIndex(q, today())));
  const pill = (t, tone) => `<span class="pill ${tone || "neutral"}">${esc(t)}</span>`;
  const STATUS_PILL = { draft: ["Draft", "neutral"], submitted: ["Waiting for approval", "warn"], approved: ["Approved", "good"] };
  const tone = (v) => (v == null ? "neutral" : v >= 75 ? "good" : v >= 60 ? "warn" : "crit");
  const pct = (v) => (v == null ? "—" : v + "%");
  const tile = (l, n, sub, t) => `<div class="card tile"${t ? ` data-tone="${t}"` : ""}><span class="l">${esc(l)}</span><div class="row"><span class="n">${n}</span></div><span class="small muted">${sub}</span></div>`;
  const bar = (v) => `<span class="bar lbar"><i class="${tone(v)}" style="width:${v || 0}%"></i></span>`;
  const sample = () => (api.kind === "demo" ? pill("Sample data") : "");
  const when = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`; };
  const guard = async (fn) => { try { await fn(); } catch (e) { toast(S.leadMissing || /lead_entries|relation/i.test(e.message) ? MISSING_SQL : "Could not save: " + e.message); } render(); };
  const sel = (id, v, opts, label, attr) => `<label class="small">${label}<select ${id ? `id="${id}"` : ""} ${attr || ""}>${opts.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  async function add(o) {
    const ac = AC();
    const stamped = ac.stamp(Object.assign({ id: "tmp" }, o), S.lead || []);
    if (!ac.canAdd(stamped)) throw new Error("You cannot add this record.");
    // Send the record as the database will store it (the server stamps it again; the preview has no server).
    const body = Object.assign({ author_id: ac.me.id, author_name: ac.me.name, created_at: new Date().toISOString() }, stamped); delete body.id; if (body.kind === "plan") delete body.plan_id;
    const row = await api.insert("lead_entries", body);
    const saved = Object.assign({}, stamped, { author_id: ac.me.id, author_name: ac.me.name, created_at: new Date().toISOString() }, row || {});
    if (saved.kind === "plan" && (!row || !row.plan_id)) saved.plan_id = saved.id;
    S.lead = (S.lead || []).concat([saved]); return saved;
  }
  // Plans this person may open: their own, those of leaders below them, or all for HR and leadership.
  function visiblePlans(q) { const ac = AC(); if (!ac.me) return []; return states(q).filter((st) => ac.all || st.leader_id === ac.me.id || ac.manages(st.leader_id)); }

  /* ---------- the screen ---------- */
  V.lead = () => {
    if (S.peopleMissing) return `<div class="card"><h2>Set up People performance first</h2><p>Leadership uses the employee list from People performance. Open People performance and follow its setup.</p></div>`;
    if (S.leadMissing) return `<div class="card"><h2>Set up Leadership</h2><p>${esc(MISSING_SQL)}</p><p class="small muted">The script only adds one new table. Nothing that exists today is changed.</p></div>`;
    const m = me(), ac = AC();
    if (!m) return `<div class="card"><h2>You are not in the employee list yet</h2><p>Ask HR to add you in People performance. Then your goals and plans show here.</p></div>`;
    const prm = new URLSearchParams(location.hash.split("?")[1] || "");
    if (prm.get("plan")) { const p = vis().find((e) => e.id === prm.get("plan") && e.kind === "plan"); if (p && (ac.all || p.leader_id === m.id || ac.manages(p.leader_id))) return planView(stateOf(p)); }
    const tabs = [].concat(ac.isLeader || ac.all ? [["dash", "Overview"], ["mine", "My plan"]] : []).concat([["goals", "My goals"], ["questions", "Questions"]]);
    const tab = tabs.some((t) => t[0] === S.lq.tab) ? S.lq.tab : tabs[0][0];
    return `<div class="ptabs" role="tablist">${tabs.map(([k, t]) => `<button type="button" role="tab" aria-selected="${k === tab}" class="${k === tab ? "on" : ""}" data-act="ldTab" data-id="${k}">${t}${k === "questions" && openQs().length ? ` <span class="badge">${openQs().length}</span>` : ""}</button>`).join("")}</div>
      ${quarterBar()}${tab === "dash" ? dashboard() : tab === "mine" ? minePlan() : tab === "goals" ? myGoals() : questionsTab()}`;
  };
  function quarterBar() {
    const q0 = LC.quarterOf(today()), opts = [LC.nextQuarter(q0), q0, LC.prevQuarter(q0), LC.prevQuarter(LC.prevQuarter(q0)), LC.prevQuarter(LC.prevQuarter(LC.prevQuarter(q0)))];
    return `<div class="row pbar">${sel("ldQuarter", Q(), opts.map((q) => [q, LC.quarterName(q) + (q === q0 ? " (this quarter)" : q === opts[0] ? " (next)" : "")]), "Quarter")}
      <span class="small muted">${LC.monthIndex(Q(), today()) === 0 ? "Plans for this quarter must be approved before " + esc(LC.fmtDay(LC.startOf(Q()))) + "." : LC.monthIndex(Q(), today()) === 4 ? "This quarter has ended." : "Month " + mIdx(Q()) + " of 3: " + esc(LC.monthName(Q(), mIdx(Q())))}</span>
      ${api.kind === "demo" ? sel("ldViewAs", (me() || {}).email || "", (S.people || []).filter((p) => p.active !== false).map((p) => [p.email, p.name]), "Preview as") : ""} ${sample()}</div>`;
  }

  /* ---------- overview ---------- */
  function dashboard() {
    const q = Q(), sts = visiblePlans(q), c = ctx(), m = mIdx(q), t = today();
    if (!sts.length) return `<div class="card"><h2>No plans for ${esc(LC.quarterName(q))}</h2><p>Each team leader writes a quarterly plan under <b>My plan</b>, before the quarter starts, and their manager approves it.</p></div>`;
    const rows = sts.map((st) => { const rs = st.goals.map((g) => LC.goalResult(st, g, m, c, t)), ls = LC.leaderScore(st, c, t), ts = LC.teamScore(st, c, t, states(q));
      const leader = (S.people || []).find((p) => p.id === st.leader_id) || {};
      return { st, rs, ls, ts, leader, done: rs.filter((r) => r.achievement === 100).length, avgA: avgOf(rs.map((r) => r.achievement)), attn: rs.filter((r) => r.late || r.mismatch || r.status === "blocked" || r.behind) }; });
    const allRs = rows.flatMap((r) => r.rs), done = allRs.filter((r) => r.achievement === 100).length;
    const dueNow = rows.filter((r) => r.st.status === "approved").map((r) => [1, 2, 3].filter((k) => LC.reportDue(q, k) <= t || k <= m - 1));
    const subm = rows.reduce((a, r) => a + Object.keys(r.st.reports).length, 0), due = dueNow.reduce((a, d) => a + d.length, 0);
    const qOpen = rows.flatMap((r) => r.st.questions.filter((x) => !x.answers.length));
    const evals = rows.reduce((a, r) => a + r.st.evaluations.length, 0);
    const people = [...new Set(rows.flatMap((r) => r.st.goals.map((g) => g.owner_id)))].map((id) => (S.people || []).find((p) => p.id === id)).filter(Boolean);
    const indiv = people.map((p) => ({ p, s: LC.personScore(p, q, states(q), c, t) }));
    const scores = rows.map((r) => r.ls.score).concat(indiv.map((x) => x.s.score)).filter((x) => x != null);
    const attention = rows.flatMap((r) => r.attn.map((a) => ({ r, a }))).concat(rows.filter((r) => r.st.status !== "approved").map((r) => ({ r, plan: true }))).concat(rows.flatMap((r) => r.st.pendingChanges.map((ch) => ({ r, ch }))));
    const depts = {}; rows.forEach((r) => { const d = r.leader.department || "No department"; (depts[d] = depts[d] || []).push(...r.rs); });
    const top = rows.filter((r) => r.ts.score != null).sort((a, b) => b.ts.score - a.ts.score);
    return `<div class="grid g4 p6">${tile("Active plans", `${rows.filter((r) => r.st.status === "approved").length}<small>/${rows.length}</small>`, "approved of written")}
      ${tile("Goals achieved", `${done}<small>/${allRs.length}</small>`, `average progress ${pct(avgOf(allRs.map((r) => r.achievement)))}`)}
      ${tile("Monthly reports", `${subm}<small>/${Math.max(due, subm)}</small>`, "submitted of due", subm < due ? "warn" : "")}
      ${tile("AI evaluations", evals, "monthly summaries")}${tile("Questions open", qOpen.length, "waiting for an answer", qOpen.length ? "warn" : "")}
      ${tile("Average score", scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : "—", "leaders and people, so far")}</div>
    <div class="alertbox info intelnote"><b>Scores are recommendations</b><span class="small">GARUD checks every report against its own records and asks about the gaps. A manager approves each final score and HR makes it official; only then does it count in People performance. A goal with no data is left out, never scored zero.</span></div>
    <div class="card"><div class="row"><h2>Teams</h2><span class="small muted">sorted by team score</span></div><div class="scroll"><table class="ptable"><thead><tr><th>Plan</th><th>Status</th><th>Goals done</th><th>Progress</th><th>Reports</th><th>Open questions</th><th>Team score</th><th>Leader score</th></tr></thead><tbody>
      ${rows.slice().sort((a, b) => (b.ts.score ?? -1) - (a.ts.score ?? -1)).map((r, i) => `<tr><td><a href="#lead?plan=${esc(r.st.id)}"><b>${esc(r.st.title)}</b></a><br><span class="small muted">${esc(r.leader.name || "")}${r.leader.department ? ", " + esc(r.leader.department) : ""}${i === 0 && r.ts.score != null && top.length > 1 ? " · highest team score" : ""}</span></td>
        <td>${pill(...STATUS_PILL[r.st.status])}${r.st.approvedLate ? " " + pill("approved late", "warn") : ""}</td><td class="mono">${r.done}/${r.rs.length}</td><td>${bar(r.avgA)} <span class="mono small">${pct(r.avgA)}</span></td>
        <td class="small">${[1, 2, 3].map((k) => r.st.reports[k] ? pill("M" + k, "good") : LC.reportDue(q, k) <= t ? pill("M" + k + " late", "crit") : k <= m ? pill("M" + k + " due", "warn") : pill("M" + k)).join(" ")}</td>
        <td class="mono">${r.st.questions.filter((x) => !x.answers.length).length}</td><td class="mono big">${r.ts.score ?? "—"}</td><td class="mono big">${r.ls.score ?? "—"}</td></tr>`).join("")}</tbody></table></div></div>
    <div class="grid g2"><div class="card"><h2>By department</h2>${Object.entries(depts).map(([d, rs]) => { const a = avgOf(rs.map((r) => r.achievement)); return `<div class="deptrow"><span class="nm">${esc(d)} <span class="small muted">${rs.filter((r) => r.achievement === 100).length}/${rs.length} done</span></span>${bar(a)}<b class="mono">${pct(a)}</b></div>`; }).join("")}</div>
      <div class="card"><h2>Needs management attention</h2>${attention.length ? `<ul class="plist">${attention.slice(0, 14).map((x) => x.plan ? `<li>${pill("Plan", "warn")} <a href="#lead?plan=${esc(x.r.st.id)}">${esc(x.r.st.title)}</a>: ${esc(STATUS_PILL[x.r.st.status][0].toLowerCase())}</li>`
        : x.ch ? `<li>${pill("Change", "warn")} <a href="#lead?plan=${esc(x.r.st.id)}">${esc(x.r.st.title)}</a>: change to “${esc(((x.r.st.goals.find((g) => g.key === x.ch.key)) || {}).title || x.ch.key)}” waits for approval</li>`
        : `<li>${pill(x.a.late ? "Late" : x.a.mismatch ? "Claim vs data" : x.a.status === "blocked" ? "Blocked" : "Behind", x.a.late || x.a.mismatch ? "crit" : "warn")} <a href="#lead?plan=${esc(x.r.st.id)}">${esc(x.a.goal.title)}</a> <span class="small muted">${esc(nameOf(x.a.goal.owner_id))}, ${pct(x.a.achievement)}</span></li>`).join("")}</ul>` : `<p class="small muted">Nothing needs attention.</p>`}</div></div>
    <div class="card"><h2>People</h2><div class="scroll"><table class="ptable"><thead><tr><th>Person</th><th>Goals</th><th>Progress</th><th>Open questions</th><th>Quarter score so far</th><th>Approved score</th></tr></thead><tbody>
      ${indiv.sort((a, b) => (b.s.score ?? -1) - (a.s.score ?? -1)).map(({ p, s }) => { const fin = finalOf(p.id, q); const gs = s.results;
        return `<tr><td><a href="#people?${esc(p.id)}"><b>${esc(p.name)}</b></a><br><span class="small muted">${esc(p.designation || "")}</span></td><td class="mono">${gs.filter((r) => r.achievement === 100).length}/${gs.length}</td><td>${bar(avgOf(gs.map((r) => r.achievement)))}</td>
        <td class="mono">${states(q).reduce((a, st) => a + st.questions.filter((x) => x.person_id === p.id && !x.answers.length).length, 0)}</td><td class="mono big">${s.score ?? "—"}</td><td>${fin ? `<b class="mono">${esc(String(fin.score))}</b> ${fin.official ? pill("HR approved", "good") : pill("waiting for HR", "warn")}` : `<span class="muted small">not yet</span>`}</td></tr>`; }).join("")}</tbody></table></div></div>`;
  }
  const avgOf = (xs) => { const v = xs.filter((x) => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  function finalOf(pid, q) { const fs = states(q).flatMap((st) => st.finals.filter((f) => f.person_id === pid)); return fs.sort((a, b) => (a.official === b.official ? String(a.at).localeCompare(String(b.at)) : a.official ? 1 : -1)).at(-1) || null; }
  function openQs() { const m = me(); if (!m) return []; return vis().filter((e) => e.kind === "plan").map(stateOf).flatMap((st) => st.questions.filter((x) => x.person_id === m.id && !x.answers.length).map((x) => Object.assign({ st }, x))); }

  /* ---------- my plan ---------- */
  function minePlan() {
    const m = me(), q = Q(), mine = plansOf(q).filter((p) => p.leader_id === m.id);
    if (mine.length) return planView(stateOf(mine.at(-1)), true);
    const prev = plansOf(LC.prevQuarter(q)).filter((p) => p.leader_id === m.id).at(-1);
    return `<div class="card"><h2>No plan for ${esc(LC.quarterName(q))} yet</h2><p>Write the quarter's goals for yourself, your team and each team member. Every goal has an owner, a target or KPI, a deadline and an expected outcome. Your manager approves the plan before the quarter starts.</p>
      ${LC.monthIndex(q, today()) >= 1 ? `<p class="small">${pill("Late", "warn")} This quarter has started. You can still write the plan; it will be marked as approved late.</p>` : ""}
      ${S.lImport && !S.lImport.plan && S.lImport.quarter === q ? importHtml() : ""}
      <div class="row" style="justify-content:flex-start;gap:8px"><button type="button" class="primary" data-act="ldNewPlan">Start the ${esc(LC.quarterName(q))} plan</button>${importButtons("", "Start from an Excel file")}${prev ? `<button type="button" data-act="ldCopyPlan" data-id="${esc(prev.id)}">Start from ${esc(LC.quarterName(LC.prevQuarter(q)))}'s goals</button>` : ""}</div></div>`;
  }

  /* ---------- one plan ---------- */
  function planView(st, embedded) {
    const ac = AC(), m = me(), c = ctx(), t = today(), q = st.quarter, mi = LC.monthIndex(q, t), mm = mIdx(q), isLeader = st.leader_id === m.id;
    const canApprove = !isLeader && (ac.all || ac.manages(st.leader_id)), leader = (S.people || []).find((p) => p.id === st.leader_id) || {};
    const editable = isLeader && st.status !== "approved";
    const levels = Object.keys(LC.LEVELS).filter((l) => st.goals.some((g) => g.level === l));
    const nextReport = [1, 2, 3].find((k) => !st.reports[k] && k <= Math.min(3, mi === 4 ? 3 : mi));
    const f = S.lForm && S.lForm.plan === st.id ? S.lForm : null;
    const ls = st.status === "approved" ? LC.leaderScore(st, c, t) : null;
    return `${embedded ? "" : quarterBar()}<div class="card"><div class="row" style="justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
      <div class="stack" style="gap:4px"><h2 style="margin:0">${esc(st.title)} ${pill(...STATUS_PILL[st.status])}${st.approvedLate ? " " + pill("approved after the quarter started", "warn") : ""}</h2>
        <span class="small muted">${esc(LC.quarterName(q))} · leader <b>${esc(leader.name || "")}</b>${leader.department ? " · " + esc(leader.department) : ""} · ${st.goals.length} goals${st.approvedAt ? ` · approved by ${esc(st.approvedBy)} on ${esc(LC.fmtDay(st.approvedAt))}` : st.submittedAt ? ` · submitted ${esc(LC.fmtDay(st.submittedAt))}` : ""}</span></div>
      <div class="row noprint" style="gap:8px;flex-wrap:wrap">${embedded ? "" : `<a href="#lead" class="small">Back to Leadership</a>`}
        ${editable ? `<button type="button" data-act="ldGoalForm" data-id="${esc(st.id)}">Add a goal</button>${importButtons(st.id)}${st.status === "draft" && st.goals.length ? `<button type="button" class="primary" data-act="ldSubmit" data-id="${esc(st.id)}">Submit for approval</button>` : ""}` : ""}
        ${canApprove && st.status === "submitted" ? `<button type="button" class="primary" data-act="ldApprove" data-id="${esc(st.id)}">Approve the plan</button><button type="button" data-act="ldReturn" data-id="${esc(st.id)}">Send back with a note</button>` : ""}
        ${isLeader && st.status === "approved" && nextReport ? `<button type="button" class="primary" data-act="ldReportForm" data-id="${esc(st.id)}" data-m="${nextReport}">Write the month ${nextReport} report</button>` : ""}
        ${isLeader && st.status === "approved" && st.goals.length ? `<button type="button" data-act="ldChangeForm" data-id="${esc(st.id)}">Request a goal change</button>` : ""}
        ${st.status === "approved" && Object.keys(st.reports).length && (isLeader || canApprove) ? `<button type="button" data-act="ldEval" data-id="${esc(st.id)}" title="Compares the report and GARUD's records with the plan, asks about the gaps and writes a summary for each person you may evaluate.">Run the AI evaluation</button>` : ""}</div></div>
      ${st.returnedNote ? `<div class="alertbox warn"><b>Sent back by ${esc(st.returnedBy)}</b><span class="small">${esc(st.returnedNote)}</span></div>` : ""}
      ${st.status === "draft" && isLeader && !st.goals.length ? `<p class="small muted">Add goals at three levels: organisation or department, team, and each team member. Include your own goals as leader.</p>` : ""}
      ${f && (f.kind === "goal" || f.kind === "change" || f.kind === "report") ? formHtml(st, f) : ""}${S.lImport && S.lImport.plan === st.id ? importHtml() : ""}</div>
    ${st.pendingChanges.length ? `<div class="card"><h2>Goal changes waiting for approval</h2><ul class="plist">${st.pendingChanges.map((ch) => { const g = st.goals.find((x) => x.key === ch.key) || {};
      return `<li><b>${esc(g.title || ch.key)}</b>: ${ch.remove ? "remove this goal" : esc(Object.entries(ch.goal || {}).map(([k, v]) => `new ${({ title: "wording", target: "target", deadline: "deadline" })[k] || k}: ${k === "deadline" ? LC.fmtDay(v) : v}`).join("; "))}. <span class="small">Reason: ${esc(ch.reason || "")}</span> <span class="small muted">${esc(ch.by)}, ${esc(when(ch.at))}</span>
        ${canApprove ? `<button type="button" class="link" data-act="ldChangeOk" data-id="${esc(ch.id)}" data-plan="${esc(st.id)}">Approve</button><button type="button" class="link" data-act="ldChangeNo" data-id="${esc(ch.id)}" data-plan="${esc(st.id)}">Reject</button>` : ""}</li>`; }).join("")}</ul></div>` : ""}
    ${levels.map((l) => `<div class="card"><h2>${esc(LC.LEVELS[l])} goals</h2><div class="scroll"><table class="ptable"><thead><tr><th>Goal</th><th>Owner</th><th>Target</th><th>Deadline</th><th>Progress (month ${mm})</th></tr></thead><tbody>
      ${st.goals.filter((g) => g.level === l).map((g) => { const r = st.status === "approved" ? LC.goalResult(st, g, mm, c, t) : null, was = st.approved && st.approved.find((x) => x.key === g.key);
        return `<tr><td>${g.priority ? pill(String(g.priority), /^P0$/.test(g.priority) ? "crit" : "") + " " : ""}<b>${esc(g.title)}</b><br><span class="small muted">${esc(g.area || LC.CATEGORIES[g.category] || "")}${g.client ? " · " + esc(g.client) : ""}${g.kpi ? " · KPI: " + esc(g.kpi) : ""}</span>${g.outcome ? `<br><span class="small">Outcome: ${esc(g.outcome)}</span>` : ""}${g.with ? `<br><span class="small muted">With ${esc(g.with)}</span>` : ""}${g.baseline ? `<br><span class="small muted">Starting point: ${esc(g.baseline)}</span>` : ""}
          ${g.changed ? `<br><span class="small">${pill("changed", "warn")} ${esc(g.changeReason || "")}${was ? ` · approved plan: ${esc(was.title)}, target ${esc(String(was.target ?? "—"))}` : " · added after approval"}</span>` : ""}</td>
          <td class="small">${esc(nameOf(g.owner_id))}</td><td class="small mono">${esc(String(g.target ?? ""))} ${esc(g.unit || "")}<br><span class="muted">${esc(LC.METRICS[g.metric || "none"].split(" (")[0])}</span></td><td class="small">${esc(LC.fmtDay(g.deadline))}</td>
          <td>${r ? `${bar(r.achievement)} <b class="mono">${pct(r.achievement)}</b> ${r.status ? pill(LC.STATUS[r.status] || r.status) : ""}${r.late ? " " + pill("late", "crit") : ""}${r.mismatch ? " " + pill("claim differs from records", "crit") : ""}
            <br><span class="small muted">${esc(r.verified ? r.verified.text : r.how || "No update yet.")}</span>${r.note ? `<br><span class="small">“${esc(r.note)}”</span>` : ""}` : `<span class="small muted">${editable ? `<button type="button" class="link" data-act="ldGoalEdit" data-id="${esc(st.id)}" data-key="${esc(g.key)}">Edit</button> <button type="button" class="link" data-act="ldGoalRemove" data-id="${esc(st.id)}" data-key="${esc(g.key)}">Remove</button>` : "Starts once the plan is approved."}</span>`}</td></tr>`; }).join("")}</tbody></table></div></div>`).join("")}
    ${[1, 2, 3].filter((k) => st.reports[k]).length ? `<div class="card"><h2>Monthly reports</h2>${[1, 2, 3].filter((k) => st.reports[k]).map((k) => reportHtml(st, k)).join("")}</div>` : ""}
    ${questionsHtml(st.questions, st)}
    ${st.evaluations.length ? `<div class="card"><h2>AI evaluations</h2><ul class="phist">${st.evaluations.slice().reverse().map((e) => `<li><div class="row" style="justify-content:space-between"><span><b>${esc(nameOf(e.person_id))}</b> · month ${esc(String(e.month))} ${e.rules ? pill("from the rules, AI off") : pill("GARUD Intelligence")}${e.score != null ? " " + pill("score so far " + e.score, tone(e.score)) : ""}</span><span class="small muted">run by ${esc(e.by)}, ${esc(when(e.at))}</span></div>
      <p class="small">${esc(e.summary || "")}</p>${(e.strengths || []).length ? `<p class="small"><b>Going well:</b> ${esc(e.strengths.join("; "))}</p>` : ""}${(e.gaps || []).length ? `<p class="small"><b>Gaps:</b> ${esc(e.gaps.join("; "))}</p>` : ""}</li>`).join("")}</ul></div>` : ""}
    ${ls ? scoresHtml(st, ls) : ""}`;
  }
  function reportHtml(st, k) {
    const r = st.reports[k], L = [["achieved", "Goals achieved"], ["pending", "Goals pending"], ["initiatives", "Initiatives completed"], ["clients", "Client performance improvements"], ["ai", "AI and automation improvements"],
      ["team", "Team member performance"], ["blockers", "Challenges and blockers"], ["delays", "Reasons for delays or missed targets"], ["next", "Actions for next month"]];
    return `<details class="pdim" ${k === Math.max(...Object.keys(st.reports).map(Number)) ? "open" : ""}><summary><span class="nm"><b>Month ${k}: ${esc(LC.monthName(st.quarter, k))}</b></span><span class="small muted">${esc(r.by)}, ${esc(when(r.at))}${LC.fmtDay(r.at) && String(r.at).slice(0, 10) > LC.reportDue(st.quarter, k) ? " · late" : ""}</span><span></span></summary>
      ${L.filter(([key]) => r[key]).map(([key, lab]) => `<p class="small"><b>${lab}:</b> ${esc(r[key])}</p>`).join("")}</details>`;
  }
  function questionsHtml(qs, st) {
    if (!qs.length) return "";
    const m = me();
    return `<div class="card"><h2>Evaluation questions</h2><ul class="phist">${qs.slice().reverse().map((x) => `<li><div class="row" style="justify-content:space-between;gap:8px"><span><b>To ${esc(nameOf(x.person_id))}</b> · month ${esc(String(x.month))}${x.goalTitle ? ` · ${esc(x.goalTitle)}` : ""} ${x.answers.length ? pill("answered", "good") : pill("waiting", "warn")}${x.by_ai ? " " + pill("GARUD Intelligence") : ""}</span><span class="small muted">${esc(when(x.at))}</span></div>
      <p class="small"><b>${esc(x.text)}</b></p>${x.why ? `<p class="small muted">Why asked: ${esc(x.why)}</p>` : ""}
      ${x.answers.map((a) => `<p class="small">↳ ${esc(a.text)}${a.evidence ? ` · <a href="${esc(safeUrl(a.evidence))}" target="_blank" rel="noopener">evidence</a>` : ""} <span class="muted">${esc(a.by)}, ${esc(when(a.at))}</span></p>`).join("")}
      ${x.person_id === m.id ? (S.lForm && S.lForm.kind === "answer" && S.lForm.q === x.id ? formHtml(st || x.st, S.lForm) : `<button type="button" class="link" data-act="ldAnswer" data-id="${esc(x.id)}" data-plan="${esc((st || x.st).id)}">${x.answers.length ? "Add more" : "Answer"}</button>`) : ""}</li>`).join("")}</ul></div>`;
  }
  const safeUrl = (u) => (/^https?:\/\//i.test(String(u || "")) ? String(u) : "#");
  function scoresHtml(st, ls) {
    const c = ctx(), t = today(), m = me(), ac = AC(), team = ls.team.map((p) => LC.personScore(p, st.quarter, states(st.quarter), c, t)), ts = LC.teamScore(st, c, t, states(st.quarter));
    const row = (s, who) => { const fin = finalOf(who.id, st.quarter), can = who.id !== m.id && (ac.all || ac.manages(who.id));
      const open = S.lForm && S.lForm.kind === "final" && S.lForm.person === who.id && S.lForm.plan === st.id;
      return `<details class="pdim" ${open ? "open" : ""}><summary><span class="nm"><b>${esc(who.name)}</b> <span class="small muted">${s.kind === "leader" ? "leader" : "team member"}</span></span>${bar(s.score)}<b class="mono">${s.score ?? "—"}</b></summary>
        ${s.score == null ? `<p class="small muted">${esc(s.why)}</p>` : ""}<ul class="psig">${s.parts.map((pt) => `<li><div class="row" style="justify-content:space-between"><b>${esc(pt.label)}</b><span class="small muted">weight ${pt.weight}</span><b class="mono">${pt.score ?? "—"}</b></div><span class="small">${esc(pt.detail)}</span>${pt.ev.length ? `<ul class="evlist">${pt.ev.map((e) => `<li>${esc(e.text)}</li>`).join("")}</ul>` : ""}</li>`).join("")}</ul>
        <p class="small">${fin ? `Final score <b>${esc(String(fin.score))}</b> by ${esc(fin.by)}${fin.note ? ": " + esc(fin.note) : ""} ${fin.official ? pill("official, HR approved", "good") : pill("waiting for HR", "warn")}` : "No final score yet."}
        ${can && (!fin || (!fin.official && ac.isHr)) ? ` <button type="button" class="link" data-act="ldFinal" data-id="${esc(st.id)}" data-person="${esc(who.id)}" data-score="${s.score ?? ""}" data-manager="${fin ? esc(String(fin.score)) : ""}">${ac.isHr ? (fin ? "Approve as official" : "Set the official score") : "Approve a final score"}</button>` : ""}</p>
        ${S.lForm && S.lForm.kind === "final" && S.lForm.person === who.id && S.lForm.plan === st.id ? formHtml(st, S.lForm) : ""}</details>`; };
    return `<div class="card"><div class="row"><h2>Quarterly scores</h2><span class="small muted">team score ${ts.score ?? "—"} · recommendations until a manager and HR approve them</span></div>
      ${ls.person ? row(ls, ls.person) : ""}${team.map((s) => row(s, s.person)).join("")}</div>`;
  }

  /* ---------- my goals ---------- */
  function myGoals() {
    const m = me(), q = Q(), c = ctx(), t = today(), mi = mIdx(q);
    const sts = plansOf(q).map(stateOf).concat(goalPlansFor(m.id, q)).filter((st, i, a) => a.findIndex((x) => x.id === st.id) === i);
    const mine = sts.flatMap((st) => st.status === "approved" ? st.goals.filter((g) => g.owner_id === m.id).map((g) => ({ st, g, r: LC.goalResult(st, g, mi, c, t) })) : []);
    const s = LC.personScore(m, q, sts, c, t), fin = finalOf(m.id, q), f = S.lForm && S.lForm.kind === "progress" ? S.lForm : null;
    if (!mine.length) return `<div class="card"><h2>No goals for ${esc(LC.quarterName(q))}</h2><p>Your goals show here once your leader's plan is approved.</p></div>${questionsTab()}`;
    return `<div class="grid g4">${tile("My goals", `${mine.filter((x) => x.r.achievement === 100).length}<small>/${mine.length}</small>`, "done")}${tile("Score so far", s.score ?? "—", esc(s.band))}${tile("Final score", fin ? esc(String(fin.score)) : "—", fin ? (fin.official ? "approved by HR" : "waiting for HR") : "after month 3")}${tile("Questions for me", openQs().length, "waiting for an answer", openQs().length ? "warn" : "")}</div>
    <div class="card"><div class="row"><h2>My goals</h2><button type="button" class="primary" data-act="ldProgress">Update my progress for month ${mi}</button></div>
      ${f ? formHtml(null, f) : ""}<ul class="phist">${mine.map(({ st, g, r }) => `<li><div class="row" style="justify-content:space-between;gap:8px"><span><b>${esc(g.title)}</b> <span class="small muted">${esc(LC.CATEGORIES[g.category] || "")} · ${esc(st.title)} · due ${esc(LC.fmtDay(g.deadline))}</span></span><b class="mono">${pct(r.achievement)}</b></div>
        ${bar(r.achievement)} <span class="small muted">${esc(r.verified ? r.verified.text : r.how || "No update yet.")}</span></li>`).join("")}</ul></div>
    <div class="card"><h2>How my quarter is scored</h2><ul class="psig">${s.parts.map((pt) => `<li><div class="row" style="justify-content:space-between"><b>${esc(pt.label)}</b><b class="mono">${pt.score ?? "—"}</b></div><span class="small">${esc(pt.detail)}</span></li>`).join("")}</ul>
      ${sts.flatMap((st) => st.evaluations.filter((e) => e.person_id === m.id)).map((e) => `<p class="small"><b>Evaluation, month ${esc(String(e.month))}:</b> ${esc(e.summary || "")}</p>`).join("")}</div>${questionsTab()}`;
  }
  // Plans the person has goals in, even when they cannot see the plan record itself.
  function goalPlansFor(pid, q) { const ids = [...new Set(vis().filter((e) => e.person_id === pid && e.kind === "goal" && e.quarter === q).map((e) => e.plan_id))];
    return ids.map((id) => stateOf({ id, kind: "plan", quarter: q, leader_id: (vis().find((e) => e.plan_id === id) || {}).leader_id, data: { title: "Plan from " + nameOf((vis().find((e) => e.plan_id === id) || {}).leader_id) } })); }
  function questionsTab() { const qs = openQs(); return qs.length ? questionsHtml(qs, null) : `<div class="card"><h2>Questions for me</h2><p class="small muted">No questions are waiting for you.</p></div>`; }

  /* ---------- forms ---------- */
  const STATUS_OPTS = Object.entries(LC.STATUS);
  // The leader reports on team and organisation goals and their own; team members report their own goals.
  const reportGoals = (st) => st.goals.filter((g) => g.level !== "individual" || g.owner_id === st.leader_id);
  function formHtml(st, f) {
    const v = f.values, inp = (k, label, type, attrs) => `<label class="small">${label}<input data-lf="${k}" type="${type || "text"}" value="${esc(v[k] == null ? "" : v[k])}" ${attrs || ""}></label>`;
    const ta = (k, label, rows) => `<label class="small">${label}<textarea data-lf="${k}" rows="${rows || 2}" maxlength="2000">${esc(v[k] || "")}</textarea></label>`;
    const se = (k, label, opts) => `<label class="small">${label}<select data-lf="${k}">${opts.map(([a, b]) => `<option value="${esc(a)}" ${String(v[k]) === String(a) ? "selected" : ""}>${esc(b)}</option>`).join("")}</select></label>`;
    const ac = AC(), m = me(), team = (S.people || []).filter((p) => p.id === m.id || ac.manages(p.id));
    const actions = `<div class="row" style="justify-content:flex-start;gap:8px"><button type="button" class="primary" data-act="ldSave">Save</button><button type="button" data-act="ldCancel">Cancel</button></div>`;
    if (f.kind === "goal") return `<div class="recform pform"><h3>${f.key ? "Edit the goal" : "New goal"}</h3><div class="grid g3">
      ${se("level", "Level", Object.entries(LC.LEVELS).filter(([k]) => k !== "org" || ac.all))}${se("category", "Type", Object.entries(LC.CATEGORIES))}${se("owner_id", "Owner", team.map((p) => [p.id, p.name + (p.id === m.id ? " (me)" : "")]))}</div>
      ${inp("title", "Goal", "text", 'maxlength="160"')}<div class="grid g3">${inp("kpi", "Measurable KPI")}${inp("target", "Target (a number)", "number", 'step="any" min="0"')}${inp("unit", "Unit (%, blogs, ₹ a month…)")}
      ${inp("deadline", "Deadline", "date")}${se("metric", "Check it against GARUD's records", Object.entries(LC.METRICS))}${se("client", "Client (optional)", [["", "No client"]].concat(S.clients.map((x) => [x, x])))}</div>
      ${ta("outcome", "Expected outcome")}${actions}</div>`;
    if (f.kind === "change") return `<div class="recform pform"><h3>Request a goal change</h3><p class="small muted">The approved plan stays as it was. A change needs a reason and your manager's approval.</p>
      ${se("key", "Goal", st.goals.map((g) => [g.key, g.title]))}<div class="grid g3">${inp("title", "New wording (blank keeps it)")}${inp("target", "New target", "number", 'step="any" min="0"')}${inp("deadline", "New deadline", "date")}</div>
      <label class="small row" style="justify-content:flex-start;gap:6px"><input type="checkbox" data-lf="remove" ${v.remove ? "checked" : ""}> Remove this goal</label>${ta("reason", "Reason for the change (required)", 3)}${actions}</div>`;
    if (f.kind === "report") { const mi = f.month;
      return `<div class="recform pform"><h3>Month ${mi} report: ${esc(LC.monthName(st.quarter, mi))}</h3><p class="small muted">Against the approved plan. GARUD checks what you write against its own records. Team members update their own goals; describe their work in the text below. Leave a goal on “No change” if there is nothing new.</p>
      <div class="scroll"><table class="ptable"><thead><tr><th>Goal</th><th>Status</th><th>Actual so far</th><th>Note</th></tr></thead><tbody>${reportGoals(st).map((g) => `<tr><td class="small"><b>${esc(g.title)}</b><br><span class="muted">${esc(nameOf(g.owner_id))} · target ${esc(String(g.target ?? "—"))} ${esc(g.unit || "")}</span></td>
        <td><select data-lf="s_${esc(g.key)}"><option value="">No change</option>${STATUS_OPTS.map(([a, b]) => `<option value="${a}" ${v["s_" + g.key] === a ? "selected" : ""}>${b}</option>`).join("")}</select></td><td><input type="number" step="any" min="0" data-lf="a_${esc(g.key)}" value="${esc(v["a_" + g.key] ?? "")}" style="width:90px"></td><td><input data-lf="n_${esc(g.key)}" value="${esc(v["n_" + g.key] || "")}" maxlength="400"></td></tr>`).join("")}</tbody></table></div>
      <div class="grid g2">${ta("achieved", "Goals achieved")}${ta("pending", "Goals pending")}${ta("initiatives", "Initiatives completed")}${ta("clients", "Client performance improvements")}${ta("ai", "AI and automation improvements")}${ta("team", "Individual team member performance")}${ta("blockers", "Challenges and blockers")}${ta("delays", "Reasons for delays or missed targets")}${ta("next", "Actions planned for next month")}</div>${actions}</div>`; }
    if (f.kind === "progress") { const mine = f.goals;
      return `<div class="recform pform"><h3>My progress, month ${f.month}</h3><div class="scroll"><table class="ptable"><thead><tr><th>Goal</th><th>Status</th><th>Actual</th><th>Note</th><th>Evidence link</th></tr></thead><tbody>${mine.map(({ g }) => `<tr><td class="small"><b>${esc(g.title)}</b><br><span class="muted">target ${esc(String(g.target ?? "—"))} ${esc(g.unit || "")}</span></td>
        <td><select data-lf="s_${esc(g.key)}"><option value="">No change</option>${STATUS_OPTS.map(([a, b]) => `<option value="${a}" ${v["s_" + g.key] === a ? "selected" : ""}>${b}</option>`).join("")}</select></td><td><input type="number" step="any" min="0" data-lf="a_${esc(g.key)}" value="${esc(v["a_" + g.key] ?? "")}" style="width:90px"></td>
        <td><input data-lf="n_${esc(g.key)}" value="${esc(v["n_" + g.key] || "")}" maxlength="400"></td><td><input data-lf="e_${esc(g.key)}" value="${esc(v["e_" + g.key] || "")}" placeholder="https://"></td></tr>`).join("")}</tbody></table></div>${actions}</div>`; }
    if (f.kind === "answer") return `<div class="recform pform">${ta("text", "Your answer", 3)}${inp("evidence", "Evidence link (optional)", "url", 'placeholder="https://"')}${actions}</div>`;
    if (f.kind === "final") return `<div class="recform pform"><p class="small muted">GARUD recommends ${esc(String(f.suggested ?? "—"))}.${f.manager != null ? ` The manager approved ${esc(String(f.manager))}.` : ""} ${AC().isHr ? "As HR, your score is official and goes into People performance." : "Your score waits for HR to make it official."}</p><div class="grid g3">${inp("score", "Final score (0 to 100)", "number", 'min="0" max="100" step="1"')}</div>${ta("note", "Why this score (kept with it)", 2)}${actions}</div>`;
    return "";
  }
  /* ---------- a plan from Excel ---------- */
  function importButtons(planId, label) {
    return `<label class="btn-like">${esc(label || "Import goals from Excel")}<input type="file" id="ldImportFile" data-id="${esc(planId)}" accept=".xlsx,.xls,.csv" hidden></label><button type="button" class="link" data-act="ldTemplate">Download the Excel template</button>`;
  }
  function myTeam() { const ac = AC(), m = me(); return (S.people || []).filter((p) => p.active !== false && (p.id === m.id || ac.manages(p.id))); }
  function templateXlsx() {
    if (!window.XLSX) { toast("Excel is still loading. Try again in a moment."); return; }
    const t = SheetImport.goalTemplate({ LC, quarter: Q(), me: me(), team: myTeam() }), wb = XLSX.utils.book_new();
    const sh = (aoa, w) => { const ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = w.map((x) => ({ wch: x })); return ws; };
    XLSX.utils.book_append_sheet(wb, sh(t.goals, [34, 20, 14, 24, 26, 10, 12, 12, 14, 18, 34]), "Goals");
    XLSX.utils.book_append_sheet(wb, sh(t.help, [16, 110]), "How to fill");
    XLSX.writeFile(wb, `GARUD ${LC.quarterName(Q())} plan template.xlsx`);
  }
  // Each sheet in turn, until one has a Goal and an Owner column.
  async function readPlanFile(file, planId) {
    if (!window.XLSX) throw new Error("Excel is still loading.");
    if (file.size > 5e6) throw new Error("the file is over 5 MB.");
    const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array", cellDates: true });
    const st = planId ? stateOf(vis().find((e) => e.id === planId)) : null, q = st ? st.quarter : Q();
    const sheets = wb.SheetNames.map((n) => { const aoa = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" });
      return { name: n, aoa, code: SheetImport.quarterCode(n) || SheetImport.quarterCode((aoa.find((r) => r.some((c) => String(c).trim())) || []).join(" ")) }; });
    if (!sheets.length) throw new Error("the file has no sheets.");
    S.lImport = { plan: planId, quarter: q, file: file.name, sheets }; S.lForm = null;
    // The sheet named for this quarter (OND for Q4…); otherwise the one with the most goals.
    const want = q.slice(5), named = sheets.find((x) => x.code === want);
    if (named) parseSheet(named.name); else { let best = sheets[0].name, most = -1; sheets.forEach((x) => { parseSheet(x.name); if (S.lImport.goals.length > most) { most = S.lImport.goals.length; best = x.name; } }); parseSheet(best); }
    render();
  }
  function parseSheet(name) {
    const im = S.lImport, sh = im.sheets.find((x) => x.name === name) || im.sheets[0], st = im.plan ? stateOf(vis().find((e) => e.id === im.plan)) : null;
    const r = SheetImport.goalsFromSheet(sh.aoa, { LC, quarter: im.quarter, me: me(), team: myTeam(), all: AC().all, clients: S.clients || [], existing: st ? st.goals : [] });
    Object.assign(im, r, { sheet: sh.name, sheetCode: sh.code });
  }
  function importHtml() {
    const im = S.lImport, n = im.goals.length;
    const other = im.sheetCode && im.sheetCode !== im.quarter.slice(5);
    return `<div class="recform pform"><h3>From ${esc(im.file)}</h3>
      ${im.sheets && im.sheets.length > 1 ? `<label class="small" style="max-width:320px">Sheet<select id="ldImportSheet">${im.sheets.map((x) => `<option value="${esc(x.name)}" ${x.name === im.sheet ? "selected" : ""}>${esc(x.name.trim())}${x.code ? ` (${esc(x.code)})` : ""}</option>`).join("")}</select></label>` : ""}
      ${other ? `<div class="alertbox warn"><b>This sheet is for ${esc(im.sheetCode)}</b><span class="small">You are importing into ${esc(LC.quarterName(im.quarter))}. Dates in it that fall outside this quarter are not used; those goals get the quarter's last day as the deadline.</span></div>` : ""}
      <p class="small muted">Check the goals below. Nothing is added until you press the button. ${im.skipped ? `${im.skipped} row${im.skipped === 1 ? " was" : "s were"} skipped: already in the plan or twice in the file.` : ""}</p>
      ${n ? `<div class="scroll"><table class="ptable"><thead><tr><th>Row</th><th>Goal</th><th>Owner</th><th>Level</th><th>Target / KPI</th><th>Deadline</th></tr></thead><tbody>${im.goals.map((g) => `<tr><td class="small muted">${g.row}</td><td>${g.priority ? pill(g.priority, g.priority === "P0" ? "crit" : "") + " " : ""}<b>${esc(g.title)}</b><br><span class="small muted">${esc(g.area || LC.CATEGORIES[g.category] || "")}${g.client ? " · " + esc(g.client) : ""}${g.metric !== "none" ? " · checked against GARUD" : ""}</span>${g.outcome ? `<br><span class="small">${esc(g.outcome.slice(0, 160))}${g.outcome.length > 160 ? "…" : ""}</span>` : ""}</td>
        <td class="small">${esc(g.owner)}${g.with ? `<br><span class="muted">with ${esc(g.with)}</span>` : ""}</td><td class="small">${esc(LC.LEVELS[g.level])}</td><td class="small">${g.target != null ? esc(Number(g.target).toLocaleString("en-IN")) + " " + esc(g.unit) : ""}${g.kpi ? `<br><span class="muted">${esc(g.kpi.slice(0, 200))}${g.kpi.length > 200 ? "…" : ""}</span>` : ""}</td><td class="small">${esc(LC.fmtDay(g.deadline))}</td></tr>`).join("")}</tbody></table></div>` : ""}
      ${im.problems.length ? `<div class="alertbox warn"><b>${im.problems.length} row${im.problems.length === 1 ? "" : "s"} not added</b><span class="small">${im.problems.slice(0, 30).map((p) => `Row ${p.row}: ${esc(p.text)}`).join("<br>")}${im.problems.length > 30 ? "<br>…" : ""}</span></div>` : ""}
      <div class="row" style="justify-content:flex-start;gap:8px">${n ? `<button type="button" class="primary" data-act="ldImportGo">${im.plan ? `Add ${n} goal${n === 1 ? "" : "s"} to the plan` : `Start the plan with ${n} goal${n === 1 ? "" : "s"}`}</button>` : ""}<button type="button" data-act="ldImportCancel">${n ? "Cancel" : "Close"}</button></div></div>`;
  }
  async function importGo() {
    const im = S.lImport; if (!im || !im.goals.length) return; const m = me();
    let planId = im.plan;
    if (!planId) { if (plansOf(im.quarter).some((p) => p.leader_id === m.id)) { toast("You already have a plan for this quarter. Import into it."); S.lImport = null; return; }
      const row = await add({ kind: "plan", quarter: im.quarter, leader_id: m.id, person_id: m.id, data: { title: `${LC.quarterName(im.quarter)} plan: ${m.department || m.name}` } }); planId = row && row.id; }
    const st = stateOf(vis().find((e) => e.id === planId)); if (!st) throw new Error("the plan was not found.");
    if (st.status === "approved") { toast("This plan is approved. Request a goal change instead."); S.lImport = null; return; }
    let done = 0;
    try { for (const g of im.goals) {
      await add({ kind: "goal", quarter: st.quarter, plan_id: st.id, leader_id: st.leader_id, person_id: g.owner_id, data: { key: "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), level: g.level, category: g.category, title: g.title,
        owner_id: g.owner_id, kpi: g.kpi, target: g.target, unit: g.unit, deadline: g.deadline, metric: g.metric, client: g.client, outcome: g.outcome,
        area: g.area || "", with: g.with || "", priority: g.priority || "", baseline: g.baseline || "", note: g.note || "", source: `${im.file} · ${String(im.sheet || "").trim()} · row ${g.row}`.slice(0, 200) } }); done++; } }
    catch (e) { S.lImport = null; throw new Error(`${done} of ${im.goals.length} goals were added, then: ${e.message}`); }
    S.lImport = null; if (!im.plan) location.hash = `#lead?plan=${planId}`;
    toast(`${done} goal${done === 1 ? "" : "s"} added. Check them, then submit the plan for approval.`);
  }
  async function save() {
    const f = S.lForm; if (!f) return; const v = f.values, st = f.plan ? stateOf(vis().find((e) => e.id === f.plan)) : null;
    if (f.kind === "goal") {
      if (!String(v.title || "").trim() || !v.owner_id || !v.deadline) { toast("Each goal needs a goal, an owner and a deadline."); return; }
      if (!(v.target !== "" && v.target != null) && !String(v.kpi || "").trim()) { toast("Add a target number or a measurable KPI."); return; }
      const key = f.key || "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      await add({ kind: "goal", quarter: st.quarter, plan_id: st.id, leader_id: st.leader_id, person_id: v.owner_id, data: { key, level: v.level || "team", category: v.category || "objective", title: String(v.title).trim().slice(0, 160),
        owner_id: v.owner_id, kpi: String(v.kpi || "").trim().slice(0, 160), target: v.target === "" || v.target == null ? null : Number(v.target), unit: String(v.unit || "").slice(0, 30), deadline: v.deadline, metric: v.metric || "none", client: v.client || "", outcome: String(v.outcome || "").trim().slice(0, 600) } });
      toast("Goal saved."); }
    if (f.kind === "change") {
      if (!String(v.reason || "").trim()) { toast("A change needs a reason."); return; }
      const goal = {}; if (String(v.title || "").trim()) goal.title = String(v.title).trim().slice(0, 160); if (v.target !== "" && v.target != null) goal.target = Number(v.target); if (v.deadline) goal.deadline = v.deadline;
      if (!v.remove && !Object.keys(goal).length) { toast("Change at least one thing, or tick remove."); return; }
      const key = v.key || (st.goals[0] || {}).key; if (!key) { toast("Pick a goal."); return; }
      await add({ kind: "change", quarter: st.quarter, plan_id: st.id, leader_id: st.leader_id, person_id: st.leader_id, data: { key, goal, remove: Boolean(v.remove), reason: String(v.reason).trim().slice(0, 600) } });
      toast("Change requested. Your manager approves it; the approved plan stays for comparison."); }
    if (f.kind === "report") {
      const goals = {}; reportGoals(st).forEach((g) => { const stt = v["s_" + g.key] || "", act = v["a_" + g.key] === "" || v["a_" + g.key] == null ? null : Number(v["a_" + g.key]);
        if (stt || act != null || String(v["n_" + g.key] || "").trim()) goals[g.key] = { status: stt, actual: act, note: String(v["n_" + g.key] || "").slice(0, 400) }; });
      const data = { month: f.month, goals }; ["achieved", "pending", "initiatives", "clients", "ai", "team", "blockers", "delays", "next"].forEach((k) => { data[k] = String(v[k] || "").trim().slice(0, 2000); });
      await add({ kind: "report", quarter: st.quarter, plan_id: st.id, leader_id: st.leader_id, person_id: st.leader_id, data });
      S.lForm = null; await runEval(stateOf(st.plan), f.month, true); toast(`Month ${f.month} report saved. GARUD compared it with the plan and its records; questions are below.`); return; }
    if (f.kind === "progress") {
      const byPlan = new Map(); f.goals.forEach(({ st: s2, g }) => { const stt = v["s_" + g.key] || "", act = v["a_" + g.key];
        if (!stt && (act === "" || act == null) && !String(v["n_" + g.key] || "").trim()) return; const o = byPlan.get(s2.id) || { s2, goals: {} }; o.goals[g.key] = { status: stt, actual: act === "" || act == null ? null : Number(act), note: String(v["n_" + g.key] || "").slice(0, 400), evidence: /^https?:\/\//.test(v["e_" + g.key] || "") ? v["e_" + g.key] : "" }; byPlan.set(s2.id, o); });
      if (!byPlan.size) { toast("Nothing changed. Set a status or an actual first."); return; }
      for (const { s2, goals } of byPlan.values()) await add({ kind: "progress", quarter: s2.quarter, plan_id: s2.id, leader_id: s2.leader_id, person_id: me().id, data: { month: f.month, goals } });
      toast("Progress saved."); }
    if (f.kind === "answer") {
      if (!String(v.text || "").trim()) { toast("Write your answer first."); return; }
      await add({ kind: "answer", quarter: st.quarter, plan_id: st.id, leader_id: st.leader_id, person_id: me().id, data: { question_id: f.q, text: String(v.text).trim().slice(0, 2000), evidence: /^https?:\/\//.test(v.evidence || "") ? v.evidence : "" } });
      toast("Answer saved."); }
    if (f.kind === "final") {
      const sc = Number(v.score); if (!Number.isFinite(sc) || sc < 0 || sc > 100) { toast("Enter a score from 0 to 100."); return; }
      if (!String(v.note || "").trim()) { toast("Say why, in a line. It is kept with the score."); return; }
      await add({ kind: "final", quarter: st.quarter, plan_id: st.id, leader_id: st.leader_id, person_id: f.person, data: { score: Math.round(sc), suggested: f.suggested, note: String(v.note).trim().slice(0, 600) } });
      toast(AC().isHr ? "Official score saved. It now counts in People performance." : "Final score saved. HR makes it official."); }
    S.lForm = null;
  }
  // The evaluation agent: for each person this user may evaluate, compare the plan, the report and GARUD's records, ask about the gaps, and write a summary.
  async function runEval(st, month, quiet) {
    const ac = AC(), m = me(), c = ctx(), t = today(), mm = month || Math.max(...Object.keys(st.reports).map(Number), 1);
    const subjects = [...new Set(st.goals.map((g) => (g.level === "individual" ? g.owner_id : st.leader_id)))];
    let asked = 0, evals = 0;
    for (const pid of subjects) {
      const canQ = ac.canAdd({ kind: "question", person_id: pid, leader_id: st.leader_id }), canE = ac.canAdd({ kind: "evaluation", person_id: pid, leader_id: st.leader_id });
      if (!canQ && !canE) continue;
      const cur = stateOf(st.plan), facts = LC.evalFacts(cur, pid, mm, c, t, S.people || []);
      let ai = null;
      if (S.aiOn && api.kind !== "demo") { try { ai = await api.fn("qc", { step: "lead", facts }); } catch (e) { if (!quiet) toast("GARUD Intelligence could not evaluate (" + e.message + "). The rules ran instead."); } }
      if (canQ) { const rq = LC.newQuestions(cur, LC.questionsFor(cur, mm, c, t).filter((x) => x.to === pid));
        const extra = ai ? ai.questions.filter((x) => !rq.some((r) => r.goal === x.goal) && !cur.questions.some((o) => o.type === "ai" && o.goal === x.goal && o.person_id === pid && Number(o.month) === mm)).map((x) => ({ goal: x.goal, to: pid, type: "ai", month: mm, text: x.text, why: "Asked by GARUD Intelligence after reading the report.", by_ai: true })) : [];
        for (const x of rq.concat(extra).slice(0, 8)) { const g = cur.goals.find((y) => y.key === x.goal) || {};
          await add({ kind: "question", quarter: cur.quarter, plan_id: cur.id, leader_id: cur.leader_id, person_id: pid, data: { goal: x.goal, goalTitle: g.title || "", type: x.type, month: mm, text: x.text, why: x.why, by_ai: Boolean(x.by_ai) } }); asked++; } }
      if (canE) { const sc = pid === cur.leader_id ? LC.leaderScore(cur, c, t) : LC.personScore((S.people || []).find((p) => p.id === pid), cur.quarter, states(cur.quarter), c, t);
        const sum = ai ? { summary: ai.summary, strengths: ai.strengths, gaps: ai.gaps } : LC.ruleSummary(facts);
        await add({ kind: "evaluation", quarter: cur.quarter, plan_id: cur.id, leader_id: cur.leader_id, person_id: pid, data: Object.assign({ month: mm, score: sc.score }, sum, { rules: !ai }) }); evals++; }
    }
    if (!quiet) toast(`${evals} evaluation${evals === 1 ? "" : "s"} written, ${asked} new question${asked === 1 ? "" : "s"} asked.${subjects.includes(m.id) ? " Your own evaluation is written when your manager runs it." : ""}`);
  }

  /* ---------- People performance: the HR view of a person's quarters ---------- */
  function peopleCard(p) {
    if (!S.lead || !S.lead.length) return "";
    const c = ctx(), t = today(), qs = [...new Set(vis().filter((e) => e.kind === "goal" && e.person_id === p.id || e.kind === "plan" && e.leader_id === p.id).map((e) => e.quarter))].sort().reverse().slice(0, 4);
    if (!qs.length) return "";
    return `<div class="card"><div class="row"><h2>Quarterly plans</h2><a href="#lead" class="small">Open Leadership</a></div><div class="scroll"><table class="ptable"><thead><tr><th>Quarter</th><th>Goals</th><th>Progress</th><th>Recommended score</th><th>Final score</th><th>Questions answered</th></tr></thead><tbody>
      ${qs.map((q) => { const sts = vis().filter((e) => e.kind === "plan" && e.quarter === q).map(stateOf).concat(goalPlansFor(p.id, q)).filter((st, i, a) => a.findIndex((x) => x.id === st.id) === i);
        const lead = sts.find((st) => st.leader_id === p.id), s = lead && lead.status === "approved" ? LC.leaderScore(lead, c, t) : LC.personScore(p, q, sts, c, t), fin = finalOf(p.id, q);
        const qq = sts.flatMap((st) => st.questions.filter((x) => x.person_id === p.id));
        return `<tr><td>${lead ? `<a href="#lead?plan=${esc(lead.id)}">${esc(LC.quarterName(q))}</a>` : esc(LC.quarterName(q))}</td><td class="mono">${s.results.filter((r) => r.achievement === 100).length}/${s.results.length}</td><td>${bar(avgOf(s.results.map((r) => r.achievement)))}</td>
          <td class="mono">${s.score ?? "—"}</td><td>${fin ? `<b class="mono">${esc(String(fin.score))}</b> ${fin.official ? pill("official", "good") : pill("waiting for HR", "warn")}` : "—"}</td><td class="mono">${qq.filter((x) => x.answers.length).length}/${qq.length}</td></tr>`; }).join("")}</tbody></table></div>
      <p class="small muted">The official quarterly score is one signal in this person's score above (Ownership), next to their work, QC, delivery, client impact and manager feedback.</p></div>`;
  }

  /* ---------- events ---------- */
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-act]"); if (!b || !/^ld/.test(b.dataset.act)) return;
    const a = b.dataset.act, id = b.dataset.id, plan = () => stateOf(vis().find((e) => e.id === (b.dataset.plan || id)));
    if (a === "ldTab") { S.lq.tab = id; S.lForm = null; render(); return; }
    if (a === "ldCancel") { S.lForm = null; render(); return; }
    if (a === "ldTemplate") { templateXlsx(); return; }
    if (a === "ldImportCancel") { S.lImport = null; render(); return; }
    if (a === "ldImportGo") { if (S.lBusy) return; S.lBusy = true; b.disabled = true; return guard(async () => { try { await importGo(); } finally { S.lBusy = false; } }); }
    if (a === "ldSave") { b.disabled = true; return guard(save); }
    if ((a === "ldNewPlan" || a === "ldCopyPlan") && S.lBusy) return;
    if (a === "ldNewPlan" || a === "ldCopyPlan") { S.lBusy = true; b.disabled = true; }
    if (a === "ldNewPlan") return guard(async () => { S.lBusy = false; const m = me(); await add({ kind: "plan", quarter: Q(), leader_id: m.id, person_id: m.id, data: { title: `${LC.quarterName(Q())} plan: ${m.department || m.name}` } }); toast("Plan started. Add your goals, then submit it for approval."); });
    if (a === "ldCopyPlan") return guard(async () => { S.lBusy = false; const m = me(), old = stateOf(vis().find((e) => e.id === id)), ac0 = AC();
      const gone = old.goals.filter((g) => (g.owner_id !== m.id && !ac0.manages(g.owner_id)) || (g.level === "org" && !ac0.all));
      if (gone.length) toast(`${gone.length} goal${gone.length === 1 ? " was" : "s were"} left out: the owner no longer reports to you, or it is an organisation goal.`);
      old.goals = old.goals.filter((g) => !gone.includes(g));
      const p = await add({ kind: "plan", quarter: Q(), leader_id: m.id, person_id: m.id, data: { title: `${LC.quarterName(Q())} plan: ${m.department || m.name}` } });
      const [y, qn] = [Q().slice(0, 4), Number(Q().slice(-1))];
      for (const g of old.goals) { const dl = g.deadline ? LC.endOf(Q()) : ""; await add({ kind: "goal", quarter: Q(), plan_id: p.id, leader_id: m.id, person_id: g.owner_id, data: Object.assign({}, g, { key: "g" + Math.random().toString(36).slice(2, 9), deadline: dl, changed: undefined, changeReason: undefined, at: undefined, by: undefined }) }); }
      toast(`Copied ${old.goals.length} goals from last quarter. Check the targets and deadlines, then submit.`); void y; void qn; });
    if (a === "ldGoalForm") { const m = me(); S.lForm = { kind: "goal", plan: id, values: { level: "team", category: "objective", owner_id: m.id, metric: "none", deadline: LC.endOf(plan().quarter) } }; render(); return; }
    if (a === "ldGoalEdit") { const g = plan().goals.find((x) => x.key === b.dataset.key); S.lForm = { kind: "goal", plan: id, key: g.key, values: Object.assign({}, g) }; render(); return; }
    if (a === "ldGoalRemove") return guard(async () => { const st = plan(), g = st.goals.find((x) => x.key === b.dataset.key);
      await add({ kind: "goal", quarter: st.quarter, plan_id: st.id, leader_id: st.leader_id, person_id: g.owner_id, data: Object.assign({}, g, { removed: true }) }); toast("Goal removed from the draft."); });
    if (a === "ldSubmit") return guard(async () => { const st = plan(); const bad = st.goals.filter((g) => !g.owner_id || !g.deadline || (!g.target && !g.kpi));
      if (bad.length) { toast(`${bad.length} goal${bad.length === 1 ? " needs" : "s need"} an owner, a deadline and a target or KPI.`); return; }
      await add({ kind: "submit", quarter: st.quarter, plan_id: st.id, leader_id: st.leader_id, person_id: st.leader_id, data: { goals: st.goals.length } }); toast("Submitted. Your manager approves it."); });
    if (a === "ldApprove") return guard(async () => { const st = plan(); await add({ kind: "approve", quarter: st.quarter, plan_id: st.id, leader_id: st.leader_id, person_id: st.leader_id, data: { goals: st.goals.length, submit_id: st.submitId } }); toast("Plan approved. It is kept as the record to compare against."); });
    if (a === "ldReturn") return guard(async () => { const st = plan(), note = (prompt("What should the leader change before you approve?") || "").trim(); if (!note) { toast("Say what to change, so the leader knows."); return; }
      await add({ kind: "approve", quarter: st.quarter, plan_id: st.id, leader_id: st.leader_id, person_id: st.leader_id, data: { submit_id: st.submitId, rejected: true, note: note.slice(0, 600) } }); toast("Sent back to the leader with your note."); });
    if (a === "ldReportForm") { const st = plan(), mm = Number(b.dataset.m), v = {};
      void st;
      S.lForm = { kind: "report", plan: id, month: mm, values: v }; render(); return; }
    if (a === "ldChangeForm") { const st = plan(); S.lForm = { kind: "change", plan: id, values: { key: (st.goals[0] || {}).key } }; render(); return; }
    if (a === "ldChangeOk" || a === "ldChangeNo") return guard(async () => { const st = plan(); const note = a === "ldChangeNo" ? (prompt("Why is the change rejected?") || "").trim() : "";
      if (a === "ldChangeNo" && !note) { toast("Say why, so the leader knows."); return; }
      await add({ kind: "change_ok", quarter: st.quarter, plan_id: st.id, leader_id: st.leader_id, person_id: st.leader_id, data: { change_id: id, rejected: a === "ldChangeNo", note } }); toast(a === "ldChangeNo" ? "Change rejected." : "Change approved."); });
    if (a === "ldEval") { b.disabled = true; b.textContent = "Evaluating…"; return guard(() => runEval(plan())); }
    if (a === "ldAnswer") { S.lForm = { kind: "answer", plan: b.dataset.plan, q: id, values: {} }; render(); return; }
    if (a === "ldProgress") { const m = me(), q = Q(), mi = mIdx(q), c = ctx(), t = today();
      const sts = plansOf(q).map(stateOf).concat(goalPlansFor(m.id, q)).filter((st, i, arr) => arr.findIndex((x) => x.id === st.id) === i && st.status === "approved");
      const goals = sts.flatMap((st) => st.goals.filter((g) => g.owner_id === m.id).map((g) => ({ st, g }))), v = {};
      void goals;
      S.lForm = { kind: "progress", month: mi, goals, values: v }; void c; void t; render(); return; }
    if (a === "ldFinal") { const mgr = b.dataset.manager || ""; S.lForm = { kind: "final", plan: id, person: b.dataset.person, suggested: b.dataset.score === "" ? null : Number(b.dataset.score), manager: mgr === "" ? null : Number(mgr), values: { score: mgr !== "" ? mgr : b.dataset.score } }; render(); return; }
  });
  document.addEventListener("change", (ev) => { const t = ev.target;
    if (t.id === "ldImportFile" && t.files && t.files[0]) { const fl = t.files[0]; t.value = ""; readPlanFile(fl, t.dataset.id || "").catch((e) => toast("Could not read the file: " + e.message)); return; }
    if (t.id === "ldImportSheet" && S.lImport) { parseSheet(t.value); render(); return; }
    if (t.id === "ldQuarter") { S.lq.quarter = t.value; S.lForm = null; S.lImport = null; renderSoon(); return; }
    if (t.id === "ldViewAs") { S.viewAs = t.value; S.lForm = null; S.lq.tab = ""; if (/^#lead\?/.test(location.hash)) location.hash = "#lead"; renderSoon(); return; }
    if (t.dataset && t.dataset.lf && S.lForm) S.lForm.values[t.dataset.lf] = t.type === "checkbox" ? t.checked : t.value; });
  document.addEventListener("input", (ev) => { const t = ev.target; if (t.dataset && t.dataset.lf && S.lForm && t.type !== "checkbox") S.lForm.values[t.dataset.lf] = t.value; });

  window.GarudLead = { peopleCard, states, runEval, visiblePlans };
})();
