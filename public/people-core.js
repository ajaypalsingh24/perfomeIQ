// GARUD People: the rules for Employee Performance & Contribution Intelligence. Pure functions only: no screen,
// no database. The screens (people.js), the local server's access checks and test/people.test.mjs all use this file.
//
// The score is out of 100 and is built from six parts. Each part is the average of the signals that have data:
// signals read from GARUD's own records (files, QC runs, deadlines, recovery plans, upsells, billing) and the
// manager's rating. A part with no data is left out and named as "needs manager input", never guessed. Every
// signal carries the records it came from, so a score can always be explained and checked.
// Fairness rules: counting more files earns nothing by itself; harder files weigh more; a file an approved person
// marked as delayed by someone else is left out; days on leave or before joining are not counted; a project's
// results outside the person's control are not held against them; corrections are separate, signed records.
(function (root) {
  "use strict";

  const TRACKS = { execution: "Execution team", am: "Account manager", lead: "Team leader or manager" };
  const DIMS = [["quality", "Quality of work"], ["delivery", "Productivity and timelines"], ["ownership", "Ownership and responsibility"],
    ["impact", "Client and project impact"], ["business", "Business contribution"], ["collab", "Collaboration and learning"]];
  const DIM_NAME = Object.fromEntries(DIMS);
  const DEFAULT_WEIGHTS = {
    execution: { quality: 30, delivery: 25, ownership: 15, impact: 10, business: 5, collab: 15 },
    am: { quality: 15, delivery: 15, ownership: 15, impact: 25, business: 20, collab: 10 },
    lead: { quality: 20, delivery: 20, ownership: 10, impact: 20, business: 10, collab: 20 } };
  const DEFAULT_BANDS = [[90, "Outstanding"], [75, "Good"], [60, "Needs Improvement"], [50, "Underperforming"], [0, "Critical Review Required"]];
  const DEFAULTS = { weights: DEFAULT_WEIGHTS, bands: DEFAULT_BANDS, flagBelow: 50, minItems: 3, declineBy: 8, upsellTarget: 40000, billGrace: 2, overrides: [] };
  // How much one file weighs. A technical audit is more work than a Reddit comment.
  const COMPLEXITY = [[/technical|audit/i, 3], [/strateg|keyword research|competitor|report|rca|root cause/i, 2], [/backlink|link building|guest/i, 1.5],
    [/reddit|quora|comment|bookmark|social/i, 0.5]];
  const complexity = (name) => { const hit = COMPLEXITY.find(([re]) => re.test(String(name || ""))); return hit ? hit[1] : 1; };
  const RATING = { 1: 20, 2: 40, 3: 60, 4: 80, 5: 100 };
  // The kinds of record, what they are called on screen, and who may write each one.
  const KINDS = { feedback: "Monthly feedback", review: "Performance review", self: "Self-assessment", comment: "Employee comment", hr_note: "HR observation",
    rating: "Manager rating", initiative: "Achievement or initiative", exclude: "Left out of the score", adjust: "Score correction", pip: "Improvement plan",
    outcome: "Review outcome", ai_draft: "AI draft summary", approval: "HR approval" };
  const MANAGER_KINDS = ["feedback", "review", "rating", "initiative", "exclude", "adjust", "pip", "outcome", "ai_draft"];
  const SELF_KINDS = ["self", "comment", "initiative"];

  /* ---------- dates and periods ---------- */
  const DAY = 864e5;
  const d10 = (x) => String(x || "").slice(0, 10);
  const days = (a, b) => Math.round((Date.parse(d10(b)) - Date.parse(d10(a))) / DAY);
  const addDays = (d, n) => new Date(Date.parse(d10(d)) + n * DAY).toISOString().slice(0, 10);
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  function periodOf(kind, date) { const y = d10(date).slice(0, 4), m = Number(d10(date).slice(5, 7));
    return kind === "year" ? y : kind === "quarter" ? `${y}-Q${Math.ceil(m / 3)}` : `${y}-${String(m).padStart(2, "0")}`; }
  const kindOf = (label) => (/^\d{4}$/.test(label) ? "year" : /Q\d$/.test(label) ? "quarter" : "month");
  function rangeOf(label) {
    const y = Number(label.slice(0, 4)), k = kindOf(label);
    const [m1, m2] = k === "year" ? [1, 12] : k === "quarter" ? [(Number(label.slice(-1)) - 1) * 3 + 1, Number(label.slice(-1)) * 3] : [Number(label.slice(5, 7)), Number(label.slice(5, 7))];
    return { from: `${y}-${String(m1).padStart(2, "0")}-01`, to: `${y}-${String(m2).padStart(2, "0")}-${String(lastDay(y, m2)).padStart(2, "0")}`, months: m2 - m1 + 1 };
  }
  function prevPeriod(label) {
    const k = kindOf(label), y = Number(label.slice(0, 4));
    if (k === "year") return String(y - 1);
    if (k === "quarter") { const q = Number(label.slice(-1)); return q === 1 ? `${y - 1}-Q4` : `${y}-Q${q - 1}`; }
    const m = Number(label.slice(5, 7)); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  }
  function lastPeriods(label, n) { const out = [label]; while (out.length < n) out.unshift(prevPeriod(out[0])); return out; }
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function periodName(label) { const k = kindOf(label); if (k === "year") return label;
    if (k === "quarter") return `${label.slice(-2)} ${label.slice(0, 4)}`; return `${MON[Number(label.slice(5, 7)) - 1]} ${label.slice(0, 4)}`; }
  const fmtDay = (d) => `${Number(d10(d).slice(8, 10))} ${MON[Number(d10(d).slice(5, 7)) - 1]}`;
  const inWin = (d, w) => Boolean(d) && d10(d) >= w.from && d10(d) <= w.to;

  /* ---------- people ---------- */
  const norm = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
  const namesOf = (p) => new Set([p.name].concat(p.aliases || []).map(norm).filter(Boolean));
  const isNamed = (p, name) => Boolean(norm(name)) && namesOf(p).has(norm(name));
  // True when the person was meant to be working that day: joined, not left, not on leave.
  function availableOn(p, date) {
    const d = d10(date); if (!d) return true;
    if (p.joined_on && d < d10(p.joined_on)) return false;
    if (p.left_on && d > d10(p.left_on)) return false;
    return !(Array.isArray(p.leave) ? p.leave : []).some((l) => l && l.from && d >= d10(l.from) && d <= d10(l.to || l.from));
  }
  function availability(p, w, today) {
    const end = w.to < today ? w.to : today; if (end < w.from) return { days: 0, of: 0, share: 0 };
    let n = 0, of = 0; for (let d = w.from; d <= end; d = addDays(d, 1)) { const wd = new Date(d + "T00:00:00Z").getUTCDay(); if (wd === 0 || wd === 6) continue; of++; if (availableOn(p, d)) n++; }
    return { days: n, of, share: of ? n / of : 0 };
  }
  // Who can see and write what. The same rules as the database (supabase/migrations/2026-12-17-people.sql).
  // An account matches its record while the record is active and the person has not left.
  const current = (p, today) => Boolean(p) && p.active !== false && (!p.left_on || !today || d10(p.left_on) >= d10(today));
  function access(me, people, today) {
    const byId = new Map((people || []).map((p) => [p.id, p]));
    const role = current(me, today) ? me.access || "employee" : "";
    const tree = new Set();
    if (me) { const q = [me.id]; while (q.length) { const id = q.shift(); (people || []).forEach((p) => { if (p.manager_id === id && !tree.has(p.id) && p.id !== me.id) { tree.add(p.id); q.push(p.id); } }); } }
    const all = role === "hr" || role === "leadership";
    const manages = (id) => Boolean(me) && id !== me.id && tree.has(id);
    return {
      me, role, all, manages, isHr: role === "hr",
      seesPerson: (p) => Boolean(me && role) && (p.id === me.id || all || manages(p.id)),
      seesEntry: (e) => Boolean(me && role) && (all || (manages(e.person_id) && e.kind !== "hr_note")
        || (e.person_id === me.id && e.employee_can_see !== false && e.kind !== "hr_note" && e.kind !== "ai_draft") || (e.author_id === me.id && e.kind !== "hr_note")),
      // For oneself only a self-assessment, a comment or an achievement: nobody rates, corrects or excludes their own work.
      canAdd: (e) => Boolean(me && role) && (e.person_id === me.id ? SELF_KINDS.includes(e.kind)
        : (role === "hr" && e.kind !== "self" && e.kind !== "comment") || ((role === "leadership" || manages(e.person_id)) && MANAGER_KINDS.includes(e.kind))),
      // What the database does to a record before saving it (the trigger in the migration), for the local server.
      stamp: (e) => { const o = Object.assign({}, e, { data: Object.assign({}, e.data || {}) });
        if (o.kind === "hr_note" || o.kind === "ai_draft") o.employee_can_see = false;
        if (role !== "hr") { delete o.data.official_by_hr; delete o.data.approves; delete o.data.review_id; if (o.kind === "review") o.employee_can_see = false; }
        else if (o.kind !== "review") { delete o.data.official_by_hr; delete o.data.approves; }
        return o; },
      canEditPeople: role === "hr", canEditSettings: role === "hr", byId,
    };
  }

  /* ---------- settings ---------- */
  function settingsOf(s) {
    const o = Object.assign({}, DEFAULTS, s || {});
    o.weights = Object.fromEntries(Object.keys(TRACKS).map((t) => [t, Object.assign({}, DEFAULT_WEIGHTS[t], (s && s.weights && s.weights[t]) || {})]));
    o.bands = Array.isArray(o.bands) && o.bands.length ? o.bands.map(([n, l]) => [Number(n), String(l)]).sort((a, b) => b[0] - a[0]) : DEFAULT_BANDS;
    if (!o.bands.some((b) => b[0] <= 0)) o.bands.push([0, o.bands[o.bands.length - 1][1]]);
    o.overrides = Array.isArray(o.overrides) ? o.overrides : [];
    ["flagBelow", "minItems", "declineBy", "upsellTarget", "billGrace"].forEach((k) => { const v = Number(o[k]); o[k] = Number.isFinite(v) && v >= 0 ? v : DEFAULTS[k]; });
    o.minItems = Math.max(1, Math.round(o.minItems));
    return o;
  }
  // A department or designation can have its own weights; the most specific match wins.
  function weightsFor(p, s) {
    const m = (o) => (!o.department || norm(o.department) === norm(p.department)) && (!o.designation || norm(o.designation) === norm(p.designation)) && (!o.track || o.track === p.track);
    const hit = s.overrides.filter((o) => o && o.weights && (o.department || o.designation) && m(o)).sort((a, b) => (b.department ? 1 : 0) + (b.designation ? 1 : 0) - (a.department ? 1 : 0) - (a.designation ? 1 : 0))[0];
    return { weights: Object.assign({}, s.weights[p.track] || s.weights.execution, hit ? hit.weights : {}), from: hit ? [hit.department, hit.designation].filter(Boolean).join(", ") : "" };
  }
  const bandOf = (score, s) => (score == null ? "Not enough data" : (s.bands.find(([n]) => score >= n) || s.bands[s.bands.length - 1])[1]);

  /* ---------- the signals ---------- */
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
  const sig = (key, label, score, detail, ev, src) => ({ key, label, score: score == null ? null : clamp(score), detail, ev: (ev || []).slice(0, 8), src: src || "auto" });
  const few = (key, label, n, min, what) => sig(key, label, null, `Only ${n} ${what} in this period; ${min} are needed to score this fairly.`, [], "auto");

  // Each file the person owned in the period, with its QC rounds and when it was handed in.
  const TAKEN = new WeakMap();
  // The QC rounds of one file: its linked run and earlier or later runs of the same name, but never a run linked to another file.
  function roundsOf(it, ctx) {
    const runs = ctx.runs || [], linked = runs.find((r) => r.id === it.run_id); if (!linked) return [];
    const items = ctx.items || []; let taken = TAKEN.get(items);
    if (!taken) { taken = new Set(items.map((x) => x.run_id).filter(Boolean)); TAKEN.set(items, taken); }
    return runs.filter((r) => r.client === linked.client && norm(r.name) === norm(linked.name) && (r.id === linked.id || !taken.has(r.id))).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }
  function filesOf(p, ctx, w, excluded) {
    const out = [];
    (ctx.items || []).forEach((it) => {
      if (!isNamed(p, it.owner) || !inWin(it.due, w) || it.due > ctx.today && !(it.status === "sent" || it.run_id)) return;
      if (excluded.has(it.id)) return;
      const rounds = roundsOf(it, ctx);
      const submitted = rounds.length ? d10(rounds[0].date) : it.status === "sent" ? d10(it.sent_at) : "";
      const late = submitted ? submitted > d10(it.due) : d10(it.due) < ctx.today;
      // A file due while on leave counts only if it was handed in on time anyway.
      if (!availableOn(p, it.due) && (late || !submitted)) return;
      const first = rounds[0], cnt = { Critical: 0, Major: 0, Minor: 0 };
      if (first) Object.entries(first.fails || {}).forEach(([code, n]) => { if (code[0] === "_") return; const s = ctx.sev ? ctx.sev(code) : "Major"; if (cnt[s] != null) cnt[s] += Number(n) || 0; });
      out.push({ it, w: complexity(it.group || it.name), rounds, submitted, late, first, cnt, codes: first ? Object.keys(first.fails || {}).filter((k) => k[0] !== "_" && Number(first.fails[k]) > 0) : [] });
    });
    return out;
  }
  const fileEv = (f, text) => ({ text: `${f.it.client}: ${f.it.name}, ${text}`, to: "board" });

  function qualitySignals(p, files, s) {
    const out = [], checked = files.filter((f) => f.first);
    if (checked.length < s.minItems) return [few("firstPass", "Passed QC the first time", checked.length, s.minItems, "files went through QC")];
    const clean = checked.filter((f) => !f.cnt.Critical && !f.cnt.Major), wsum = checked.reduce((a, f) => a + f.w, 0);
    out.push(sig("firstPass", "Passed QC the first time", pct(clean.length, checked.length), `${clean.length} of ${checked.length} files had no critical or major problem in their first QC.`,
      checked.filter((f) => f.cnt.Critical || f.cnt.Major).map((f) => fileEv(f, `${f.cnt.Critical} critical and ${f.cnt.Major} major in the first QC`))));
    const pen = checked.reduce((a, f) => a + f.w * Math.min(100, f.cnt.Critical * 25 + f.cnt.Major * 10 + f.cnt.Minor * 3), 0) / wsum;
    out.push(sig("severity", "Problems found, by how serious", 100 - pen, `Each file starts at 100: a critical problem costs 25, a major 10, a minor 3. Harder files count for more. Average ${Math.round(100 - pen)}.`,
      checked.filter((f) => f.cnt.Critical + f.cnt.Major + f.cnt.Minor).sort((a, b) => (b.cnt.Critical * 25 + b.cnt.Major * 10) - (a.cnt.Critical * 25 + a.cnt.Major * 10)).map((f) => fileEv(f, `${f.cnt.Critical} critical, ${f.cnt.Major} major, ${f.cnt.Minor} minor`))));
    const extra = checked.reduce((a, f) => a + Math.max(0, f.rounds.length - 1), 0) / checked.length;
    out.push(sig("revisions", "Revisions needed", 100 - extra * 25, `${extra ? extra.toFixed(1) : "No"} extra QC round${extra === 1 ? "" : "s"} per file on average; each extra round costs 25.`,
      checked.filter((f) => f.rounds.length > 1).map((f) => fileEv(f, `${f.rounds.length} QC rounds`))));
    return out;
  }
  // A check that fails in three or more of the person's files is a habit, not a slip.
  // Only critical and major problems count, and only when they show up in at least 3 files and a third of the files checked.
  function recurring(files, ctx) {
    const by = {}, checked = files.filter((f) => f.first).length;
    files.forEach((f) => f.codes.forEach((c) => { const s = ctx.sev ? ctx.sev(c) : "Major"; if (s === "Critical" || s === "Major") (by[c] = by[c] || []).push(f); }));
    return Object.entries(by).filter(([, fs]) => fs.length >= 3 && fs.length >= checked / 3).map(([code, fs]) => ({ code, name: (ctx.checkName && ctx.checkName(code)) || code, files: fs }));
  }
  function deliverySignals(p, files, s) {
    const due = files.filter((f) => f.submitted || f.late);
    if (due.length < s.minItems) return [few("onTime", "Handed in by the deadline", due.length, s.minItems, "files were due")];
    const ws = due.reduce((a, f) => a + f.w, 0), ok = due.filter((f) => !f.late);
    return [sig("onTime", "Handed in by the deadline", (ok.reduce((a, f) => a + f.w, 0) / ws) * 100,
      `${ok.length} of ${due.length} files reached QC by their due date (harder files weigh more). Sign-off and sending time after that is not counted against the maker.`,
      due.filter((f) => f.late).map((f) => fileEv(f, f.submitted ? `due ${fmtDay(f.it.due)}, handed in ${fmtDay(f.submitted)}` : `due ${fmtDay(f.it.due)}, not handed in yet`)))];
  }
  function finishSignal(files, s) {
    const due = files.filter((f) => d10(f.it.due) < files.today || f.submitted);
    if (due.length < s.minItems) return null;
    const done = due.filter((f) => f.submitted);
    return sig("finished", "Assigned work finished", pct(done.length, due.length), `${done.length} of ${due.length} files that were due have been handed in.`,
      due.filter((f) => !f.submitted).map((f) => fileEv(f, `due ${fmtDay(f.it.due)}, not handed in`)));
  }
  function cleanSentSignal(list, s, label, who) {
    const sent = list.filter((x) => x.it.status === "sent");
    if (sent.length < s.minItems) return null;
    const ok = sent.filter((x) => { const last = x.rounds[x.rounds.length - 1]; return last && last.cleared; });
    return sig("cleanSent", label, pct(ok.length, sent.length), `${ok.length} of ${sent.length} files ${who} went to the client only after QC cleared them.`,
      sent.filter((x) => !ok.includes(x)).map((x) => fileEv(x, x.rounds.length ? "sent before QC was cleared" : "sent with no QC run")));
  }
  // Recovery actions this person owns, done by their due date.
  function actionSignal(p, ctx, w, s) {
    const acts = []; (ctx.recoveries || []).forEach((r) => (r.actions || []).forEach((a) => { if (isNamed(p, a.owner) && inWin(a.due, w) && (a.done || a.due < ctx.today) && (a.done || availableOn(p, a.due))) acts.push({ r, a }); }));
    if (!acts.length) return null;
    const ok = acts.filter(({ a }) => a.done && (!a.done_at || d10(a.done_at) <= d10(a.due)));
    return sig("actions", "Recovery actions done on time", pct(ok.length, acts.length), `${ok.length} of ${acts.length} recovery actions they owned were done by the due date.`,
      acts.filter((x) => !ok.includes(x)).map(({ r, a }) => ({ text: `${r.client}: ${a.text} (due ${fmtDay(a.due)}${a.done ? ", done late" : ", not done"})`, to: "risk" })));
  }
  // Upsells: an opportunity is credited once to whoever raised it and once to the client's account manager.
  const wonAt = (o) => { const h = (o.history || []).find((x) => x.to === "won"); return h ? d10(h.at) : o.stage === "won" || o.stage === "converted" ? d10(o.at) : ""; };
  const lostAt = (o) => { const h = (o.history || []).find((x) => x.to === "lost"); return h ? d10(h.at) : ""; };
  function upsellOf(p, ctx, w, asAm) {
    const mine = new Map(); let n = 0;
    (ctx.opps || []).forEach((o) => {
      const raised = isNamed(p, o.by) || isNamed(p, ((o.history || [])[0] || {}).by), am = asAm && (ctx.clients || []).some((c) => c.name === o.client && isNamed(p, c.am));
      if (raised || am) mine.set(o.id || o.key || `${o.client}|${o.service}|${n++}`, Object.assign({ role: am ? "am" : "raised" }, o));
    });
    const list = [...mine.values()];
    return { won: list.filter((o) => inWin(wonAt(o), w)), lost: list.filter((o) => inWin(lostAt(o), w)), raised: list.filter((o) => inWin(o.at, w)) };
  }
  const oppEv = (o) => ({ text: `${o.client}: ${o.service}${o.value ? `, ₹${Math.round(o.value).toLocaleString("en-IN")} a month` : ""} (${o.stage})`, to: "upsell" });
  function amSignals(p, ctx, w, s, excluded) {
    const mine = (ctx.clients || []).filter((c) => isNamed(p, c.am)), names = new Set(mine.map((c) => c.name));
    const sig_ = { quality: [], delivery: [], ownership: [], impact: [], business: [] };
    if (!mine.length) return { sig: sig_, clients: 0 };
    // Files of their clients: what they coordinate, not what they wrote.
    const team = []; (ctx.items || []).forEach((it) => { if (!names.has(it.client) || !inWin(it.due, w) || excluded.has(it.id)) return;
      const rounds = roundsOf(it, ctx);
      team.push({ it, rounds, submitted: rounds.length ? d10(rounds[0].date) : "" }); });
    const cs = cleanSentSignal(team, s, "Files sent only after QC cleared them", "for their clients"); if (cs) sig_.quality.push(cs);
    const sent = team.filter((x) => x.it.status === "sent" && x.it.sent_at && availableOn(p, x.it.sent_at));
    if (sent.length >= s.minItems) {
      // Sending is the account manager's step. QC and sign-off get 2 days after the due date, or after the maker handed it in if that was later.
      const ok = sent.filter((x) => d10(x.it.sent_at) <= addDays(x.submitted && x.submitted > d10(x.it.due) ? x.submitted : d10(x.it.due), 2));
      sig_.delivery.push(sig("sentOnTime", "Files sent to the client on time", pct(ok.length, sent.length), `${ok.length} of ${sent.length} files were sent within 2 days of the due date (or of the maker handing in, when the maker was late).`,
        sent.filter((x) => !ok.includes(x)).map((x) => fileEv(x, `due ${fmtDay(x.it.due)}, sent ${fmtDay(x.it.sent_at)}`))));
    }
    const inv = (ctx.invoices || []).filter((v) => names.has(v.client) && inWin(v.ready_at, w) && (v.raised_at || days(v.ready_at, ctx.today) > s.billGrace) && availableOn(p, v.ready_at));
    if (inv.length) { const ok = inv.filter((v) => v.raised_at && days(v.ready_at, v.raised_at) <= s.billGrace);
      sig_.delivery.push(sig("billing", "Billing raised on time", pct(ok.length, inv.length), `${ok.length} of ${inv.length} billing lines were raised within ${s.billGrace} days of being ready.`,
        inv.filter((v) => !ok.includes(v)).map((v) => ({ text: `${v.client}: ${v.line}, ready ${fmtDay(v.ready_at)}${v.raised_at ? `, raised ${fmtDay(v.raised_at)}` : ", not raised"}`, to: "billing" })))); }
    if (w.to >= ctx.today) { const risky = mine.filter((c) => c.band === "High Risk" || c.band === "Critical");
      if (risky.length) { const withPlan = risky.filter((c) => (ctx.recoveries || []).some((r) => r.client === c.name && r.status !== "resolved"));
        sig_.ownership.push(sig("plans", "At-risk clients with a recovery plan", pct(withPlan.length, risky.length), `${withPlan.length} of ${risky.length} clients at High Risk or Critical have a recovery plan.`,
          risky.filter((c) => !withPlan.includes(c)).map((c) => ({ text: `${c.name}: ${c.band} (${c.score}), no recovery plan`, to: "risk" })))); } }
    const plans = (ctx.recoveries || []).filter((r) => names.has(r.client) && (inWin(r.resolved_at, w) || (inWin(r.at, w) && days(r.at, ctx.today) >= 30)));
    if (plans.length) { const ok = plans.filter((r) => r.status === "resolved");
      sig_.impact.push(sig("recovered", "Clients brought back from risk", pct(ok.length, plans.length), `${ok.length} of ${plans.length} recovery plans were resolved (plans younger than 30 days are not counted yet).`,
        plans.map((r) => ({ text: `${r.client}: ${r.title} (${r.status === "resolved" ? `resolved ${fmtDay(r.resolved_at)}` : "still open"})`, to: "risk" })))); }
    // The target shrinks with the days the person was away (leave, joining late).
    const up = upsellOf(p, ctx, w, true), months = w.months || 1, share = availability(p, w, ctx.today).share || 0, target = (s.upsellTarget / 3) * months * share;
    const value = up.won.reduce((a, o) => a + (Number(o.value) || 0), 0);
    // A quarter with client work in it always counts; a quiet month counts only if something was decided.
    if (target > 0 && ((months >= 3 && team.length) || up.won.length || up.lost.length)) sig_.business.push(sig("upsellValue", "New monthly revenue won from upsells", target ? (value / target) * 100 : 0,
      `₹${Math.round(value).toLocaleString("en-IN")} a month won against a target of ₹${Math.round(target).toLocaleString("en-IN")} for this period${share < 0.99 ? `, reduced for the ${Math.round((1 - share) * 100)}% of days they were away` : ""}. Each opportunity counts once.`, up.won.map(oppEv)));
    const decided = up.won.length + up.lost.length;
    if (decided >= 2) sig_.business.push(sig("conversion", "Proposals converted", pct(up.won.length, decided), `${up.won.length} of ${decided} decided opportunities were won.`, up.won.concat(up.lost).map(oppEv)));
    return { sig: sig_, clients: mine.length };
  }

  // Manager ratings in the period (a quarter averages its monthly ratings), one signal per part.
  function ratingSignals(p, entries, w, label) {
    // Ratings saved for this period or for any month or quarter inside it; a month view also takes the rating of its quarter or year.
    const rs = entries.filter((e) => e.person_id === p.id && e.kind === "rating" && e.period && (inside(e.period, w) || covers(e.period, w)));
    const out = {};
    DIMS.forEach(([k]) => { const xs = rs.filter((e) => e.author_id !== p.id && e.data && e.data.ratings && RATING[e.data.ratings[k]]);
      if (!xs.length) return; const avg = xs.reduce((a, e) => a + Number(e.data.ratings[k]), 0) / xs.length;
      out[k] = sig("rating", "Manager rating", RATING[Math.round(avg)] != null ? (avg / 5) * 100 : null,
        `${avg.toFixed(1)} of 5 from ${[...new Set(xs.map((e) => e.author_name || "the manager"))].join(", ")} (${xs.map((e) => fmtDay(e.created_at)).join(", ")}).${xs.some((e) => e.data.notes && e.data.notes[k]) ? " " + xs.map((e) => e.data.notes && e.data.notes[k]).filter(Boolean).join(" ") : ""}`,
        [], "manager"); });
    return out;
  }

  const inside = (label, w) => { try { const r = rangeOf(label); return r.from >= w.from && r.to <= w.to; } catch (e) { return false; } };
  const covers = (label, w) => { try { const r = rangeOf(label); return r.from <= w.from && r.to >= w.to; } catch (e) { return false; } };

  /* ---------- one person, one period ---------- */
  function score(p, label, ctx, memo) {
    memo = memo || new Map(); const key = p.id + "|" + label; if (memo.has(key)) return memo.get(key);
    memo.set(key, null); // a reporting loop reads as "no data" instead of running forever
    const s = settingsOf(ctx.settings), w = rangeOf(label), entries = ctx.entries || [], mineE = entries.filter((e) => e.person_id === p.id);
    const excluded = new Set(mineE.filter((e) => e.kind === "exclude" && e.author_id !== p.id && e.data && e.data.item_id).map((e) => e.data.item_id));
    const files = filesOf(p, ctx, w, excluded); files.today = ctx.today;
    const S = Object.fromEntries(DIMS.map(([k]) => [k, []])), add = (k, x) => { if (x) S[k].push(x); };
    const flags = [];
    // What everyone who makes files is measured on.
    const makes = p.track === "execution" || files.length >= s.minItems;
    if (makes) { qualitySignals(p, files, s).forEach((x) => add("quality", x)); deliverySignals(p, files, s).forEach((x) => add("delivery", x)); add("ownership", finishSignal(files, s)); }
    if (p.track === "execution") add("impact", cleanSentSignal(files, s, "Own files that reached the client clean", "they made"));
    add("ownership", actionSignal(p, ctx, w, s));
    // Leadership: the quarterly plan score, once HR has approved it, for each quarter inside this period.
    { const byQ = new Map(); (ctx.leadFinals || []).filter((f) => f.person_id === p.id && f.data && f.data.official && Number.isFinite(Number(f.data.score)) && f.quarter && inside(f.quarter, w))
        .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).forEach((f) => byQ.set(f.quarter, f));
      const fs = [...byQ.values()];
      if (fs.length) add("ownership", sig("quarterGoals", "Quarterly plan score (approved by HR)", fs.reduce((a, f) => a + Number(f.data.score), 0) / fs.length,
        fs.map((f) => `${f.quarter.slice(-2)} ${f.quarter.slice(0, 4)}: ${Math.round(Number(f.data.score))}`).join(", ") + ", from Leadership.", fs.map((f) => ({ text: `${f.quarter}: ${Math.round(Number(f.data.score))} (approved ${fmtDay(f.created_at)})`, to: "lead" })), "manager")); }
    let clients = 0;
    if (p.track === "am") { const a = amSignals(p, ctx, w, s, excluded); clients = a.clients; Object.entries(a.sig).forEach(([k, xs]) => xs.forEach((x) => add(k, x))); }
    else { const up = upsellOf(p, ctx, w, false); if (up.won.length) add("business", sig("upsellRaised", "Upsells they raised that were won", 100, `${up.won.length} opportunit${up.won.length === 1 ? "y" : "ies"} they raised became new business.`, up.won.map(oppEv))); }
    // A team leader is measured on the team's results and on growing the team.
    let team = [];
    if (p.track === "lead") {
      team = (ctx.people || []).filter((x) => x.manager_id === p.id && x.active !== false && x.id !== p.id);
      const res = team.map((x) => score(x, label, ctx, memo)).filter(Boolean);
      const avgDim = (k, label2) => { const xs = res.map((r) => ({ r, d: r.dims.find((d) => d.key === k) })).filter((x) => x.d && x.d.score != null);
        if (!xs.length) return null; return sig("team" + k, label2, xs.reduce((a, x) => a + x.d.score, 0) / xs.length, `Average of ${xs.length} team member${xs.length === 1 ? "" : "s"}: ${xs.map((x) => `${x.r.person.name} ${x.d.score}`).join(", ")}.`, xs.map((x) => ({ text: `${x.r.person.name}: ${x.d.score}`, to: "people?" + x.r.person.id }))); };
      add("quality", avgDim("quality", "Team quality")); add("delivery", avgDim("delivery", "Team delivery")); add("impact", avgDim("impact", "Team client impact")); add("business", avgDim("business", "Team business contribution"));
      if (team.length) { const given = team.filter((x) => entries.some((e) => e.person_id === x.id && e.author_id === p.id && (e.kind === "feedback" || e.kind === "review") && inWin(e.created_at, w)));
        add("ownership", sig("feedbackGiven", "Feedback given to the team", pct(given.length, team.length), `${given.length} of ${team.length} team members got written feedback from them in this period.`,
          team.filter((x) => !given.includes(x)).map((x) => ({ text: `${x.name}: no feedback yet`, to: "people?" + x.id })))); }
      const prev = prevPeriod(label), pairs = team.map((x) => ({ x, now: score(x, label, ctx, memo), was: score(x, prev, ctx, memo) })).filter((z) => z.now && z.was && z.now.score != null && z.was.score != null);
      if (pairs.length >= 2) { const up = pairs.filter((z) => z.now.score >= z.was.score + 3), steady = pairs.filter((z) => z.now.score >= 75 && z.now.score > z.was.score - 3);
        const good = new Set(up.concat(steady));
        add("collab", sig("teamGrowth", "Team members who improved or stayed strong", pct(good.size, pairs.length), `${good.size} of ${pairs.length} team members rose by 3 or more points since ${periodName(prev)}, or stayed at Good or above.`,
          pairs.map((z) => ({ text: `${z.x.name}: ${z.was.score} → ${z.now.score}`, to: "people?" + z.x.id })))); }
    }
    // Achievements and initiatives count when someone other than the person recorded them.
    const ini = mineE.filter((e) => e.kind === "initiative" && inWin(e.created_at, w) && e.author_id && e.author_id !== p.id);
    if (ini.length) add("collab", sig("initiatives", "Initiatives and learning confirmed by a manager", 70 + 10 * ini.length, `${ini.length} recorded by ${[...new Set(ini.map((e) => e.author_name))].join(", ")}.`, ini.map((e) => ({ text: String((e.data && e.data.text) || "Initiative").slice(0, 120), to: "people?" + p.id }))));
    // The manager's rating is one more signal in each part it covers.
    const rt = ratingSignals(p, entries, w, label); Object.entries(rt).forEach(([k, x]) => add(k, x));
    // Habits: the same check failing again and again is flagged for the manager, and costs quality points.
    const rec = makes ? recurring(files, ctx) : [];
    const { weights, from } = weightsFor(p, s);
    const dims = DIMS.map(([k, name]) => {
      const xs = S[k].filter((x) => x.score != null), missing = S[k].filter((x) => x.score == null);
      let v = xs.length ? xs.reduce((a, x) => a + x.score, 0) / xs.length : null;
      const adj = [];
      if (k === "quality" && v != null && rec.length) { const pts = -Math.min(20, rec.length * 5); adj.push({ pts, text: `Recurring problem${rec.length === 1 ? "" : "s"}: ${rec.map((r) => `“${r.name}” in ${r.files.length} files`).join("; ")}`, by: "GARUD", ev: rec.flatMap((r) => r.files.slice(0, 3).map((f) => fileEv(f, `failed ${r.name}`))) }); }
      // Corrections made for this period or a month or quarter inside it. Together they move a part by 30 points at most.
      let room = 30, down = 30;
      mineE.filter((e) => e.kind === "adjust" && e.period && inside(e.period, w) && e.author_id !== p.id && e.data && e.data.dim === k && Number(e.data.pts)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).forEach((e) => {
        const want = Math.max(-30, Math.min(30, Number(e.data.pts))), pts = want > 0 ? Math.min(want, room) : -Math.min(-want, down);
        if (want > 0) room -= pts; else down += pts;
        adj.push({ pts, text: String(e.data.reason || "Correction") + (pts !== want ? ` (capped: corrections move a part by 30 at most)` : ""), by: e.author_name, at: e.created_at }); });
      if (v != null) v = clamp(v + adj.reduce((a, x) => a + x.pts, 0));
      return { key: k, label: name, weight: Number(weights[k]) || 0, score: v, signals: xs.concat(missing), adj, needsInput: v == null };
    });
    const used = dims.filter((d) => d.score != null && d.weight > 0), total = dims.reduce((a, d) => a + d.weight, 0), have = used.reduce((a, d) => a + d.weight, 0);
    const av = availability(p, w, ctx.today);
    let sc = have && total && have / total >= 0.5 ? Math.round(used.reduce((a, d) => a + d.score * d.weight, 0) / have) : null;
    let why = sc == null ? (have ? `Only ${Math.round((have / total) * 100)}% of the score has data. A manager rating fills the rest.` : "No data yet for this period.") : "";
    if (av.of && av.share < 0.25 && w.from <= ctx.today) { why = `Available on only ${av.days} of ${av.of} working days (joining, leave or leaving), so no score is given.`; sc = null; }
    if (w.from > ctx.today) { sc = null; why = "This period has not started."; }
    if (sc != null && sc < s.flagBelow) flags.push({ key: "review", level: "crit", text: `Score ${sc} is below ${s.flagBelow}: HR and the manager should review. This starts a review, not any action.` });
    rec.forEach((r) => flags.push({ key: "recurring", level: "warn", text: `The check “${r.name}” failed in ${r.files.length} of their files this period.` }));
    const lateN = files.filter((f) => f.late).length; if (lateN >= 3) flags.push({ key: "deadlines", level: "warn", text: `${lateN} files handed in after the deadline.` });
    const out = { person: p, label, track: p.track, score: sc, band: bandOf(sc, s), why, coverage: total ? have / total : 0, dims, flags, weightsFrom: from,
      workload: { files: files.length, weight: Math.round(files.reduce((a, f) => a + f.w, 0) * 10) / 10, clients, team: team.length }, available: av };
    memo.set(key, out);
    return out;
  }
  // The whole team for one period, with last period's score for the trend and a "declining" flag.
  function scoreAll(people, label, ctx) {
    const memo = new Map(), s = settingsOf(ctx.settings), prev = prevPeriod(label);
    return people.filter((p) => p.active !== false).map((p) => { const r = score(p, label, ctx, memo), was = score(p, prev, ctx, memo);
      const res = Object.assign({}, r, { prev: was ? was.score : null, flags: r.flags.slice() });
      if (r.score != null && was && was.score != null && was.score - r.score >= s.declineBy) res.flags.push({ key: "declining", level: "warn", text: `Down ${was.score - r.score} points since ${periodName(prev)} (${was.score} → ${r.score}).` });
      res.declining = res.flags.some((f) => f.key === "declining");
      return res; });
  }

  /* ---------- reviews ---------- */
  // A review becomes official when HR writes it, or when HR approves a manager's review.
  // HR approves a manager's review by adding an official copy of it, so the employee sees only what HR approved.
  function reviewState(e, entries) {
    if (e.kind !== "review") return "";
    if (e.data && e.data.official_by_hr) return "official";
    return entries.some((x) => (x.kind === "approval" && x.data && x.data.review_id === e.id) || (x.kind === "review" && x.data && x.data.approves === e.id)) ? "approved" : "awaiting_hr";
  }
  // The things waiting on a person: reviews for low scores, overdue improvement plans, drafts to approve, missing feedback.
  function pending(results, entries, today, ac) {
    const out = [], month = String(today).slice(0, 7);
    results.forEach((r) => { const p = r.person, mine = entries.filter((e) => e.person_id === p.id);
      const openPips = mine.filter((e) => e.kind === "pip" && !mine.some((o) => o.kind === "outcome" && o.data && o.data.pip_id === e.id));
      if (r.flags.some((f) => f.key === "review") && !openPips.length && !mine.some((e) => e.kind === "outcome" && e.period === r.label)) out.push({ kind: "hr", person: p, text: `Score ${r.score}: open a review`, level: "crit" });
      openPips.filter((e) => e.data && e.data.review_date && e.data.review_date <= today).forEach((e) => out.push({ kind: "hr", person: p, text: `Improvement plan review was due ${fmtDay(e.data.review_date)}`, level: "high" }));
      mine.filter((e) => e.kind === "review" && reviewState(e, entries) === "awaiting_hr").forEach((e) => out.push({ kind: "hr", person: p, text: `${(e.data && e.data.type) || "Review"} by ${e.author_name} is waiting for HR approval`, level: "medium", id: e.id }));
      mine.filter((e) => e.kind === "ai_draft" && !entries.some((x) => x.kind === "review" && x.data && x.data.from_draft === e.id)).forEach((e) => out.push({ kind: "manager", person: p, text: `AI draft for ${periodName(e.period)} is waiting for review`, level: "medium", id: e.id }));
      if (!mine.some((e) => e.kind === "feedback" && String(e.created_at).slice(0, 7) === month) && p.manager_id && (!p.joined_on || d10(p.joined_on) <= today)) out.push({ kind: "manager", person: p, text: "No manager feedback this month", level: "low", manager_id: p.manager_id });
    });
    return out;
  }

  // The facts an AI draft may use. Only what is on screen: no record the reader could not see.
  function aiFacts(r, entries) {
    // Only what the employee may read: a draft can become a review they see, so nothing hidden from them goes in.
    const mine = entries.filter((e) => e.person_id === r.person.id && e.kind !== "hr_note" && e.kind !== "ai_draft" && e.employee_can_see !== false);
    return { name: r.person.name, track: TRACKS[r.track], designation: r.person.designation || "", department: r.person.department || "", period: periodName(r.label),
      score: r.score, band: r.band, previous: r.prev, workload: r.workload,
      parts: r.dims.map((d) => ({ part: d.label, score: d.score, signals: d.signals.map((x) => ({ what: x.label, score: x.score, detail: x.detail, examples: x.ev.slice(0, 4).map((e) => e.text) })), corrections: d.adj.map((a) => `${a.pts}: ${a.text}`) })),
      flags: r.flags.map((f) => f.text),
      written: mine.filter((e) => ["feedback", "review", "self", "comment", "initiative", "pip", "outcome"].includes(e.kind)).slice(-20).map((e) => ({ kind: KINDS[e.kind], by: e.author_name, on: d10(e.created_at), text: String((e.data && (e.data.text || e.data.summary)) || "").slice(0, 1200) })) };
  }

  // A draft written from the facts by rules alone, for when the AI is off. It says so on its face.
  function templateDraft(f) {
    const sigs = f.parts.flatMap((d) => d.signals.filter((x) => x.score != null).map((x) => Object.assign({ part: d.part }, x)));
    const good = sigs.filter((x) => x.score >= 85).sort((a, b) => b.score - a.score), weak = sigs.filter((x) => x.score < 60).sort((a, b) => a.score - b.score);
    const parts = f.parts.filter((d) => d.score != null).sort((a, b) => b.score - a.score), missing = f.parts.filter((d) => d.score == null).map((d) => d.part.toLowerCase());
    const goal = (x) => `Raise "${x.what}" from ${x.score} to ${Math.min(100, Math.ceil((x.score + 15) / 5) * 5)} by the end of next quarter.`;
    return { summary: f.score == null ? `There is not enough data yet to score ${f.name} for ${f.period}.` :
        `${f.name} scored ${f.score} (${f.band}) for ${f.period}${f.previous != null ? `, ${f.score >= f.previous ? "up" : "down"} from ${f.previous}` : ""}. Strongest: ${parts.slice(0, 2).map((d) => d.part.toLowerCase()).join(" and ") || "none yet"}.${weak.length ? ` Most room to grow: ${weak[0].what.toLowerCase()}.` : ""}${missing.length ? ` Not measured yet: ${missing.join(", ")}.` : ""}`,
      achievements: good.slice(0, 4).map((x) => x.detail.split(". ")[0] + "."), contributions: f.written.filter((w) => w.kind === KINDS.initiative).slice(0, 3).map((w) => w.text),
      strengths: parts.filter((d) => d.score >= 75).slice(0, 3).map((d) => `${d.part}: ${d.score}`), improvements: weak.slice(0, 4).map((x) => x.detail.split(". ")[0] + "."),
      blockers: f.flags.slice(0, 3), goals: (weak.length ? weak : sigs.slice().sort((a, b) => a.score - b.score)).slice(0, 3).map(goal), rules: true };
  }
  const files = (p, label, ctx) => filesOf(p, Object.assign({ today: "9999" }, ctx), rangeOf(label), new Set((ctx.entries || []).filter((e) => e.person_id === p.id && e.kind === "exclude" && e.data).map((e) => e.data.item_id)));

  root.PeopleCore = { templateDraft, files, current, TRACKS, DIMS, DIM_NAME, DEFAULT_WEIGHTS, DEFAULT_BANDS, DEFAULTS, KINDS, MANAGER_KINDS, SELF_KINDS, RATING, complexity, periodOf, kindOf, rangeOf, prevPeriod, lastPeriods,
    periodName, fmtDay, norm, isNamed, availableOn, availability, access, settingsOf, weightsFor, bandOf, score, scoreAll, reviewState, pending, aiFacts, wonAt };
})(typeof window !== "undefined" ? window : globalThis);
