// GARUD 2.0 screens: Today, Deliverables, Billing, SEO pulse, and the scope, plan and health panels on
// the client page. The rules live in ops-core.js; this file reads the data, runs the rules and draws.
// Loaded after app.js, so it can use app.js's state (S), helpers (esc, plural, fmtD) and screen table (V).
(function () {
  "use strict";
  const O = window.OpsCore;
  const ROLE_KEY = "piq-role";
  const ROLES = [["all", "Everyone"], ["lead", "Leadership"], ["am", "Account manager"], ["seo", "SEO lead"], ["finance", "Finance"]];
  const KPI_NAME = { clicks: "Clicks", impressions: "Impressions", ctr: "CTR", position: "Average position" };
  const kpiShow = (k, v) => v == null ? "—" : k === "ctr" ? (v * 100).toFixed(1) + "%" : k === "position" ? Number(v).toFixed(1) : Math.round(v).toLocaleString("en-IN");
  const MISSING_SQL = "The 2.0 table is not in this workspace yet. In Supabase → SQL Editor → New query, run supabase/migrations/2026-12-16-ops.sql once, then reload.";

  /* ---------- navigation ---------- */
  const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  Object.assign(IC, {
    today: SVG('<path d="M4 12l5 5L20 6"/><path d="M4 6h8"/>'),
    board: SVG('<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>'),
    billing: SVG('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>'),
    pulse: SVG('<path d="M3 12h4l3-7 4 14 3-7h4"/>'),
  });
  NAV.length = 0;
  NAV.push(["#ws", "Workspace"], ["today"], ["history"], ["board"], ["gate"], ["#biz", "Business"], ["billing"], ["pulse"], ["failures"], ["overview"], ["#setup", "Setup"], ["checks"], ["guide"]);
  Object.assign(TITLES, { today: "Command Centre", board: "Deliverables", billing: "Billing", pulse: "SEO pulse", overview: "QC dashboard" });

  /* ---------- data ---------- */
  const rows = () => S.opsRows || [];
  const per = () => S.opsPer || perNow();
  const cid = (c) => S.clientIds[c];
  const mine = (c, kind) => rows().filter((r) => r.client_id === cid(c) && r.kind === kind);
  const role = () => { try { return localStorage.getItem(ROLE_KEY) || "all"; } catch (e) { return "all"; } };

  const _loadAll = window.loadAll;
  window.loadAll = async function () {
    await _loadAll();
    try { S.opsRows = await api.list("ops"); S.opsMissing = false; }
    catch (e) { S.opsRows = []; S.opsMissing = /ops|relation|schema|Unknown table|not find/i.test(e.message || ""); }
    await sync();
  };

  // The scope a month is built from: the newest approved version, else the "Owed every month" box on the client.
  // A version approved mid-month starts next month, so this month keeps billing on the version it began with.
  function scopes(c, period) {
    period = period || per();
    const vs = mine(c, "scope").map((r) => Object.assign({ id: r.id }, r.data)).sort((a, b) => (a.version || 0) - (b.version || 0));
    const ok = vs.filter((v) => v.status === "approved"), latest = ok[ok.length - 1] || null;
    const approved = ok.filter((v) => !v.effective || v.effective <= period).pop() || latest;
    const pending = vs.filter((v) => v.status === "draft" && (!latest || v.version > latest.version)).pop() || null;
    if (approved) return { approved, pending, all: vs };
    const parsed = O.parseScope(brandOf(c).scope);
    if (!parsed.length) return { approved: null, pending, all: vs };
    return { approved: { version: 0, fromProfile: true, status: "approved", items: parsed.map((i) => ({ name: i.name, count: i.count, files: O.defaultFiles(i.name, i.count), owner: "", line: "" })), lines: [] }, pending, all: vs };
  }
  const runById = (id) => S.runs.find((r) => r.id === id) || null;
  function planOf(c, period) {
    return mine(c, "plan").filter((r) => r.period === period).map((r) => { const run = runById(r.data.run_id);
      return Object.assign({}, r.data, { id: r.id, client: c, run, status: O.itemStatus(r.data, run, today()) }); })
      .sort((a, b) => String(a.due).localeCompare(String(b.due)) || String(a.name).localeCompare(String(b.name)));
  }
  const invoiceOf = (c, period, line) => { const r = mine(c, "invoice").find((x) => x.period === period && x.data.line === line); return r ? Object.assign({ id: r.id }, r.data) : null; };
  const latestSnap = (c) => mine(c, "snap").filter((r) => !r.data.type).map((r) => Object.assign({ id: r.id }, r.data)).sort((a, b) => String(a.week).localeCompare(String(b.week))).pop() || null;
  // The newest month-on-month pull, with the rules applied. Stored raw, so page-type rules can change afterwards.
  const momRow = (c) => mine(c, "snap").filter((r) => r.data.type === "mom").sort((a, b) => String(a.data.months[0].end).localeCompare(String(b.data.months[0].end))).pop() || null;
  const momOf = (c) => { const r = momRow(c); if (!r || !window.MomCore) return null;
    try { const m = MomCore.build(r.data, brandTerms(c).length ? brandTerms(c) : r.data.terms || [], MomCore.parseRules(brandOf(c).pagetypes)); m.pulledBy = r.data.pulled_by; m.pulledAt = r.data.pulled_at; m.site = r.data.site; return m; } catch (e) { return null; } };
  const targetsOf = (c) => { const r = mine(c, "kpi")[0]; return r ? r.data.targets || [] : []; };
  const repeatsOf = (c) => processFailures().filter((p) => p.client === c && (S.proc[p.key] || "Open") !== "Fixed").length;

  // Everything known about one client this month, with the rules applied.
  function model(c, period) {
    period = period || per();
    const sc = scopes(c, period), items = planOf(c, period), snap = latestSnap(c);
    const lines = ((sc.approved && sc.approved.lines) || []).map((l) => { const inv = invoiceOf(c, period, l.name);
      return Object.assign({}, l, { invoice: inv }, O.lineState(l, items, inv, period, today(), sc.approved.approved_at || "")); });
    const fresh = snap && O.days(snap.week, today()) <= 14, mom = momOf(c);
    // Targets are monthly: checked against the last full month when there is a MoM pull, else the last 28 days.
    const vals = mom ? { overall: mom.totals.overall[0], branded: mom.totals.branded[0], nonBranded: mom.totals.nonBranded[0] } : fresh ? snap : null;
    const kpis = O.kpiCheck(targetsOf(c), vals), drop = fresh ? O.dropCheck(snap) : null;
    const setUp = Boolean(sc.approved || items.length || snap);
    const h = O.health({ items, lines, kpis, drop, repeats: repeatsOf(c) });
    const m = { name: c, am: cMeta(c).account_manager || "", currency: cMeta(c).currency || "INR", period, scope: sc, items, lines, snap, kpis, kpiFrom: mom ? mom.curLabel : fresh ? "last 28 days" : "", drop, mom, health: h, setUp: setUp || Boolean(mom), pendingScope: sc.pending };
    // Risk Intelligence (ops-intel.js) turns the 2.0 health into the one project health score, with more signals and four bands.
    m.baseHealth = h; if (window.GarudIntel) m.health = window.GarudIntel.riskOf(m);
    m.actions = m.setUp ? O.actions(m, today()) : [];
    if (m.setUp && window.GarudIntel) m.actions.push(...window.GarudIntel.actionsOf(m));
    if (mom) { const o = mom.totals.overall, nb = mom.totals.nonBranded, ch = (x) => (x[1].clicks ? (x[0].clicks - x[1].clicks) / x[1].clicks : 0);
      if (ch(o) <= -0.1 || ch(nb) <= -0.1) m.actions.push({ client: c, level: ch(o) <= -0.2 || ch(nb) <= -0.2 ? "high" : "medium", kind: "mom",
        text: `${mom.curLabel}: ${ch(o) <= -0.1 ? `clicks ${Math.round(ch(o) * 100)}%` : `non-branded clicks ${Math.round(ch(nb) * 100)}%`} month on month. ${MomCore.insights(mom).find((x) => x.tone === "down" && /pages carry/.test(x.text))?.text || ""}`.trim(),
        owner: m.am || "SEO lead", roles: ["seo", "am", "lead"], to: "pulse", src: "Search Console, MoM" }); }
    return m;
  }
  const models = () => S.clients.map((c) => model(c));

  // Writes the tool makes by itself: a checked file finds its plan line, and a line that became ready gets its
  // invoice row with the day it became ready, so "ready for 3 days" stays true after a reload.
  let syncing = false;
  async function sync() {
    if (syncing || S.opsMissing || !S.user) return; syncing = true;
    try {
      const period = perNow();
      for (const c of S.clients) {
        const items = planOf(c, period); if (!items.length) continue;
        const linked = new Set(rows().filter((r) => r.kind === "plan" && r.data.run_id).map((r) => r.data.run_id));
        const fresh = runsFor(c).filter((r) => String(r.date).slice(0, 7) === period && !linked.has(r.id));
        for (const run of fresh) {
          const open = planOf(c, period).filter((i) => !i.run_id);
          const hit = open.find((i) => i.name.toLowerCase() === run.name.trim().toLowerCase()) || O.matchItem(open, run.name);
          if (hit) await saveOp(hit.id, Object.assign({}, rowData(hit.id), { run_id: run.id }));
        }
        const m = model(c, period);
        for (const l of m.lines) if (l.state === "ready" && !l.invoice) {
          const ap = m.scope.approved.approved_at || "", start = ap > `${period}-01` ? ap : `${period}-01`;
          await addOp(c, "invoice", period, { line: l.name, amount: l.amount, stage: "ready", ready_at: l.rule === "signoff" ? today() : start });
          if (l.rule === "signoff") { logEvent(c, `${l.name} is ready to bill: every file is signed off`, "bill");
            teamAlert(c, `${c}: ${l.name} is ready to bill`, [`${O.money(l.amount, m.currency)}, all ${l.files} files signed off.`, "Finance can draft the invoice in GARUD → Billing."]); }
        }
      }
    } catch (e) { /* the screens still show the rules; a failed write is tried again on the next load */ }
    syncing = false;
  }
  const rowData = (id) => (rows().find((r) => r.id === id) || {}).data || {};
  async function addOp(c, kind, period, data) {
    const row = await api.insert("ops", { client_id: cid(c), kind, period, data, updated_by: S.user ? S.user.name : "" });
    S.opsRows = rows().concat([row]); return row;
  }
  async function saveOp(id, data) {
    const r = rows().find((x) => x.id === id); if (r) r.data = data;
    await api.update("ops", id, { data, updated_by: S.user ? S.user.name : "", updated_at: new Date().toISOString() });
  }
  function logEvent(c, text, type) { addOp(c, "event", null, { text, by: S.user ? S.user.name : "", at: new Date().toISOString(), type }).catch(() => {}); }
  const guard = async (fn) => { try { await fn(); } catch (e) { toast(S.opsMissing || /ops|relation|schema/i.test(e.message) ? MISSING_SQL : "Could not save: " + e.message); } render(); };

  /* ---------- small parts ---------- */
  const STATUS = { planned: ["neutral", "Planned"], due_soon: ["warn", "Due soon"], overdue: ["crit", "Overdue"], qc: ["info", "In QC"], fix: ["warn", "Needs fix"],
    blocked: ["crit", "Blocked"], signoff: ["info", "In sign-off"], ready: ["good", "Signed off"], sent: ["good", "Sent"] };
  const pill = (s) => { const [t, l] = STATUS[s] || ["neutral", s]; return `<span class="pill ${t}">${l}</span>`; };
  const BAND_TONE = { Healthy: "good", Attention: "warn", "High Risk": "crit", Critical: "crit", Watch: "warn", "At risk": "crit" };
  const LEVEL = { critical: ["crit", "Now"], high: ["warn", "Today"], medium: ["info", "This week"], low: ["neutral", "Heads up"] };
  const ringTone = (b) => ({ Healthy: "pass", Attention: "fix", "High Risk": "false_flag", Critical: "false_flag", Watch: "fix", "At risk": "false_flag" })[b];
  const LINE_STATE = { not_due: ["neutral", "Not due"], ready: ["warn", "Ready to bill"], draft: ["info", "Draft, with finance"], approved: ["info", "Approved"], raised: ["good", "Raised"], paid: ["good", "Paid"] };
  const missingBanner = () => S.opsMissing ? `<div class="banner" role="alert"><span>${esc(MISSING_SQL)}</span></div>` : "";
  const sample = () => api.kind === "demo" ? `<span class="pill neutral" title="Fictional clients and numbers">Sample data</span>` : "";
  const monthPicker = (id) => { const opts = [O.nextPeriod(perNow())].concat(perList());
    return `<label class="small" style="min-width:170px">Month<select id="${id}">${opts.map((p) => `<option value="${p}" ${p === per() ? "selected" : ""}>${esc(perName(p))}</option>`).join("")}</select></label>`; };
  const tile = (l, n, s, tone) => `<div class="card tile"${tone ? ` data-tone="${tone}"` : ""}><span class="l">${esc(l)}</span><div class="row"><span class="n">${n}</span></div><span class="small muted">${s}</span></div>`;
  const goBtn = (to, label, client) => `<button type="button" data-act="opsGo" data-id="${esc(to)}" data-client="${esc(client || "")}">${esc(label)}</button>`;

  /* ---------- Today ---------- */
  function askAnswer(q, ms) {
    const t = String(q || "").toLowerCase(); if (!t.trim()) return "";
    const list = (xs) => xs.length ? `<ul class="small" style="margin:6px 0 0;padding-left:18px">${xs.map((x) => `<li>${x}</li>`).join("")}</ul>` : `<p class="small muted">Nothing right now.</p>`;
    const src = (s) => `<p class="small muted" style="margin-top:6px">From: ${esc(s)}</p>`;
    if (/upsell|opportunit|propos|sell|grow|more work/.test(t) && window.GarudIntel) { const os = window.GarudIntel.allOpps().filter((o) => ["identified", "review", "proposal", "negotiation"].includes(o.stage)).slice(0, 8);
      return `<b>Upsell opportunities</b>` + list(os.map((o) => `<b>${esc(o.client)}</b>: ${esc(o.service)}${o.value ? `, ${O.money(o.value)} a month` : ""} (${esc(o.priority)}). ${esc(o.reason)}`)) + src("Upsell Intelligence: scope, GSC audit, MoM and client notes"); }
    if (/risk|health|worst|churn/.test(t)) return `<b>Clients at risk or on watch</b>` + list(ms.filter((m) => m.setUp && m.health.band !== "Healthy").sort((a, b) => a.health.score - b.health.score).map((m) => `<b>${esc(m.name)}</b> ${m.health.score}: ${esc(m.health.reasons.map((r) => r.text).join("; ") || "no deductions")}`)) + src("client health rules");
    if (/bill|invoice|money|raise|revenue/.test(t)) { const r = ms.flatMap((m) => m.lines.filter((l) => l.state === "ready").map((l) => ({ m, l })));
      return `<b>Ready to bill and not raised: ${O.money(r.reduce((s, x) => s + x.l.amount, 0))}</b>` + list(r.map((x) => `${esc(x.m.name)}, ${esc(x.l.name)}: ${O.money(x.l.amount, x.m.currency)}${x.l.readyDays ? `, ready ${x.l.readyDays} days` : ""}`)) + src("billing lines and the month plan"); }
    if (/overdue|late|behind|missed/.test(t)) return `<b>Overdue files</b>` + list(ms.flatMap((m) => m.items.filter((i) => i.status === "overdue").map((i) => `${esc(m.name)}: ${esc(i.name)}, due ${fmtD(i.due, true)}, ${esc(i.owner || "no owner")}`))) + src("month plan");
    if (/traffic|drop|click|seo|search/.test(t)) return `<b>Traffic alerts</b>` + list(ms.filter((m) => m.drop || m.mom).map((m) => m.mom && !m.drop ? `${esc(m.name)}: ${esc(MomCore.insights(m.mom)[0].text)}` : `${esc(m.name)}: clicks ${m.drop.before.toLocaleString("en-IN")} → ${m.drop.now.toLocaleString("en-IN")} (${Math.round(m.drop.wow * 100)}%), ${m.drop.pages.length} pages carry ${Math.round(m.drop.share * 100)}% of it`)) + src("Search Console snapshot");
    if (/sign|approv|waiting/.test(t)) return `<b>Waiting for sign-off</b>` + list(ms.flatMap((m) => m.items.filter((i) => i.status === "signoff").map((i) => `${esc(m.name)}: ${esc(i.name)} (${i.run && i.run.meta ? i.run.meta.s : 0} of 3 signed)`))) + src("QC runs");
    if (/who|owner|person|workload|busy/.test(t)) { const by = {}; ms.forEach((m) => m.items.filter((i) => !O.DONE.has(i.status)).forEach((i) => { const k = i.owner || "No owner"; by[k] = by[k] || { n: 0, late: 0 }; by[k].n++; if (i.status === "overdue" || i.status === "blocked") by[k].late++; }));
      return `<b>Open files by person</b>` + list(Object.entries(by).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => `${esc(k)}: ${v.n} open${v.late ? `, ${v.late} overdue or blocked` : ""}`)) + src("month plan"); }
    return `<p class="small muted">Try one of the questions under the box. Answers come from this workspace's own data, never a guess.</p>`;
  }
  const ASK = ["Which clients are at risk?", "Where can we upsell?", "What can we bill now?", "What is overdue?", "Which client lost traffic?", "What is waiting for sign-off?", "Who has the most open work?"];

  V.today = () => {
    const ms = models(), on = ms.filter((m) => m.setUp), r = role();
    const acts = O.sortActions(on.flatMap((m) => m.actions)).filter((a) => r === "all" || r === "lead" || a.roles.includes(r));
    const risk = on.filter((m) => ["High Risk", "Critical", "At risk"].includes(m.health.band)).length, overdue = on.reduce((s, m) => s + m.items.filter((i) => i.status === "overdue").length, 0);
    // Same count as Billing's "Ready, not raised": ready, drafted or approved, but not raised yet.
    const ready = on.flatMap((m) => m.lines.filter((l) => l.state === "ready" || l.state === "draft" || l.state === "approved")), drops = on.filter((m) => m.drop).length;
    const first = (S.user.name || "").split(/\s+/)[0];
    const head = acts.length ? `${plural(acts.length, "thing needs", "things need")} a person today${acts.filter((a) => a.level === "critical").length ? `, ${acts.filter((a) => a.level === "critical").length} of them now` : ""}.` : on.length ? "Nothing needs a person right now." : "No client has a scope yet.";
    return `${missingBanner()}
    <div class="row" style="align-items:flex-end"><div class="stack" style="gap:2px"><h2 style="font-size:26px;margin:0">Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 17 ? "afternoon" : "evening"}, ${esc(first)}. <span class="hi">${esc(head)}</span></h2>
      <span class="small muted">${esc(perName(perNow()))} · every item below comes from a rule, with its source ${sample()}</span></div>
      <label class="small" style="min-width:200px">View as<select id="opsRole">${ROLES.map(([k, l]) => `<option value="${k}" ${k === r ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>
    <div class="grid g4">
      ${tile("Clients at risk", risk, on.length ? `of ${plural(on.length, "client", "clients")} with a scope` : "Add a scope on the Clients page")}
      ${tile("Files overdue", overdue, overdue ? "Past the deadline, nothing submitted" : "Nothing late")}
      ${tile("Ready to bill, not raised", O.money(ready.reduce((s, l) => s + l.amount, 0)), ready.length ? plural(ready.length, "billing line", "billing lines") : "Nothing waiting")}
      ${tile("Traffic alerts", drops, drops ? on.filter((m) => m.drop).map((m) => m.drop.kind === "site" ? `${esc(m.name)}: site clicks down` : `${esc(m.name)}: one top page down`).join(" \u00b7 ") : "No drop this week")}</div>
    <div class="card"><form id="askForm" class="linkrow" onsubmit="return false"><input id="askBox" list="askList" autocomplete="off" value="${esc(S.askQ || "")}" placeholder="Ask GARUD Intelligence: which clients are at risk?" aria-label="Ask GARUD Intelligence">
      <datalist id="askList">${ASK.map((q) => `<option value="${esc(q)}">`).join("")}</datalist><button class="primary" type="button" data-act="opsAsk">Ask</button></form>
      <div class="row" style="justify-content:flex-start;gap:6px;margin-top:8px">${ASK.map((q) => `<button type="button" class="chip" data-act="opsAskChip" data-id="${esc(q)}">${esc(q)}</button>`).join("")}</div>
      ${S.askQ ? `<div class="answer" role="status" style="margin-top:10px">${askAnswer(S.askQ, on)}</div>` : ""}</div>
    ${window.GarudIntel ? window.GarudIntel.todayCards(on) : ""}
    <div class="card"><div class="row"><h2>Action queue</h2><span class="small muted">${r === "all" || r === "lead" ? "Everyone's" : esc(ROLES.find((x) => x[0] === r)[1]) + "'s"} items, worst first</span></div>
      ${acts.length ? `<div class="scroll"><table class="queue"><thead><tr><th>When</th><th>Client</th><th>What</th><th>Owner</th><th>Source</th><th></th></tr></thead><tbody>
        ${acts.map((a) => `<tr><td><span class="pill ${LEVEL[a.level][0]}">${LEVEL[a.level][1]}</span></td><td><b>${esc(a.client)}</b></td><td>${esc(a.text)}</td><td class="small">${esc(a.owner || "—")}</td><td class="small muted">${esc(a.src)}</td>
          <td>${goBtn(a.to, { board: "Open board", billing: "Open billing", pulse: "Open pulse", history: "Open client", risk: "Open risk", upsell: "Open upsell" }[a.to], a.client)}</td></tr>`).join("")}</tbody></table></div>`
        : `<p class="muted">${on.length ? "Clear. Nothing is late, blocked, unbilled or falling." : "Put each client's monthly scope on the Clients page. Today fills itself from it."}</p>`}</div>
    <div class="card"><div class="row"><h2>Client health</h2><span class="small muted">100, minus fixed points for what the tool can prove</span></div>
      <div class="stack" style="gap:0">${ms.slice().sort((a, b) => (a.setUp ? a.health.score : 999) - (b.setUp ? b.health.score : 999)).map((m) => `<div class="srcrow healthrow" style="cursor:default;align-items:center">
        ${m.setUp ? scoreRing(m.health.score, ringTone(m.health.band), 54) : `<span class="ringnone" aria-hidden="true">—</span>`}
        <span class="what"><span class="nm"><b>${esc(m.name)}</b> ${m.setUp ? `<span class="pill ${BAND_TONE[m.health.band]}">${m.health.band}</span>` : `<span class="pill neutral">No scope yet</span>`}</span>
          <span class="small muted">${m.setUp ? esc(m.health.reasons.map((x) => `${x.text} (${x.pts})`).join(" · ") || "No deductions") : "Add what the client is owed each month to see its health."}</span></span>
        ${goBtn("history", "Open", m.name)}</div>`).join("")}</div></div>`;
  };

  /* ---------- Deliverables board ---------- */
  V.board = () => {
    const period = per(), f = S.opsClient || "all", ms = S.clients.filter((c) => f === "all" || c === f).map((c) => model(c, period));
    const items = ms.flatMap((m) => m.items), only = S.opsOnly;
    const shown = only ? items.filter((i) => ["overdue", "blocked", "fix", "due_soon"].includes(i.status)) : items;
    const canBuild = ms.filter((m) => !m.items.length && m.scope.approved);
    const col = (k) => shown.filter((i) => O.columnOf(i.status) === k);
    const card = (i) => { const runs = runsFor(i.client).filter((r) => String(r.date).slice(0, 7) === period && !items.some((x) => x.run_id === r.id));
      return `<div class="kcard" data-status="${i.status}"><div class="row" style="gap:6px"><b>${esc(i.name)}</b>${pill(i.status)}</div>
        <span class="small muted">${esc(i.client)} · ${esc(i.owner || "No owner")} · due ${esc(fmtD(i.due, true))}${i.line ? ` · ${esc(i.line)}` : ""}</span>
        ${i.run ? `<span class="small">QC: <a href="#gate" data-act="opsOpenRun" data-id="${esc(i.run.id)}">${esc(i.run.name)}</a>${i.run.meta ? ` · ${i.run.meta.s} of 3 signed` : ""}</span>` : ""}
        <div class="row" style="justify-content:flex-start;gap:6px">
          ${!i.run && i.status !== "sent" ? `<button type="button" data-act="opsCheck" data-id="${esc(i.id)}">Check this file</button>${runs.length ? `<select data-act="opsLink" data-id="${esc(i.id)}" aria-label="Link a checked file"><option value="">Link a checked file…</option>${runs.map((r) => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join("")}</select>` : ""}` : ""}
          ${i.status === "ready" ? `<button type="button" class="primary" data-act="opsSent" data-id="${esc(i.id)}">Mark as sent</button>` : ""}
          ${i.status === "sent" ? `<button type="button" data-act="opsUnsent" data-id="${esc(i.id)}">Undo sent</button>` : ""}</div></div>`; };
    const n = (k) => items.filter((i) => O.columnOf(i.status) === k).length;
    return `${missingBanner()}
    <div class="row" style="align-items:flex-end;justify-content:flex-start;gap:14px">${monthPicker("opsPer")}
      <label class="small" style="min-width:220px">Client<select id="opsClient"><option value="all">All clients</option>${S.clients.map((c) => `<option ${c === f ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
      <label class="small toggle"><input type="checkbox" id="opsOnly" ${only ? "checked" : ""}> Only what needs attention</label>
      ${canBuild.length ? `<button type="button" class="primary" data-act="opsBuildAll">Build ${esc(perName(period))} plan for ${plural(canBuild.length, "client", "clients")}</button>` : ""} ${sample()}</div>
    <p class="small muted">${items.length ? `${items.length} files planned · ${n("sent") + n("ready")} delivered (${n("sent")} sent, ${n("ready")} signed off) · ${n("todo")} not submitted (${items.filter((i) => i.status === "overdue").length} overdue) · ${n("qc")} in QC · ${plural(n("fix"), "needs", "need").replace(/^\d+ /, n("fix") + " ")} a fix · ${n("signoff")} in sign-off` : "No plan for this month yet. A plan is built from the client's approved scope."}</p>
    <div class="kanban">${O.COLUMNS.map(([k, label]) => `<section class="kcol" aria-label="${esc(label)}"><header><b>${esc(label)}</b><span class="count">${col(k).length}</span></header>${col(k).map(card).join("") || `<p class="small muted" style="padding:8px">Nothing here</p>`}</section>`).join("")}</div>`;
  };

  /* ---------- Billing ---------- */
  V.billing = () => {
    const period = per(), ms = S.clients.map((c) => model(c, period)).filter((m) => m.lines.length || m.items.length);
    const all = ms.flatMap((m) => m.lines.map((l) => ({ m, l }))), sum = (f) => all.filter(f).reduce((s, x) => s + x.l.amount, 0);
    const raised = sum((x) => x.l.state === "raised" || x.l.state === "paid"), ready = sum((x) => x.l.state === "ready" || x.l.state === "draft" || x.l.state === "approved"), notDue = sum((x) => x.l.state === "not_due");
    const btn = (x) => { const id = `${esc(x.m.name)}|${esc(x.l.name)}`;
      return { ready: `<button type="button" class="primary" data-act="opsInv" data-id="${id}" data-to="draft">Draft invoice</button>`,
        draft: `<button type="button" class="primary" data-act="opsInv" data-id="${id}" data-to="approved">Finance approves</button>`,
        approved: `<span class="linkrow" style="gap:6px"><input data-inv-no="${id}" placeholder="Invoice no." style="width:110px" aria-label="Invoice number"><button type="button" class="primary" data-act="opsInv" data-id="${id}" data-to="raised">Mark raised</button></span>`,
        raised: `<button type="button" data-act="opsInv" data-id="${id}" data-to="paid">Mark paid</button>` }[x.l.state] || ""; };
    const evidence = (x) => { const files = x.m.items.filter((i) => i.line === x.l.name);
      return `<details class="small"><summary>Evidence</summary><p class="small">Scope v${x.m.scope.approved ? x.m.scope.approved.version : "?"}${x.m.scope.approved && x.m.scope.approved.approved_by ? `, approved by ${esc(x.m.scope.approved.approved_by)}` : ""}. ${x.l.rule === "signoff" ? "Billed when every file is signed off." : "Monthly retainer, billed on the 1st."}</p>
        ${files.length ? `<ul style="margin:4px 0;padding-left:18px">${files.map((i) => `<li>${esc(i.name)}: ${STATUS[i.status][1]}${i.run ? `, QC “${esc(i.run.name)}”${i.run.meta ? `, ${i.run.meta.s} of 3 signed` : ""}` : ""}</li>`).join("")}</ul>` : ""}
        ${x.l.invoice && x.l.invoice.number ? `<p>Invoice ${esc(x.l.invoice.number)}${x.l.invoice.raised_at ? ` raised ${esc(fmtD(String(x.l.invoice.raised_at).slice(0, 10), true))}` : ""}.</p>` : ""}</details>`; };
    return `${missingBanner()}
    <div class="row" style="align-items:flex-end;justify-content:flex-start;gap:14px">${monthPicker("opsPer")} ${sample()}</div>
    <div class="grid g4">${tile("Expected this month", O.money(raised + ready + notDue), plural(all.length, "billing line", "billing lines"))}
      ${tile("Raised", O.money(raised), `${all.filter((x) => x.l.state === "raised" || x.l.state === "paid").length} invoices`)}
      ${tile("Ready, not raised", O.money(ready), all.filter((x) => x.l.state === "ready").map((x) => `${esc(x.m.name.split(" ")[0])} ${esc(x.l.name)} ${x.l.readyDays}d`).join(" · ") || "Nothing waiting")}
      ${tile("Not due yet", O.money(notDue), "Files still being made")}</div>
    <div class="card"><h2>Billing lines, ${esc(perName(period))}</h2>
      ${all.length ? `<div class="scroll"><table><thead><tr><th>Client</th><th>Line</th><th>Amount</th><th>Bills when</th><th>Files</th><th>State</th><th>Chase</th><th></th></tr></thead><tbody>
      ${all.sort((a, b) => ["ready", "draft", "approved", "not_due", "raised", "paid"].indexOf(a.l.state) - ["ready", "draft", "approved", "not_due", "raised", "paid"].indexOf(b.l.state) || b.l.readyDays - a.l.readyDays).map((x) => `<tr>
        <td><b>${esc(x.m.name)}</b></td><td>${esc(x.l.name)}${evidence(x)}</td><td class="num">${O.money(x.l.amount, x.m.currency)}</td><td class="small">${x.l.rule === "signoff" ? "All files signed off" : "Monthly"}</td>
        <td class="small">${x.l.files ? `${x.l.done} of ${x.l.files}` : "—"}</td>
        <td><span class="pill ${LINE_STATE[x.l.state][0]}">${LINE_STATE[x.l.state][1]}</span>${x.l.state === "ready" && x.l.readyDays ? ` <span class="small ${x.l.readyDays > 2 ? "crit-t" : "muted"}">${x.l.readyDays} days</span>` : ""}</td>
        <td class="small">${x.l.state === "ready" ? esc(O.chaseLadder(x.l.readyDays)) : ""}</td><td>${btn(x)}</td></tr>`).join("")}</tbody></table></div>`
      : `<p class="muted">No billing lines yet. Add them to a client's scope on the Clients page: each line is a service, its fee, and whether it bills monthly or when its files are signed off.</p>`}
      <p class="small muted" style="margin-top:8px">Money always needs a person: the tool drafts and reminds, finance approves and raises.</p></div>
    ${ms.length ? `<div class="card"><h2>Contracted vs delivered vs billed</h2><div class="scroll"><table><thead><tr><th>Client</th><th>Files contracted</th><th>Delivered</th><th>Still open</th><th>Fee</th><th>Billed</th></tr></thead><tbody>
      ${ms.map((m) => { const d = m.items.filter((i) => O.DONE.has(i.status)).length, fee = m.lines.reduce((s, l) => s + l.amount, 0), billed = m.lines.filter((l) => l.state === "raised" || l.state === "paid").reduce((s, l) => s + l.amount, 0);
        return `<tr><td><b>${esc(m.name)}</b></td><td>${m.items.length}</td><td>${d}</td><td>${m.items.length - d}</td><td class="num">${O.money(fee, m.currency)}</td><td class="num">${O.money(billed, m.currency)}</td></tr>`; }).join("")}</tbody></table></div></div>` : ""}`;
  };

  /* ---------- SEO pulse ---------- */
  const SCOPE_NAME = { overall: "Overall", branded: "Branded", nonBranded: "Non-branded" };
  const pctCh = (a, b) => (b ? Math.round((a - b) / b * 1000) / 10 : null), sign = (n) => n == null ? "—" : `${n > 0 ? "+" : ""}${n}%`;
  function kpiGrid(m) {
    const mo = m.mom, s = m.snap, t = (sc, k) => m.kpis.find((x) => x.scope === sc && x.kpi === k);
    const half = (sc, i) => mo ? mo.totals[sc][i] : !s || i ? null : sc === "overall" ? s.d28 : sc === "branded" ? s.d28b : s.d28n;
    const cell = (sc, k) => { const v = (half(sc, 0) || {})[k], b = (half(sc, 1) || {})[k], x = t(sc, k);
      // Position is better when lower: the change shown is places gained, so up is good for every metric.
      const ch = v == null || !b ? null : k === "position" ? Math.round((b - v) * 10) / 10 : pctCh(v, b);
      return `<td><b class="kv">${kpiShow(k, v)}</b>${ch != null ? ` <span class="small ${ch < 0 ? "crit-t" : "good-t"}">${k === "position" ? `${ch > 0 ? "+" : ""}${ch} places` : sign(ch)}</span>` : ""}
        <br><span class="small muted">${x ? `Target ${kpiShow(k, x.target)} ` : "No target"}</span>${x && x.ok === false ? '<span class="pill crit">Below</span>' : x && x.ok ? '<span class="pill good">On target</span>' : ""}</td>`; };
    return `<div class="scroll"><table class="kpigrid"><thead><tr><th>${esc(m.kpiFrom ? (mo ? `${mo.curLabel} vs ${mo.prevLabel}` : "Last 28 days") : "")}</th>${O.KPIS.map((k) => `<th>${KPI_NAME[k]}</th>`).join("")}</tr></thead>
      <tbody>${O.SCOPES.map((sc) => `<tr><th>${SCOPE_NAME[sc]}</th>${O.KPIS.map((k) => cell(sc, k)).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  function targetEditor(m) {
    const tg = targetsOf(m.name), get = (key) => tg.find((x) => x.kpi === key || (x.kpi === key.replace(/^overall\./, "")));
    return `<details class="small" style="margin-top:8px"><summary>Targets, per month</summary><div class="scroll"><table class="kpigrid"><thead><tr><th></th>${O.KPIS.map((k) => `<th>${KPI_NAME[k]}${k === "ctr" ? " (%)" : ""}</th>`).join("")}</tr></thead><tbody>
      ${O.SCOPES.map((sc) => `<tr><th>${SCOPE_NAME[sc]}</th>${O.KPIS.map((k) => { const key = sc === "overall" ? k : `${sc}.${k}`, t = get(sc === "overall" ? k : key);
        return `<td><input type="number" step="any" min="0" data-act="opsTarget" data-client="${esc(m.name)}" data-id="${key}" aria-label="${SCOPE_NAME[sc]} ${KPI_NAME[k]} target" value="${t ? (k === "ctr" ? +(t.target * 100).toFixed(2) : t.target) : ""}" placeholder="${k === "position" ? "8" : k === "ctr" ? "2.5" : ""}"></td>`; }).join("")}</tr>`).join("")}</tbody></table></div>
      <span class="small muted">Monthly figures. Checked against the last full month once a month-on-month pull exists, else the last 28 days. Position is on target when it is this number or better. Each KPI below target takes 5 points off health.</span></details>`;
  }
  function momCard(m) {
    const mo = m.mom, to = brandOf(m.name).reportTo || "", id = esc(cid(m.name));
    const ins = mo ? MomCore.insights(mo) : [];
    return `<div class="mom"><div class="row"><h3 style="margin:0">Month on month</h3><span class="small muted">${mo ? `${esc(mo.curLabel)} vs ${esc(mo.prevLabel)}${mo.pulledBy ? `, pulled by ${esc(mo.pulledBy)}` : ""}` : "Not pulled yet"}</span></div>
      ${mo ? `<ul class="insights">${ins.map((x) => `<li class="${x.tone}">${esc(x.text)}</li>`).join("")}</ul>
        <details class="small"><summary>Top pages and queries</summary><div class="grid g2" style="margin-top:6px">
          <div><b>Pages that lost the most clicks</b><ol class="small">${mo.pages.filter((r) => r.clicks[0] < r.clicks[1]).slice(0, 8).map((r) => `<li>${esc(r.key.replace(/^https?:\/\/[^/]+/, "") || "/")} <span class="muted">${esc(r.type)}</span> <b class="crit-t">${(r.clicks[0] - r.clicks[1]).toLocaleString("en-IN")}</b></li>`).join("")}</ol></div>
          <div><b>Non-branded queries that grew</b><ol class="small">${mo.nbQueries.filter((r) => r.clicks[0] > r.clicks[1]).slice(0, 8).map((r) => `<li>${esc(r.key)} <b class="good-t">+${(r.clicks[0] - r.clicks[1]).toLocaleString("en-IN")}</b></li>`).join("")}</ol></div></div></details>` : `<p class="small muted">Reads last month and the month before from Search Console: totals for overall, branded and non-branded search, every page and query, and the non-branded pages and queries. Then writes the analysis in your MoM format.</p>`}
      <div class="row" style="justify-content:flex-start;gap:8px;margin-top:8px;flex-wrap:wrap">
        <button type="button" data-act="opsMom" data-id="${esc(m.name)}" ${api.kind === "demo" ? "disabled title=\"The preview cannot reach Google\"" : ""}>${mo ? "Pull again" : "Pull month on month"}</button>
        ${mo ? `<button type="button" class="primary" data-act="repPerfPdf" data-id="${esc(m.name)}">Performance report (PDF)</button><button type="button" data-act="opsMomXlsx" data-id="${esc(m.name)}">Performance report (Excel)</button>
          <span class="linkrow" style="gap:6px;flex:1;min-width:280px"><input data-mom-to="${id}" value="${esc(to)}" placeholder="client@brand.com, am@agency.com" aria-label="Send the report to"><button type="button" data-act="opsMomMail" data-id="${esc(m.name)}">Email report</button></span>` : ""}
        <span class="small" id="mom-${id}" role="status"></span></div>
      ${window.Reports ? Reports.panel(m) : ""}
      ${brandTerms(m.name).length ? "" : `<p class="small crit-t">No brand terms on the client page, so every search counts as non-branded. Add them under the brand before pulling.</p>`}</div>`;
  }
  V.pulse = () => {
    const ms = models().sort((a, b) => (b.drop ? 1 : 0) - (a.drop ? 1 : 0) || a.name.localeCompare(b.name));
    const card = (m) => { const s = m.snap, site = brandOf(m.name).site || "", d = m.drop;
      return `<div class="card"${d ? ' style="border-left:4px solid var(--crit)"' : ""}><div class="row"><h2>${esc(m.name)}</h2>
        <span class="small muted">${s ? `Weekly: week to ${esc(fmtD(s.week, true))}, pulled by ${esc(s.pulled_by || "someone")}` : "Weekly pull: never"}</span></div>
        ${d ? `<div class="alertbox">${d.kind === "site" ? `<b>Clicks down ${Math.round(-d.wow * 100)}% on the week: ${d.before.toLocaleString("en-IN")} → ${d.now.toLocaleString("en-IN")}</b>
            ${d.yoy != null ? `<span class="small">Also ${sign(Math.round(d.yoy * 100))} on the same week last year, so it is not the season.</span>` : `<span class="small">No figure for last year, so the week alone decides.</span>`}
            ${d.pages.length ? `<span class="small">${d.pages.length} pages carry ${Math.round(d.share * 100)}% of the drop: ${d.pages.map((p) => `${esc(p.page)} (${p.before} → ${p.now})`).join(", ")}.</span>` : ""}`
          : `<b>${esc(d.page.page)} lost ${Math.round((1 - d.page.now / d.page.before) * 100)}% of its clicks: ${d.page.before} → ${d.page.now} on the week</b>
            <span class="small">The site as a whole is ${sign(Math.round(d.wow * 100))} on the week, so this page fell on its own.</span>`}
          <span class="small muted">The cause is not confirmed yet. Check ${d.kind === "site" ? "these pages" : "this page"} for ranking, indexing or tracking changes first.</span></div>` : ""}
        ${kpiGrid(m)}${targetEditor(m)}
        <div class="row" style="justify-content:flex-start;gap:8px;margin-top:8px"><button type="button" data-act="opsPull" data-id="${esc(m.name)}" ${api.kind === "demo" ? "disabled title=\"The preview cannot reach Google\"" : ""}>Pull this week</button>
          <span class="small muted">${site ? esc(hostOf(site)) : "No website on the client page yet"}</span><span class="small" id="pull-${esc(cid(m.name))}" role="status"></span></div>
        ${momCard(m)}</div>`; };
    return `${missingBanner()}
    <p class="small muted" style="max-width:80ch">The weekly pull reads the last 7 full days against the 7 before and the same week last year, and raises a drop when clicks fall more than 20% on the week and more than 10% on last year, or one of the top 10 pages loses more than 30%. The monthly pull writes the MoM analysis. ${sample()}</p>
    ${S.google || api.kind === "demo" ? "" : `<div class="banner"><span>Connect your Google account on the Clients page to pull Search Console.</span></div>`}
    ${ms.map(card).join("")}`;
  };
  async function siteFor(c) {
    if (!S.google || !S.google.refresh_token) throw new Error("Connect Google on the Clients page first.");
    const host = hostOf(brandOf(c).site || ""); if (!host) throw new Error("Put the website on the client page first.");
    const { sites } = await api.fn("qc", { step: "googleSites", refresh_token: S.google.refresh_token });
    const site = gscSite(sites || [], host); if (!site) throw new Error(`Your Google account cannot open ${host} in Search Console.`);
    return site;
  }
  async function pull(c, btn) {
    const st = document.getElementById("pull-" + cid(c)), say = (t) => { if (st) st.textContent = t; };
    btn.disabled = true; say("Reading Search Console…");
    try {
      const site = await siteFor(c), terms = brandTerms(c);
      const span = (a, b) => ({ start: daysAgo(a), end: daysAgo(b) }), stats = (sp, brand) => api.fn("qc", Object.assign({ step: "googleStats", refresh_token: S.google.refresh_token, site, brand: brand || [] }, sp));
      const w = span(9, 3), p = span(16, 10), y = span(373, 367), m = span(30, 3);
      const d7 = (await stats(w)).overall, prev7 = (await stats(p)).overall, yoy7 = await stats(y).then((d) => d.overall).catch(() => null), m28 = await stats(m, terms);
      const pg = await api.fn("qc", { step: "googlePages", refresh_token: S.google.refresh_token, site, spans: [w, p] }).catch(() => ({ pages: [] }));
      const data = { week: w.end, site, d7, prev7, yoy7: yoy7 && yoy7.clicks ? yoy7 : null, d28: m28.overall, d28b: m28.branded || null, d28n: m28.nonBranded || null, pages: pg.pages || [], pulled_by: S.user.name };
      const old = mine(c, "snap").find((r) => r.period === perNow() && !r.data.type);
      if (old) await saveOp(old.id, data); else await addOp(c, "snap", perNow(), data);
      const dr = O.dropCheck(data);
      if (dr) { logEvent(c, dr.kind === "site" ? `Traffic drop: clicks ${dr.before} → ${dr.now} on the week` : `${dr.page.page} lost ${dr.page.before - dr.page.now} clicks on the week`, "drop");
        teamAlert(c, dr.kind === "site" ? `${c}: clicks down ${Math.round(-dr.wow * 100)}% on the week` : `${c}: ${dr.page.page} lost ${Math.round((1 - dr.page.now / dr.page.before) * 100)}% of its clicks`,
          [dr.kind === "site" ? `${dr.before.toLocaleString("en-IN")} → ${dr.now.toLocaleString("en-IN")} clicks, week to ${w.end}.` : `${dr.page.before} → ${dr.page.now} clicks, week to ${w.end}.`]); }
      render();
    } catch (e) { btn.disabled = false; say(e.message); }
  }
  // Keeps the stored pull small: per month and list, the 600 rows with the most impressions.
  const trim = (xs) => xs.map((l) => l.slice().sort((a, b) => b.impressions - a.impressions).slice(0, 600));
  async function pullMom(c, btn) {
    const st = document.getElementById("mom-" + cid(c)), say = (t) => { if (st) st.textContent = t; };
    btn.disabled = true; say("Reading two months from Search Console. This takes about half a minute…");
    try {
      const site = await siteFor(c), mm = MomCore.months(today()), terms = brandTerms(c);
      const d = await api.fn("qc", { step: "googleMom", refresh_token: S.google.refresh_token, site, brand: terms, months: [mm.cur, mm.prev] });
      const data = { type: "mom", site, terms, months: d.months, totals: d.totals, pages: trim(d.pages), queries: trim(d.queries), nbPages: trim(d.nbPages), nbQueries: trim(d.nbQueries), pulled_by: S.user.name, pulled_at: new Date().toISOString() };
      const old = mine(c, "snap").find((r) => r.data.type === "mom" && r.data.months[0].start === mm.cur.start);
      if (old) await saveOp(old.id, data); else await addOp(c, "snap", mm.cur.start.slice(0, 7), data);
      const mo = momOf(c), first = mo ? MomCore.insights(mo)[0] : null;
      logEvent(c, `MoM analysis pulled for ${MomCore.label(mm.cur)}${first ? ": " + first.text : ""}`, "mom");
      render();
    } catch (e) { btn.disabled = false; say(e.message); }
  }
  function momBook(c) {
    const mo = momOf(c), tabs = MomCore.sheets(mo), wb = XLSX.utils.book_new(), km = model(c).kpis;
    // First tab: targets against what happened, for each half of search.
    const tv = [["Targets vs actual", mo.curLabel], [], ["Scope", "Metric", "Target", "Actual", "Last month", "Change", "Status"]];
    O.SCOPES.forEach((sc) => O.KPIS.forEach((k) => { const v = mo.totals[sc][0][k], b = mo.totals[sc][1][k], t = km.find((x) => x.scope === sc && x.kpi === k);
      tv.push([SCOPE_NAME[sc], KPI_NAME[k], t ? kpiShow(k, t.target) : "", kpiShow(k, v), kpiShow(k, b), k === "position" ? `${(b - v) > 0 ? "+" : ""}${(b - v).toFixed(1)} places` : b ? `${((v - b) / b * 100).toFixed(1)}%` : "", t ? (t.ok ? "On target" : t.ok === false ? "Below target" : "") : "No target"]); }));
    const tws = XLSX.utils.aoa_to_sheet(tv); tws["!cols"] = [{ wch: 14 }, { wch: 18 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 14 }]; XLSX.utils.book_append_sheet(wb, tws, "Targets vs actual");
    Object.entries(tabs).forEach(([name, aoa]) => { const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws["!cols"] = [{ wch: name === "Summary" ? 34 : 60 }, { wch: 16 }].concat(Array(13).fill({ wch: 13 })); XLSX.utils.book_append_sheet(wb, ws, name); });
    return { wb, name: `${c} MoM Analysis - ${mo.curLabel.replace(/\s+\d{2}$/, "")}.xlsx`.replace(/[^\w .()-]/g, ""), mo };
  }
  async function mailMom(c, btn) {
    const st = document.getElementById("mom-" + cid(c)), say = (t) => { if (st) st.textContent = t; };
    const to = ((document.querySelector(`[data-mom-to="${CSS.escape(cid(c))}"]`) || {}).value || "").trim();
    if (!to) return say("Type who it goes to first.");
    if (to !== (brandOf(c).reportTo || "")) saveBrand(c, "reportTo", to);
    const { wb, name, mo } = momBook(c), lines = MomCore.insights(mo).map((x) => x.text), subject = `${c}: SEO month on month, ${mo.curLabel} vs ${mo.prevLabel}`;
    if (!(window.VAKIL_CONFIG || {}).MAIL) {
      XLSX.writeFile(wb, name);
      location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.map((l) => "• " + l).join("\n") + "\n\nThe full analysis is in the attached Excel file.")}`;
      return toast("Email is not set up on the server yet, so the Excel was downloaded and a draft opened in your mail app. Attach the file and send.");
    }
    btn.disabled = true; say("Sending…");
    try { const file = XLSX.write(wb, { bookType: "xlsx", type: "base64" });
      const r = await api.fn("send-report", { to, subject, intro: `Search Console month on month for ${c}: ${mo.curLabel} against ${mo.prevLabel}.`, lines, file, filename: name });
      logEvent(c, `MoM report emailed to ${(r.to || [to]).join(", ")}`, "mom"); toast(`MoM report sent to ${(r.to || [to]).join(", ")}.`); }
    catch (e) { toast("Not sent: " + e.message); }
    btn.disabled = false;
  }

  /* ---------- the client page: health, scope and month plan ---------- */
  const fmtItems = (s) => (s.items || []).map((i) => [`${i.name} ${i.count}`, i.owner, i.line, i.files && i.files !== O.defaultFiles(i.name, i.count) ? `${i.files} files` : ""].filter(Boolean).join(" | ")).join("\n");
  const fmtLines = (s) => (s.lines || []).map((l) => `${l.name} | ${l.amount} | ${l.rule === "signoff" ? "on sign-off" : "monthly"}`).join("\n");
  function readScope(work, money) {
    const items = String(work || "").split(/\n+/).map((l) => { const [head, ...rest] = l.split("|").map((x) => x.trim()); const p = O.parseScope(head)[0]; if (!p) return null;
      const ft = rest.find((x) => /^\d+\s*files?$/i.test(x)), other = rest.filter((x) => x && x !== ft);
      return { name: p.name, count: p.count, files: ft ? Number(ft.match(/\d+/)[0]) : O.defaultFiles(p.name, p.count), owner: other[0] || "", line: other[1] || "", due: 25 }; }).filter(Boolean);
    const lines = String(money || "").split(/\n+/).map((l) => { const [name, amt, rule] = l.split("|").map((x) => (x || "").trim()); const amount = Number(String(amt || "").replace(/[^\d.]/g, ""));
      return name && amount > 0 ? { name, amount, rule: /sign/i.test(rule || "") ? "signoff" : "monthly" } : null; }).filter(Boolean);
    return { items, lines };
  }
  function healthCard(c) {
    const m = model(c, perNow());
    if (!m.setUp) return `<div class="card"><h2>${esc(c)}: health</h2><p class="small muted">No scope yet. Put what ${esc(c)} is owed each month in the scope below, and the plan, billing and health follow from it.</p></div>`;
    const ev = mine(c, "event").map((r) => r.data).filter((d) => d.text && !(d.type === "note" && "source" in d) && !(d.type === "recovery" && Array.isArray(d.actions)) && !["upsell", "ratecard"].includes(d.type)).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 6);
    return `<div class="card"><div class="row" style="justify-content:flex-start;gap:18px;align-items:center">${scoreRing(m.health.score, ringTone(m.health.band), 104)}
      <div class="stack" style="gap:6px;flex:1;min-width:240px"><h2 style="margin:0">${esc(c)} <span class="pill ${BAND_TONE[m.health.band]}">${m.health.band}</span> ${sample()}</h2>
        <div class="small"><span class="mono">100</span>${m.health.reasons.map((r) => ` <span class="mono crit-t">${r.pts}</span> ${esc(r.text)}`).join(" ·")} = <b class="mono">${m.health.score}</b></div>
        <span class="small muted">85 and up Healthy, 70 to 84 Attention, 50 to 69 High Risk, below 50 Critical. Each point traces to the month plan, a QC run, a billing line, Search Console or a client note. <a href="#risk">Evidence and recovery plans in Risk Intelligence</a>.</span></div></div>
      ${ev.length ? `<details class="small" style="margin-top:8px"><summary>Timeline</summary><ul style="margin:6px 0;padding-left:18px">${ev.map((e) => `<li>${esc(fmtD(String(e.at).slice(0, 10), true))}: ${esc(e.text)}${e.by ? ` — ${esc(e.by)}` : ""}</li>`).join("")}</ul></details>` : ""}</div>`;
  }
  function scopeCard(c) {
    const sc = scopes(c, O.nextPeriod(perNow())), a = sc.approved, p = sc.pending, d = p ? O.scopeDiff(a || {}, p) : null, cur = O.money, mny = cMeta(c).currency;
    const table = (s) => `<div class="scroll"><table><thead><tr><th>Work</th><th>Each month</th><th>Files</th><th>Owner</th><th>Billing line</th></tr></thead><tbody>${(s.items || []).map((i) => `<tr><td><b>${esc(i.name)}</b></td><td>${i.count}</td><td>${i.files || O.defaultFiles(i.name, i.count)}</td><td class="small">${esc(i.owner || "Account manager")}</td><td class="small">${esc(i.line || "—")}</td></tr>`).join("")}</tbody></table></div>
      ${(s.lines || []).length ? `<p class="small" style="margin-top:6px">${s.lines.map((l) => `<b>${esc(l.name)}</b> ${cur(l.amount, mny)} ${l.rule === "signoff" ? "on sign-off" : "monthly"}`).join(" · ")} = <b>${cur(s.lines.reduce((t, l) => t + l.amount, 0), mny)}</b> a month</p>` : `<p class="small muted">No billing lines yet, so Billing has nothing to track for this client.</p>`}`;
    const ed = S.opsEdit === c, base = p || a || { items: [], lines: [] };
    return `<div class="card"><div class="row"><h2>Scope${a ? (a.fromProfile ? ", from the client profile" : ` v${a.version}, approved${a.approved_by ? ` by ${esc(a.approved_by)}` : ""}`) : ""}</h2>
      ${ed ? "" : `<button type="button" data-act="opsEditScope" data-id="${esc(c)}">${p ? "Edit the draft" : "New version"}</button>`}</div>
      ${a ? table(a) : `<p class="small muted">No scope yet.</p>`}
      ${p && !ed ? `<div class="alertbox info" style="margin-top:10px"><b>Draft v${p.version} is waiting for approval</b>${p.note ? `<span class="small">${esc(p.note)}</span>` : ""}
        <span class="small">${d.changes.map((x) => `${esc(x.name)} ${x.from} → ${x.to} (${x.to > x.from ? "+" : ""}${x.to - x.from})`).join(" · ") || "Same work"} · Fee ${cur(d.feeFrom, mny)} → ${cur(d.feeTo, mny)}</span>
        <span class="small muted">Nothing changes until it is approved. Approved, it applies from ${esc(perName(planOf(c, perNow()).length ? O.nextPeriod(perNow()) : perNow()))}${planOf(c, perNow()).length ? `, because ${esc(perName(perNow()))} already has its plan` : ""}.</span>
        <div class="row" style="justify-content:flex-start;gap:8px"><button type="button" class="primary" data-act="opsApprove" data-id="${esc(c)}">Approve v${p.version}</button></div></div>` : ""}
      ${ed ? scopeForm(c) : ""}</div>`;
  }
  // The scope editor: a tick-list of the usual services, each with how many a month, in how many files, who owns it
  // and which billing line it bills to; then the billing lines. It can be filled from a scope-of-work file or link.
  function formFrom(c) {
    const sc = scopes(c, O.nextPeriod(perNow())), base = sc.pending || sc.approved || { items: [], lines: [] };
    const items = (base.items || []).map((i) => ({ on: true, name: i.name, count: i.count, files: i.files || O.defaultFiles(i.name, i.count), owner: i.owner || "", line: i.line || "" }));
    O.SERVICES.forEach(([n]) => { if (!items.some((i) => i.name.toLowerCase() === n.toLowerCase())) items.push({ on: false, name: n, count: "", files: "", owner: "", line: "" }); });
    return { client: c, items, lines: (base.lines || []).map((l) => Object.assign({}, l)), note: sc.pending ? sc.pending.note || "" : "" };
  }
  // A scope-of-work file is the whole scope: what it does not list is unticked, and its fees replace the billing lines.
  function fillForm(f, got, from) {
    if (got.items.length) f.items.forEach((i) => { i.on = false; });
    if (got.lines.length) f.lines = [];
    got.items.forEach((g) => { const x = f.items.find((i) => i.name.toLowerCase() === g.name.toLowerCase());
      if (x) Object.assign(x, { on: true, count: g.count, files: g.files, owner: g.owner || x.owner, line: g.line || x.line }); else f.items.unshift(Object.assign({ on: true }, g)); });
    got.lines.forEach((g) => { const x = f.lines.find((l) => l.name.toLowerCase() === g.name.toLowerCase()); if (x) Object.assign(x, g); else f.lines.push(Object.assign({}, g)); });
    if (!f.note) f.note = `From ${from}`;
    return got.items.length;
  }
  function scopeForm(c) {
    if (!S.scopeForm || S.scopeForm.client !== c) S.scopeForm = formFrom(c);
    const f = S.scopeForm, ln = f.lines.map((l) => l.name).filter(Boolean), on = f.items.filter((i) => i.on).length;
    const inp = (k, i, field, v, attrs) => `<input data-act="scf" data-k="${k}" data-i="${i}" data-f="${field}" value="${esc(v == null ? "" : v)}" ${attrs || ""}>`;
    return `<div class="scopeform">
      <div class="importbox"><b>Fill it from the scope of work</b>
        <div class="row" style="justify-content:flex-start;gap:8px;flex-wrap:wrap"><label class="btn-like">Choose a file<input type="file" id="scImportFile" accept=".xlsx,.xls,.csv,.docx,.pptx,.pdf" hidden></label>
          <span class="linkrow" style="flex:1;min-width:300px;gap:6px"><input id="scImportLink" type="url" placeholder="Or paste a Google Sheets, Docs, Drive, SharePoint or OneDrive link" aria-label="Link to the scope of work"><button type="button" data-act="scfImport">Read it</button></span></div>
        <span class="small muted">Excel, CSV, Word, PowerPoint or PDF. The services, counts, owners and fees it finds are ticked below for you to check. Nothing is saved until you press Save as draft.</span>
        <span class="small" id="scImportStatus" role="status"></span></div>
      <h3 style="margin:14px 0 6px">Services each month <span class="small muted" style="font-weight:400">${on} ticked</span></h3>
      <div class="scroll"><table class="svc"><thead><tr><th></th><th>Service</th><th>Each month</th><th>Files</th><th>Owner</th><th>Billing line</th></tr></thead><tbody>
      ${f.items.map((it, i) => `<tr class="${it.on ? "on" : ""}"><td><input type="checkbox" data-act="scf" data-k="items" data-i="${i}" data-f="on" ${it.on ? "checked" : ""} aria-label="${esc(it.name)}"></td>
        <td>${it.custom ? inp("items", i, "name", it.name, 'placeholder="Service name"') : `<b>${esc(it.name)}</b>`}</td>
        <td>${inp("items", i, "count", it.count, 'type="number" min="1" max="999" style="width:84px"')}</td>
        <td>${inp("items", i, "files", it.files, `type="number" min="1" max="31" style="width:74px" placeholder="${it.count ? O.defaultFiles(it.name, Number(it.count)) : ""}"`)}</td>
        <td>${inp("items", i, "owner", it.owner, 'placeholder="Account manager"')}</td>
        <td><select data-act="scf" data-k="items" data-i="${i}" data-f="line"><option value="">\u2014</option>${ln.map((n) => `<option ${n === it.line ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table></div>
      <button type="button" class="link" data-act="scfAddItem">+ Add another service</button>
      <h3 style="margin:14px 0 6px">Billing lines</h3>
      <div class="scroll"><table class="svc"><thead><tr><th>Name</th><th>Fee</th><th>Bills when</th><th></th></tr></thead><tbody>
      ${f.lines.map((l, i) => `<tr class="on"><td>${inp("lines", i, "name", l.name, 'placeholder="SEO retainer"')}</td><td>${inp("lines", i, "amount", l.amount, 'type="number" min="0" style="width:120px" placeholder="70000"')}</td>
        <td><select data-act="scf" data-k="lines" data-i="${i}" data-f="rule"><option value="monthly" ${l.rule !== "signoff" ? "selected" : ""}>Every month</option><option value="signoff" ${l.rule === "signoff" ? "selected" : ""}>When its files are signed off</option></select></td>
        <td><button type="button" class="link" data-act="scfDelLine" data-i="${i}">Remove</button></td></tr>`).join("") || `<tr><td colspan="4" class="small muted">No billing lines yet.</td></tr>`}</tbody></table></div>
      <button type="button" class="link" data-act="scfAddLine">+ Add a billing line</button>
      <label style="margin-top:12px">What changed, and why<input data-act="scf" data-k="note" value="${esc(f.note)}" maxlength="300" placeholder="Client asked for 5 more blogs from next month"></label>
      <div class="row" style="justify-content:flex-start;gap:8px;margin-top:10px"><button type="button" class="primary" data-act="opsSaveScope" data-id="${esc(c)}">Save as draft</button><button type="button" data-act="opsCancelScope">Cancel</button></div></div>`;
  }
  async function importScope(file, link) {
    const st = document.getElementById("scImportStatus"), say = (t) => { if (st) st.textContent = t; }, f = S.scopeForm; if (!f) return;
    say("Reading\u2026");
    try {
      let bytes = null, text = "", name = file ? file.name : link;
      if (file) bytes = new Uint8Array(await file.arrayBuffer());
      else if (/^https:\/\/docs\.google\.com\/(document|presentation)\//i.test(link) && !/rtpof=true/.test(link)) text = (await api.fn("qc", { step: "read", url: link })).text || "";
      else { const x = await api.fn("fetch-sheet", { url: link, format: /spreadsheets/.test(link) ? "xlsx" : undefined }), bin = atob(x.base64); bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        if (/csv|text\/plain/i.test(x.contentType || "")) { text = new TextDecoder().decode(bytes); bytes = null; } name = x.name || name; }
      let got = { items: [], lines: [] };
      if (bytes && /\.csv$/i.test(name)) { text = new TextDecoder().decode(bytes); bytes = null; }
      if (bytes) { const doc = /\.(xlsx|xls)$/i.test(name) ? null : await anyDoc(bytes, "").catch(() => null);
        if (doc && doc.text) got = O.scopeFromText(doc.text);
        else { const wb = XLSX.read(bytes, { type: "array" });
          for (const n of wb.SheetNames) { const g = O.scopeFromTable(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: "" })); if (g.items.length > got.items.length) got = g; } } }
      else if (text) got = /,|\t/.test(text.split("\n")[0] || "") ? O.scopeFromTable(textToAoa(text)) : O.scopeFromText(text);
      const n = fillForm(f, got, String(name || "the file").replace(/^.*[\\/]/, "").slice(0, 80));
      render();
      toast(n ? `${plural(n, "service", "services")} and ${plural(got.lines.length, "billing line", "billing lines")} filled in. Check them, then save.` : "No services with a monthly number were found in that file. Tick them below instead.");
    } catch (e) { say(e.message); }
  }
  function planCard(c) {
    const period = per(), m = model(c, period), a = m.scope.approved;
    return `<div class="card"><div class="row"><h2>${esc(perName(period))} plan</h2>${monthPicker("opsPer")}</div>
      ${m.items.length ? `<div class="scroll"><table><thead><tr><th>File</th><th>Owner</th><th>Due</th><th>Status</th><th>QC</th></tr></thead><tbody>${m.items.map((i) => `<tr><td><b>${esc(i.name)}</b></td><td class="small">${esc(i.owner || "—")}</td><td class="small">${esc(fmtD(i.due, true))}</td><td>${pill(i.status)}</td><td class="small">${i.run ? esc(i.run.name) : "—"}</td></tr>`).join("")}</tbody></table></div>`
        : a ? `<p class="small muted">No plan for ${esc(perName(period))} yet.</p><button type="button" class="primary" data-act="opsBuild" data-id="${esc(c)}">Build the ${esc(perName(period))} plan from scope v${a.version}</button>` : `<p class="small muted">Approve a scope first.</p>`}</div>`;
  }
  const _hub = window.hubHtml;
  // On the client page: health first, then the scope and this month's plan, then the brand.
  window.hubHtml = (c) => (c ? missingBanner() + healthCard(c) + scopeCard(c) + planCard(c) : "") + _hub(c);
  window.scopeHtml = () => "";

  async function buildPlan(c) {
    const period = per(), sc = scopes(c, period); if (!sc.approved || planOf(c, period).length) return;
    const plan = O.buildPlan(sc.approved, period, cMeta(c).account_manager || "", today());
    for (const it of plan) await addOp(c, "plan", period, it);
    logEvent(c, `${perName(period)} plan built: ${plural(plan.length, "file", "files")} from ${sc.approved.fromProfile ? "the client profile" : "scope v" + sc.approved.version}`, "plan");
  }

  /* ---------- events ---------- */
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-act]"); if (!b || !/^(ops|scf)/.test(b.dataset.act)) return;
    const a = b.dataset.act, id = b.dataset.id;
    if (a === "opsGo") { if (b.dataset.client) { S.histClient = b.dataset.client; S.opsClient = id === "board" ? b.dataset.client : S.opsClient; } location.hash = "#" + id; return; }
    if (a === "opsAsk") { S.askQ = ($("#askBox") || {}).value || ""; render(); return; }
    if (a === "opsAskChip") { S.askQ = id; render(); return; }
    if (a === "opsBuild") { b.disabled = true; return guard(() => buildPlan(id)); }
    if (a === "opsBuildAll") { b.disabled = true; return guard(async () => { for (const c of S.clients) await buildPlan(c); }); }
    if (a === "opsSent") return guard(async () => { const d = rowData(id); await saveOp(id, Object.assign({}, d, { status: "sent", sent_at: today(), sent_by: S.user.name }));
      const c = (rows().find((r) => r.id === id) || {}).client_id; const name = S.clients.find((x) => cid(x) === c); if (name) logEvent(name, `${d.name} sent to the client`, "sent"); await sync(); });
    if (a === "opsUnsent") return guard(() => saveOp(id, Object.assign({}, rowData(id), { status: "planned", sent_at: "" })));
    if (a === "opsCheck") { const d = rowData(id), r = rows().find((x) => x.id === id), c = S.clients.find((x) => cid(x) === r.client_id);
      S.sheet = blankSheet(); S.sheet.client = c; S.sheet.name = d.name; location.hash = "#gate"; return; }
    if (a === "opsOpenRun") { ev.preventDefault(); openRun(id, null).then(() => { location.hash = "#gate"; }); return; }
    if (a === "opsInv") return guard(async () => { const [c, line] = id.split("|"), period = per(), m = model(c, period), l = m.lines.find((x) => x.name === line); if (!l) return;
      const to = b.dataset.to, no = (document.querySelector(`[data-inv-no="${CSS.escape(id)}"]`) || {}).value || "";
      if (to === "raised" && !no.trim()) { toast("Type the invoice number first."); return; }
      const data = Object.assign({ line, amount: l.amount, ready_at: today() }, l.invoice || {}, { stage: to, [to + "_at"]: today(), [to + "_by"]: S.user.name }, to === "raised" ? { number: no.trim() } : {});
      if (l.invoice) await saveOp(l.invoice.id, data); else await addOp(c, "invoice", period, data);
      logEvent(c, { draft: `Invoice for ${line} drafted`, approved: `Invoice for ${line} approved by finance`, raised: `Invoice ${no.trim()} raised for ${line}`, paid: `Invoice for ${line} paid` }[to], "bill"); });
    if (a === "opsEditScope") { S.opsEdit = id; S.scopeForm = null; render(); return; }
    if (a === "opsCancelScope") { S.opsEdit = null; S.scopeForm = null; render(); return; }
    if (a === "scfAddItem") { S.scopeForm.items.push({ on: true, custom: true, name: "", count: "", files: "", owner: "", line: "" }); render(); return; }
    if (a === "scfAddLine") { S.scopeForm.lines.push({ name: "", amount: "", rule: "monthly" }); render(); return; }
    if (a === "scfDelLine") { const l = S.scopeForm.lines.splice(Number(b.dataset.i), 1)[0]; S.scopeForm.items.forEach((i) => { if (l && i.line === l.name) i.line = ""; }); render(); return; }
    if (a === "scfImport") { const v = ($("#scImportLink") || {}).value || ""; if (!/^https:\/\//.test(v.trim())) { toast("Paste the link first."); return; } importScope(null, v.trim()); return; }
    if (a === "opsSaveScope") return guard(async () => { const f = S.scopeForm, sc = scopes(id);
      const items = f.items.filter((i) => i.on && Number(i.count) > 0 && String(i.name).trim()).map((i) => ({ name: String(i.name).trim().slice(0, 60), count: Math.round(Number(i.count)),
        files: Math.max(1, Math.min(31, Number(i.files) || O.defaultFiles(i.name, Number(i.count)))), owner: String(i.owner || "").trim(), line: i.line || "", due: 25 }));
      const lines = f.lines.filter((l) => String(l.name || "").trim() && Number(l.amount) > 0).map((l) => ({ name: String(l.name).trim().slice(0, 60), amount: Number(l.amount), rule: l.rule === "signoff" ? "signoff" : "monthly" }));
      if (!items.length) { toast("Tick at least one service and say how many a month."); return; }
      const s = { items, lines };
      const data = Object.assign({ version: Math.max(0, ...sc.all.map((v) => v.version || 0)) + (sc.pending ? 0 : 1) || 1, status: "draft", note: String(f.note || "").trim() }, s);
      if (sc.pending) await saveOp(sc.pending.id, Object.assign({}, sc.pending, data, { version: sc.pending.version })); else await addOp(id, "scope", null, data);
      S.scopeForm = null;
      S.opsEdit = null; logEvent(id, `Scope v${sc.pending ? sc.pending.version : data.version} drafted`, "scope"); });
    if (a === "opsApprove") return guard(async () => { const p = scopes(id).pending; if (!p) return; const fromNow = !planOf(id, perNow()).length;
      await saveOp(p.id, Object.assign({}, rowData(p.id), { status: "approved", approved_by: S.user.name, approved_at: today(), effective: fromNow ? perNow() : O.nextPeriod(perNow()) }));
      logEvent(id, `Scope v${p.version} approved`, "scope"); });
    if (a === "opsPull") { pull(id, b); return; }
    if (a === "opsMom") { pullMom(id, b); return; }
    if (a === "opsMomXlsx") { const { wb, name } = momBook(id); XLSX.writeFile(wb, name); return; }
    if (a === "opsMomMail") { mailMom(id, b); return; }
  });
  document.addEventListener("change", (ev) => {
    const t = ev.target;
    if (t.id === "opsPer") { S.opsPer = t.value; render(); }
    else if (t.id === "opsClient") { S.opsClient = t.value; render(); }
    else if (t.id === "opsOnly") { S.opsOnly = t.checked; render(); }
    else if (t.id === "opsRole") { try { localStorage.setItem(ROLE_KEY, t.value); } catch (e) { /* ignore */ } render(); }
    else if (t.dataset && t.dataset.act === "opsLink" && t.value) guard(() => saveOp(t.dataset.id, Object.assign({}, rowData(t.dataset.id), { run_id: t.value })));
    else if (t.dataset && t.dataset.act === "opsTarget") { const c = t.dataset.client, key = t.dataset.id, raw = t.value.trim(), v = raw === "" ? null : Number(raw) / (/ctr$/.test(key) ? 100 : 1);
      guard(async () => { const r = mine(c, "kpi")[0], tg = (r ? r.data.targets || [] : []).filter((x) => x.kpi !== key).concat(v == null || isNaN(v) ? [] : [{ kpi: key, target: v }]);
        if (r) await saveOp(r.id, { targets: tg }); else await addOp(c, "kpi", null, { targets: tg }); }); }
  });
  // The scope form keeps what is typed without drawing the page again; a tick, a choice or a renamed line redraws it.
  const scf = (t, redraw) => { const f = S.scopeForm; if (!f || !t.dataset || t.dataset.act !== "scf") return;
    const k = t.dataset.k, fld = t.dataset.f, v = t.type === "checkbox" ? t.checked : t.value;
    if (k === "note") { f.note = v; return; }
    const row = f[k][Number(t.dataset.i)]; if (!row) return; const old = row[fld]; row[fld] = v;
    if (k === "items" && (fld === "count" || fld === "owner") && v !== "" && !row.on) { row.on = true; redraw = true; }
    if (k === "lines" && fld === "name") f.items.forEach((i) => { if (i.line && i.line === old) i.line = v; });
    if (redraw) renderSoon(); };   // never inside a redraw: a box losing focus while the page is replaced fires change
  document.addEventListener("input", (ev) => scf(ev.target, false));
  document.addEventListener("change", (ev) => { const t = ev.target;
    if (t.id === "scImportFile" && t.files && t.files[0]) { importScope(t.files[0], ""); return; }
    if (t.dataset && t.dataset.act === "scf") scf(t, t.type === "checkbox" || t.tagName === "SELECT" || (t.dataset.k === "lines" && t.dataset.f === "name")); });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && ev.target && ev.target.id === "askBox") { ev.preventDefault(); S.askQ = ev.target.value; render(); } });
  window.addEventListener("hashchange", () => { if (/^#(today|board|billing)/.test(location.hash)) sync().then(() => { if (S.user) render(); }); });

  window.opsBadge = () => { try { return models().filter((m) => m.setUp).flatMap((m) => m.actions).filter((a) => a.level === "critical").length; } catch (e) { return 0; } };
  window.PerformIQOps = { model, models, scopes, sync, readScope, momOf, targetsOf, mine, addOp, saveOp, logEvent, siteFor, momBook, kpiShow, KPI_NAME, askAnswer, ASK };
})();
