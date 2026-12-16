// GARUD Upsell Intelligence and Client Risk Intelligence: the screens. The rules are in intel-core.js.
// Loaded after ops.js and reports.js. Uses the same ops table as 2.0, as "event" rows with their own type:
//   note      a client email, call or meeting note, or a competitor note      {type, source, at, text, by, ai}
//   upsell    an opportunity someone has acted on                            {type, key, client, service, stage, value, history, ...}
//   recovery  a recovery plan for a client at risk                            {type, title, status, actions: [{id, text, owner, due, done}]}
//   ratecard  the agency's monthly rate for each service                      {type, rates, by, at}
// No new table and no change to an existing one. Nothing here sends anything to a client or changes a scope by itself:
// a won opportunity becomes a draft scope, which goes through the normal approval.
(function () {
  "use strict";
  const I = window.IntelCore, O = window.OpsCore, X = () => window.PerformIQOps;
  if (!I || !O) return;

  /* ---------- navigation ---------- */
  const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  Object.assign(IC, {
    upsell: SVG('<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>'),
    risk: SVG('<path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z"/><path d="M12 8v5M12 16h.01"/>'),
    rates: SVG('<path d="M20 12l-8 8-9-9V3h8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
  });
  const at = (k) => NAV.findIndex((n) => n[0] === k);
  if (at("upsell") < 0) NAV.splice(at("pulse") + 1, 0, ["upsell"], ["risk"]);
  if (at("rates") < 0) NAV.splice(at("checks") + 1, 0, ["rates"]);
  Object.assign(TITLES, { upsell: "Upsell Intelligence", risk: "Risk Intelligence", rates: "Rate card" });

  /* ---------- data ---------- */
  const allRows = () => S.opsRows || [];
  // A record is known by its type and by the field only that record has, so a timeline line can never be mistaken for one.
  const SHAPE = { note: (d) => typeof d.text === "string" && "source" in d, upsell: (d) => typeof d.key === "string", recovery: (d) => Array.isArray(d.actions), ratecard: (d) => d.rates && typeof d.rates === "object" };
  const isRec = (d, type) => d && d.type === type && SHAPE[type](d);
  const evOf = (c, type) => X().mine(c, "event").filter((r) => isRec(r.data, type)).map((r) => Object.assign({ id: r.id }, r.data));
  const cname = (id) => S.clients.find((c) => S.clientIds[c] === id);
  const SERVICE_NAMES = O.SERVICES.map((s) => s[0]);
  const svcOf = (t) => O.serviceOf(t);
  function notesOf(c) {
    return evOf(c, "note").map((n) => Object.assign(n, { facts: I.noteFacts(n, svcOf) })).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }
  // The newest rate card in the workspace. It is agency-wide, so whichever client row it was saved on does not matter.
  function rateRow() { return allRows().filter((r) => r.kind === "event" && isRec(r.data, "ratecard")).sort((a, b) => String(a.data.at).localeCompare(String(b.data.at))).pop() || null; }
  const rates = () => (rateRow() || { data: { rates: {} } }).data.rates || {};
  const recoveries = (c) => evOf(c, "recovery").sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const openPlan = (c) => recoveries(c).find((p) => p.status !== "resolved") || null;
  const auditOf = (c) => { const r = X().mine(c, "snap").filter((x) => x.data.type === "audit").sort((a, b) => String(a.data.at).localeCompare(String(b.data.at))).pop(); return r ? r.data.audit : null; };
  const scopeServices = (m) => ((m.scope && m.scope.approved && m.scope.approved.items) || []).map((i) => svcOf(i.name) || i.name);

  function riskOf(m) {
    const c = m.name;
    const invoices = X().mine(c, "invoice").map((r) => Object.assign({ id: r.id }, r.data));
    const repeats = processFailures().filter((p) => p.client === c && (S.proc[p.key] || "Open") !== "Fixed").map((p) => ({ name: (p.check && (p.check.name || p.check.id)) || "A check", runs: p.runs }));
    return I.risk({ health: m.baseHealth || m.health, items: m.items, lines: m.lines, invoices, kpis: m.kpis, drop: m.drop, mom: m.mom, repeats,
      notes: notesOf(c), today: today(), terms: cMeta(c).payment_terms, am: m.am });
  }
  function oppsOf(c, m) {
    m = m || X().model(c);
    const found = m.setUp ? I.upsells({ client: c, scope: scopeServices(m), audit: auditOf(c), mom: m.mom, notes: notesOf(c), risk: m.health, rates: rates(), today: today() }) : [];
    return I.mergeOpps(found, evOf(c, "upsell")).map((o) => Object.assign(o, { am: m.am }));
  }
  const allOpps = () => S.clients.flatMap((c) => oppsOf(c));
  const OPEN = ["identified", "review", "proposal", "negotiation"];

  // Extra rows for the Command Centre queue.
  function actionsOf(m) {
    const out = [], c = m.name, r = m.health, plan = openPlan(c);
    if ((r.band === "Critical" || r.band === "High Risk") && !plan) out.push({ client: c, level: r.band === "Critical" ? "critical" : "high", kind: "risk",
      text: `${r.band} (score ${r.score}) and no recovery plan yet. Biggest reason: ${r.reasons[0] ? r.reasons[0].text : "see Risk Intelligence"}.`, owner: m.am || "Account manager", roles: ["am", "lead"], to: "risk", src: "Risk Intelligence" });
    if (plan) plan.actions.filter((a) => !a.done && a.due && a.due < today()).forEach((a) => out.push({ client: c, level: "high", kind: "recovery",
      text: `Recovery action overdue: ${a.text}`, owner: a.owner, roles: ["am", "lead", "seo"], to: "risk", src: "Recovery plan" }));
    oppsOf(c, m).filter((o) => o.stage === "identified" && o.priority === "High").slice(0, 2).forEach((o) => out.push({ client: c, level: "low", kind: "upsell",
      text: `Upsell to review: ${o.service}${o.value ? ` (${O.money(o.value)} a month)` : ""}. ${o.signals.includes("ask") ? "The client asked for it." : ""}`.trim(), owner: m.am || "Account manager", roles: ["am", "lead"], to: "upsell", src: "Upsell Intelligence" }));
    return out;
  }

  /* ---------- writes ---------- */
  const addEv = (c, data) => X().addOp(c, "event", null, data);
  const saveEv = (id, data) => X().saveOp(id, data);
  const rowData = (id) => (allRows().find((r) => r.id === id) || {}).data || {};
  const guard = async (fn) => { try { await fn(); } catch (e) { toast("Could not save: " + e.message); } render(); };
  const by = () => (S.user ? S.user.name : "");
  const nowIso = () => new Date().toISOString();

  /* ---------- small parts ---------- */
  const BAND_TONE = { Healthy: "good", Attention: "warn", "High Risk": "crit", Critical: "crit" };
  const RING = { Healthy: "pass", Attention: "fix", "High Risk": "false_flag", Critical: "false_flag" };
  const PRI = { High: "crit", Medium: "warn", Low: "neutral" };
  const tile = (l, n, s, tone) => `<div class="card tile"${tone ? ` data-tone="${tone}"` : ""}><span class="l">${esc(l)}</span><div class="row"><span class="n">${n}</span></div><span class="small muted">${s}</span></div>`;
  const evList = (ev) => ev && ev.length ? `<ul class="evlist">${ev.map((e) => `<li><a href="#${esc(e.to || "today")}" data-act="intGo" data-id="${esc(e.to || "today")}">${esc(e.text)}</a></li>`).join("")}</ul>` : `<span class="small muted">No evidence stored.</span>`;
  const sample = () => api.kind === "demo" ? `<span class="pill neutral" title="Fictional clients and numbers">Sample data</span>` : "";
  const clientPick = (id, v, all) => `<label class="small" style="min-width:220px">Client<select id="${id}"><option value="all">${all || "All clients"}</option>${S.clients.map((c) => `<option ${c === v ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>`;
  const guardBanner = (t) => `<div class="alertbox info intelnote"><b>People decide, GARUD records</b><span class="small">${t}</span></div>`;

  /* ---------- Command Centre cards ---------- */
  function todayCards(on) {
    const risky = on.filter((m) => m.health.band === "Critical" || m.health.band === "High Risk").sort((a, b) => a.health.score - b.health.score).slice(0, 3);
    const opps = on.flatMap((m) => oppsOf(m.name, m)).filter((o) => OPEN.includes(o.stage)).sort((a, b) => ({ High: 0, Medium: 1, Low: 2 })[a.priority] - ({ High: 0, Medium: 1, Low: 2 })[b.priority] || (b.value || 0) - (a.value || 0));
    const top = opps.slice(0, 3), pv = I.pipelineValue(opps);
    return `<div class="grid g2 intelcards">
      <div class="card"><div class="row"><h2>Clients at risk</h2><a href="#risk" class="small">Risk Intelligence</a></div>
        ${risky.length ? risky.map((m) => `<div class="intelrow">${scoreRing(m.health.score, RING[m.health.band], 44)}<span class="what"><span class="nm"><b>${esc(m.name)}</b> <span class="pill ${BAND_TONE[m.health.band]}">${m.health.band}</span> <span class="mono small">${m.health.score}</span></span>
          <span class="small muted">${esc((m.health.reasons[0] || {}).text || "")}${m.health.reasons.length > 1 ? ` and ${m.health.reasons.length - 1} more` : ""} · ${openPlan(m.name) ? "recovery plan in progress" : "no recovery plan yet"}</span></span></div>`).join("")
          : `<p class="small muted">No client is High Risk or Critical.</p>`}</div>
      <div class="card"><div class="row"><h2>Top upsell opportunities</h2><a href="#upsell" class="small">Upsell Intelligence</a></div>
        ${top.length ? top.map((o) => `<div class="intelrow"><span class="pill ${PRI[o.priority]}">${o.priority}</span><span class="what"><span class="nm"><b>${esc(o.client)}: ${esc(o.service)}</b>${o.value ? ` <span class="mono">${O.money(o.value)}</span><span class="small muted"> a month</span>` : ""}</span>
          <span class="small muted">${esc(o.reason)}</span></span></div>`).join("") + `<p class="small muted" style="margin-top:6px">${plural(opps.length, "open opportunity", "open opportunities")}, ${O.money(pv)} a month in the pipeline.</p>`
          : `<p class="small muted">Nothing to propose right now. Opportunities come from the scope, the GSC audit, MoM pulls and client notes.</p>`}</div></div>`;
  }

  /* ---------- Risk Intelligence ---------- */
  V.risk = () => {
    const ms = X().models().filter((m) => m.setUp).sort((a, b) => a.health.score - b.health.score), f = S.riskClient || "all";
    const n = (b) => ms.filter((m) => m.health.band === b).length;
    const shown = ms.filter((m) => f === "all" || m.name === f);
    return `<div class="grid g4">${tile("Critical", n("Critical"), "below 50", n("Critical") ? "crit" : "")}${tile("High Risk", n("High Risk"), "50 to 69")}${tile("Attention", n("Attention"), "70 to 84")}${tile("Healthy", n("Healthy"), "85 and up")}</div>
    <div class="row" style="align-items:flex-end;justify-content:flex-start;gap:14px">${clientPick("riskClient", f)} ${sample()}</div>
    ${guardBanner("Risk alerts stay inside the team. GARUD never tells a client about a risk, and every point below links to the record it came from.")}
    ${shown.map(riskCard).join("") || `<div class="card"><p class="muted">No client has a scope yet, so there is nothing to score.</p></div>`}`;
  };
  function riskCard(m) {
    const r = m.health, c = m.name, plan = openPlan(c), past = recoveries(c).filter((p) => p.status === "resolved"), draft = S.recDraft && S.recDraft.client === c ? S.recDraft : null;
    return `<div class="card riskcard" id="risk-${esc(S.clientIds[c] || c)}"><div class="row" style="justify-content:flex-start;gap:16px;align-items:center">${scoreRing(r.score, RING[r.band], 72)}
      <div class="stack" style="gap:4px;flex:1;min-width:220px"><h2 style="margin:0">${esc(c)} <span class="pill ${BAND_TONE[r.band]}">${r.band}</span></h2>
        <span class="small muted">Account manager: <b>${esc(m.am || "not set")}</b> · project health score ${r.score} of 100</span></div>
      ${!plan && !draft && r.band !== "Healthy" ? `<button type="button" class="primary" data-act="intRecNew" data-id="${esc(c)}">Create recovery plan</button>` : ""}
      <button type="button" data-act="intGo" data-id="history" data-client="${esc(c)}">Open client</button></div>
      ${r.reasons.length ? `<div class="scroll"><table class="risktable"><thead><tr><th>Points</th><th>Why</th><th>Evidence</th><th>What to do</th><th>Owner</th></tr></thead><tbody>
        ${r.reasons.map((x) => `<tr><td class="mono crit-t">${x.pts}</td><td><b>${esc(x.text)}</b></td><td>${evList(x.ev)}</td><td class="small">${esc(x.action)}</td><td class="small">${esc(x.owner)}</td></tr>`).join("")}</tbody></table></div>`
        : `<p class="small muted">No deductions: nothing late, blocked, unbilled, falling or complained about.</p>`}
      ${draft ? recForm(draft) : plan ? recPlan(plan, c) : ""}
      ${past.length ? `<details class="small" style="margin-top:8px"><summary>${plural(past.length, "resolved recovery plan", "resolved recovery plans")}</summary><ul>${past.map((p) => `<li><b>${esc(p.title)}</b>: resolved ${esc(String(p.resolved_at || "").slice(0, 10))} by ${esc(p.resolved_by || "")}</li>`).join("")}</ul></details>` : ""}</div>`;
  }
  function recForm(d) {
    const inp = (i, f, v, attrs) => `<input data-act="recf" data-i="${i}" data-f="${f}" value="${esc(v || "")}" ${attrs || ""}>`;
    return `<div class="recform"><h3>New recovery plan</h3>
      <label>Plan name<input data-act="recf" data-f="title" value="${esc(d.title)}" maxlength="120"></label>
      <div class="scroll"><table class="svc"><thead><tr><th>Action</th><th>Owner</th><th>Due</th><th></th></tr></thead><tbody>
      ${d.actions.map((a, i) => `<tr class="on"><td>${inp(i, "text", a.text, 'style="min-width:320px"')}</td><td>${inp(i, "owner", a.owner)}</td><td>${inp(i, "due", a.due, 'type="date"')}</td><td><button type="button" class="link" data-act="intRecDel" data-i="${i}">Remove</button></td></tr>`).join("")}</tbody></table></div>
      <button type="button" class="link" data-act="intRecAdd">+ Add an action</button>
      <p class="small muted">Drafted from the reasons above, one action each. Change anything before saving.</p>
      <div class="row" style="justify-content:flex-start;gap:8px"><button type="button" class="primary" data-act="intRecSave">Save the plan</button><button type="button" data-act="intRecCancel">Cancel</button></div></div>`;
  }
  function recPlan(p, c) {
    const done = p.actions.filter((a) => a.done).length;
    return `<div class="recplan"><div class="row"><h3 style="margin:0">Recovery plan: ${esc(p.title)}</h3><span class="small muted">${done} of ${p.actions.length} done · started ${esc(String(p.at).slice(0, 10))} by ${esc(p.by || "")}</span></div>
      <div class="bar" aria-hidden="true"><i style="width:${p.actions.length ? Math.round(done / p.actions.length * 100) : 0}%"></i></div>
      <div class="scroll"><table><thead><tr><th>Done</th><th>Action</th><th>Owner</th><th>Due</th></tr></thead><tbody>
      ${p.actions.map((a) => `<tr class="${a.done ? "isdone" : a.due && a.due < today() ? "islate" : ""}"><td><input type="checkbox" data-act="intRecTick" data-id="${esc(p.id)}" data-a="${esc(a.id)}" ${a.done ? "checked" : ""} aria-label="Done: ${esc(a.text)}"></td>
        <td>${esc(a.text)}${a.done && a.done_by ? `<span class="small muted"> · done by ${esc(a.done_by)}</span>` : ""}</td>
        <td><input data-act="intRecEdit" data-id="${esc(p.id)}" data-a="${esc(a.id)}" data-f="owner" value="${esc(a.owner || "")}" aria-label="Owner"></td>
        <td><input type="date" data-act="intRecEdit" data-id="${esc(p.id)}" data-a="${esc(a.id)}" data-f="due" value="${esc(a.due || "")}" aria-label="Due date">${!a.done && a.due && a.due < today() ? ` <span class="pill crit">Overdue</span>` : ""}</td></tr>`).join("")}</tbody></table></div>
      <div class="row" style="justify-content:flex-start;gap:8px;margin-top:8px"><button type="button" ${done === p.actions.length ? 'class="primary"' : ""} data-act="intRecResolve" data-id="${esc(p.id)}" data-client="${esc(c)}">Mark the plan resolved</button>
        <span class="small muted">The score moves by itself as the facts behind it change; resolving the plan closes the follow-up.</span></div></div>`;
  }

  /* ---------- Upsell Intelligence ---------- */
  const COLS = [["identified", "Identified"], ["review", "AM review"], ["proposal", "Proposal"], ["negotiation", "Negotiation"], ["won", "Won"], ["lost", "Lost"]];
  V.upsell = () => {
    const f = S.upClient || "all", all = allOpps().filter((o) => f === "all" || o.client === f), rc = rates();
    const open = all.filter((o) => OPEN.includes(o.stage)), won = all.filter((o) => o.stage === "won" || o.stage === "converted");
    const col = (k) => all.filter((o) => (k === "won" ? o.stage === "won" || o.stage === "converted" : k === "lost" ? o.stage === "lost" || (S.upShowDismissed && o.stage === "dismissed") : o.stage === k));
    const noRate = Object.keys(rc).length === 0;
    return `<div class="grid g4">${tile("Open opportunities", open.length, open.length ? `${open.filter((o) => o.priority === "High").length} high priority` : "Nothing open")}
      ${tile("Pipeline value", O.money(I.pipelineValue(all)), "a month, open opportunities")}
      ${tile("Waiting for AM review", all.filter((o) => o.stage === "identified").length, "found by GARUD, not reviewed yet")}
      ${tile("Won", O.money(won.reduce((s, o) => s + (Number(o.value) || 0), 0)), plural(won.length, "opportunity", "opportunities") + " won")}</div>
    <div class="row" style="align-items:flex-end;justify-content:flex-start;gap:14px">${clientPick("upClient", f)}
      <label class="small toggle"><input type="checkbox" id="upShowDismissed" ${S.upShowDismissed ? "checked" : ""}> Show dismissed</label> ${sample()}</div>
    ${noRate ? `<div class="alertbox warn"><b>No rate card yet</b><span class="small">Opportunities show no value until each service has a monthly rate. <a href="#rates">Set the rate card</a>.</span></div>` : ""}
    ${guardBanner("GARUD finds the opportunity and keeps the evidence. It never sends a proposal or changes a scope: each move below is a person's click, and a won deal becomes a draft scope that still needs approval.")}
    <div class="kanban upboard">${COLS.map(([k, label]) => `<section class="kcol" aria-label="${esc(label)}"><header><b>${esc(label)}</b><span class="count">${col(k).length}</span></header>${col(k).map(oppCard).join("") || `<p class="small muted" style="padding:8px">Nothing here</p>`}</section>`).join("")}</div>`;
  };
  function oppCard(o) {
    const k = esc(o.key), btn = (to, label, primary) => `<button type="button" ${primary ? 'class="primary"' : ""} data-act="intMove" data-id="${k}" data-to="${to}">${label}</button>`;
    const acts = { identified: btn("review", "Start AM review", true) + btn("dismissed", "Dismiss"), review: btn("proposal", "Proposal sent", true) + btn("dismissed", "Dismiss"),
      proposal: btn("negotiation", "In negotiation", true) + btn("lost", "Mark lost"), negotiation: btn("won", "Mark won", true) + btn("lost", "Mark lost"),
      won: `<button type="button" class="primary" data-act="intConvert" data-id="${k}">Create draft scope</button>`, converted: `<button type="button" data-act="intGo" data-id="history" data-client="${esc(o.client)}">Open the draft scope</button>`,
      lost: btn("identified", "Reopen"), dismissed: btn("identified", "Reopen") }[o.stage] || "";
    const stageNote = o.stage === "converted" ? `<span class="pill good">In draft scope</span>` : o.stage === "dismissed" ? `<span class="pill neutral">Dismissed</span>` : "";
    return `<div class="kcard oppcard" data-pri="${esc(o.priority)}"><div class="row" style="gap:6px"><b>${esc(o.service)}</b><span class="pill ${PRI[o.priority]}">${esc(o.priority)}</span></div>
      <span class="small">${esc(o.client)} · ${o.value ? `<b class="mono">${O.money(o.value)}</b> a month` : `<span class="muted">no rate</span>`} ${stageNote}</span>
      <span class="small muted">${esc(o.reason)}</span>
      <details class="small"><summary>Evidence (${(o.ev || []).length})</summary>${evList(o.ev)}</details>
      ${["review", "proposal", "negotiation"].includes(o.stage) ? `<label class="small">Value a month<input type="number" min="0" data-act="intValue" data-id="${k}" value="${esc(o.value || "")}" style="width:130px"></label>` : ""}
      ${o.stage === "proposal" || o.stage === "negotiation" ? `<input class="small" data-lost="${k}" placeholder="If lost: why (price, timing, chose another agency…)" maxlength="160">` : ""}
      ${o.lost_reason ? `<span class="small">Lost: ${esc(o.lost_reason)}</span>` : ""}
      <span class="small"><b>Next:</b> ${esc(o.next)}</span>
      ${(o.history || []).length ? `<details class="small"><summary>History</summary><ul>${o.history.map((h) => `<li>${esc(String(h.at).slice(0, 10))}: ${esc(stageName(h.from))} → ${esc(stageName(h.to))}, ${esc(h.by)}</li>`).join("")}</ul></details>` : ""}
      <div class="row" style="justify-content:flex-start;gap:6px">${acts}</div></div>`;
  }
  const stageName = (s) => (I.STAGES.find((x) => x[0] === s) || [s, s === "dismissed" ? "Dismissed" : s])[1];
  const oppByKey = (key) => allOpps().find((o) => o.key === key);
  async function storeOpp(o, patch) {
    const data = Object.assign({ type: "upsell", key: o.key, client: o.client, service: o.service, stage: o.stage, value: o.value || 0, reason: o.reason, priority: o.priority,
      ev: (o.ev || []).slice(0, 8), history: o.history || [], lost_reason: o.lost_reason || "", at: o.at || nowIso(), by: o.by || by() }, patch);
    if (o.id) await saveEv(o.id, Object.assign({}, rowData(o.id), data)); else await addEv(o.client, data);
  }
  async function move(key, to) {
    const o = oppByKey(key); if (!o) return;
    let lost = "";
    if (to === "lost") { lost = ((document.querySelector(`[data-lost="${CSS.escape(key)}"]`) || {}).value || "").trim(); if (!lost) { toast("Say why it was lost first, in the box on the card."); return; } }
    const history = (o.history || []).concat([{ from: o.stage, to, by: by(), at: nowIso() }]);
    await storeOpp(o, Object.assign({ stage: to, history }, to === "lost" ? { lost_reason: lost } : {}));
    X().logEvent(o.client, `Upsell ${o.service}: ${stageName(o.stage)} → ${stageName(to)}`, "upsell-move");
  }
  // A won opportunity is added to a draft scope: the newest draft if there is one, else a new version from the approved scope.
  async function convert(key) {
    const o = oppByKey(key); if (!o || o.stage !== "won") return;
    const sc = X().scopes(o.client, O.nextPeriod(perNow())), base = sc.pending || sc.approved || { items: [], lines: [] };
    const items = (base.items || []).map((i) => Object.assign({}, i)), lines = (base.lines || []).map((l) => Object.assign({}, l));
    if (!items.some((i) => i.name.toLowerCase() === o.service.toLowerCase())) items.push({ name: o.service, count: 1, files: 1, owner: o.am || "", line: o.service, due: 25 });
    if (o.value && !lines.some((l) => l.name.toLowerCase() === o.service.toLowerCase())) lines.push({ name: o.service, amount: Number(o.value), rule: "monthly" });
    const note = `Upsell won: ${o.service}${o.value ? ` at ${O.money(o.value)} a month` : ""}. Check the count and files before approving.`;
    if (sc.pending) await X().saveOp(sc.pending.id, Object.assign({}, rowData(sc.pending.id), { items, lines, note: [sc.pending.note, note].filter(Boolean).join(" ") }));
    else { const v = Math.max(0, ...sc.all.map((x) => x.version || 0)) + 1; await X().addOp(o.client, "scope", null, { version: v, status: "draft", note, items, lines }); }
    await storeOpp(o, { stage: "converted", history: (o.history || []).concat([{ from: "won", to: "converted", by: by(), at: nowIso() }]) });
    X().logEvent(o.client, `Upsell ${o.service} added to a draft scope, waiting for approval`, "scope");
    toast(`${o.service} is in a draft scope for ${o.client}. It changes nothing until someone approves it on the client page.`);
  }

  /* ---------- rate card ---------- */
  V.rates = () => {
    const rc = rates(), r = rateRow();
    return `<div class="card"><div class="row"><h2>Rate card</h2>${r ? `<span class="small muted">Saved ${esc(String(r.data.at).slice(0, 10))} by ${esc(r.data.by || "")}</span>` : ""}</div>
      <p class="small muted">What the agency usually charges a month for each service. Upsell Intelligence uses it to estimate what an opportunity is worth. Leave a service empty if you do not sell it.</p>
      <div class="scroll"><table class="svc"><thead><tr><th>Service</th><th>Monthly rate (₹)</th></tr></thead><tbody>
      ${SERVICE_NAMES.map((n) => `<tr class="on"><td><b>${esc(n)}</b></td><td><input type="number" min="0" step="500" data-rate="${esc(n)}" value="${esc(rc[n] || "")}" style="width:150px" aria-label="${esc(n)} monthly rate"></td></tr>`).join("")}</tbody></table></div>
      <div class="row" style="justify-content:flex-start;gap:8px;margin-top:10px"><button type="button" class="primary" data-act="intRates" ${S.clients.length ? "" : "disabled"}>Save the rate card</button>
        ${S.clients.length ? "" : `<span class="small muted">Add a client first.</span>`}</div></div>`;
  };

  /* ---------- client page: notes ---------- */
  const SOURCES = [["email", "Email from the client"], ["call", "Call notes"], ["meeting", "Meeting notes"], ["competitor", "Competitor note"], ["internal", "Internal note"]];
  function notesCard(c) {
    const ns = notesOf(c), m = X().model(c), opps = oppsOf(c, m).filter((o) => OPEN.includes(o.stage));
    const tags = (f) => [].concat(f.concerns.map((x) => `<span class="pill ${x.kind === "churn" ? "crit" : "warn"}" title="${esc(x.quote)}">${x.kind === "churn" ? "Talks about leaving" : "Complaint"}${x.by === "ai" ? " · AI" : ""}</span>`),
      f.asks.map((x) => `<span class="pill info" title="${esc(x.quote)}">Asked: ${esc(x.service)}${x.by === "ai" ? " · AI" : ""}</span>`), f.competitors.map((x) => `<span class="pill neutral" title="${esc(x.quote)}">Competitor: ${esc(x.service)}</span>`)).join(" ");
    return `<div class="card" id="notes"><div class="row"><h2>Client notes and emails</h2><span class="small muted">Read by rules${S.aiOn ? " and GARUD Intelligence" : ""} for requests, complaints and competitors</span></div>
      <div class="notebox"><div class="row" style="justify-content:flex-start;gap:10px;flex-wrap:wrap">
        <label class="small">What is it<select id="noteSrc">${SOURCES.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label>
        <label class="small">Date<input type="date" id="noteDate" value="${esc(today())}"></label></div>
        <label class="small">Paste the email or write the summary<textarea id="noteText" rows="4" maxlength="6000" placeholder="Hi Rohan, could you also look at technical SEO? Our developers say several pages are not indexed."></textarea></label>
        <div class="row" style="justify-content:flex-start;gap:8px"><button type="button" class="primary" data-act="intNote" data-id="${esc(c)}">Save the note</button><span class="small" id="noteStatus" role="status"></span></div></div>
      ${ns.length ? `<div class="stack notes">${ns.slice(0, 8).map((n) => `<div class="noteitem"><div class="row" style="gap:6px;justify-content:flex-start"><b>${esc((SOURCES.find((s) => s[0] === n.source) || [0, "Note"])[1])}</b><span class="small muted">${esc(String(n.at).slice(0, 10))} · ${esc(n.by || "")}</span>${tags(n.facts)}</div>
        <p class="small">${esc(n.text)}</p></div>`).join("")}</div>` : `<p class="small muted">No notes yet. Paste client emails and call summaries here: they feed Risk Intelligence (complaints) and Upsell Intelligence (requests).</p>`}
      ${m.setUp ? `<p class="small" style="margin-top:8px"><b>Risk:</b> <span class="pill ${BAND_TONE[m.health.band]}">${m.health.band}</span> ${m.health.score} · <a href="#risk" data-act="intGo" data-id="risk" data-client="${esc(c)}">see evidence</a> &nbsp; <b>Upsell:</b> ${plural(opps.length, "open opportunity", "open opportunities")}${opps.length ? ` (${esc(opps.slice(0, 3).map((o) => o.service).join(", "))})` : ""} · <a href="#upsell" data-act="intGo" data-id="upsell" data-client="${esc(c)}">open</a></p>` : ""}</div>`;
  }
  const _hub = window.hubHtml;
  window.hubHtml = (c) => { const h = _hub(c); if (!c) return h; const i = h.indexOf("<h2>Scope"); const j = i > 0 ? h.lastIndexOf('<div class="card">', i) : -1;
    return j > 0 ? h.slice(0, j) + notesCard(c) + h.slice(j) : notesCard(c) + h; };
  async function saveNote(c) {
    const text = (($("#noteText") || {}).value || "").trim(), source = ($("#noteSrc") || {}).value || "internal", date = ($("#noteDate") || {}).value || today();
    const st = $("#noteStatus"), say = (t) => { if (st) st.textContent = t; };
    if (text.length < 5) { toast("Write or paste the note first."); return; }
    let ai = null;
    if (S.aiOn) { say("GARUD Intelligence is reading the note…"); try { ai = await api.fn("qc", { step: "notes", text, client: c, services: SERVICE_NAMES }); } catch (e) { ai = null; } }
    await addEv(c, { type: "note", source, at: date, text, by: by(), ai });
    const f = I.noteFacts({ text, source, ai }, svcOf);
    X().logEvent(c, `Note added (${(SOURCES.find((s) => s[0] === source) || [0, "note"])[1].toLowerCase()})${f.concerns.length ? `: ${f.concerns.length} concern found` : ""}${f.asks.length ? `: client asked for ${f.asks.map((a) => a.service).join(", ")}` : ""}`, "note-log");
    toast(f.concerns.length || f.asks.length || f.competitors.length ? `Saved. Found ${[f.concerns.length && plural(f.concerns.length, "concern", "concerns"), f.asks.length && plural(f.asks.length, "request", "requests"), f.competitors.length && plural(f.competitors.length, "competitor point", "competitor points")].filter(Boolean).join(", ")}.` : "Saved. Nothing in it changes the risk or upsell picture.");
  }

  /* ---------- events ---------- */
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-act]"); if (!b || !/^int/.test(b.dataset.act)) return;
    const a = b.dataset.act, id = b.dataset.id;
    if (a === "intGo") { ev.preventDefault(); if (b.dataset.client) { S.histClient = b.dataset.client; if (id === "risk") S.riskClient = b.dataset.client; if (id === "upsell") S.upClient = b.dataset.client; } location.hash = "#" + id; return; }
    if (a === "intMove") return guard(() => move(id, b.dataset.to));
    if (a === "intConvert") { b.disabled = true; return guard(() => convert(id)); }
    if (a === "intNote") { b.disabled = true; return guard(() => saveNote(id)); }
    if (a === "intRates") return guard(async () => { const r = {}; document.querySelectorAll("[data-rate]").forEach((el) => { const v = Number(el.value); if (v > 0) r[el.dataset.rate] = v; });
      const row = rateRow(), data = { type: "ratecard", rates: r, by: by(), at: nowIso() };
      if (row) await saveEv(row.id, data); else await addEv(S.clients[0], data);
      toast(`Rate card saved: ${plural(Object.keys(r).length, "service", "services")} with a rate.`); });
    if (a === "intRecNew") { const m = X().model(id); S.recDraft = { client: id, title: `Bring ${id} back to Healthy`, actions: I.draftRecovery(m.health, today()) }; render(); return; }
    if (a === "intRecCancel") { S.recDraft = null; render(); return; }
    if (a === "intRecAdd") { S.recDraft.actions.push({ id: "a" + (S.recDraft.actions.length + 1) + Date.now().toString(36), text: "", owner: "", due: today(), done: false }); render(); return; }
    if (a === "intRecDel") { S.recDraft.actions.splice(Number(b.dataset.i), 1); render(); return; }
    if (a === "intRecSave") return guard(async () => { const d = S.recDraft; if (!d) return;
      const actions = d.actions.filter((x) => String(x.text || "").trim()).map((x, i) => ({ id: x.id || "a" + i, text: String(x.text).trim().slice(0, 300), owner: String(x.owner || "").trim(), due: x.due || "", done: false, from: x.from || "" }));
      if (!actions.length) { toast("Add at least one action."); return; }
      const m = X().model(d.client);
      await addEv(d.client, { type: "recovery", title: String(d.title || "Recovery plan").trim().slice(0, 120), status: "open", actions, band: m.health.band, score: m.health.score, by: by(), at: nowIso() });
      X().logEvent(d.client, `Recovery plan started: ${d.title} (${plural(actions.length, "action", "actions")}, score ${m.health.score}, ${m.health.band})`, "recovery-log");
      S.recDraft = null; });
    if (a === "intRecResolve") return guard(async () => { const p = rowData(id), open = (p.actions || []).filter((x) => !x.done).length;
      if (open && !confirmInline(b, `${plural(open, "action is", "actions are")} not done. Click again to resolve anyway.`)) return;
      await saveEv(id, Object.assign({}, p, { status: "resolved", resolved_at: nowIso(), resolved_by: by() }));
      X().logEvent(b.dataset.client, `Recovery plan resolved: ${p.title}`, "recovery-log"); });
  });
  // A second click on the same button confirms; no browser dialog.
  function confirmInline(b, msg) { if (b.dataset.armed === "1") return true; b.dataset.armed = "1"; toast(msg); setTimeout(() => { delete b.dataset.armed; }, 6000); return false; }
  document.addEventListener("change", (ev) => {
    const t = ev.target;
    if (t.id === "riskClient") { S.riskClient = t.value; render(); return; }
    if (t.id === "upClient") { S.upClient = t.value; render(); return; }
    if (t.id === "upShowDismissed") { S.upShowDismissed = t.checked; render(); return; }
    if (t.dataset && t.dataset.act === "intRecTick") { const p = rowData(t.dataset.id), acts = (p.actions || []).map((x) => x.id === t.dataset.a ? Object.assign({}, x, { done: t.checked, done_at: t.checked ? nowIso() : "", done_by: t.checked ? by() : "" }) : x);
      const c = cname((allRows().find((r) => r.id === t.dataset.id) || {}).client_id), act = acts.find((x) => x.id === t.dataset.a);
      guard(async () => { await saveEv(t.dataset.id, Object.assign({}, p, { actions: acts })); if (c && act) X().logEvent(c, `Recovery action ${t.checked ? "done" : "reopened"}: ${act.text}`, "recovery-log"); }); return; }
    if (t.dataset && t.dataset.act === "intRecEdit") { const p = rowData(t.dataset.id), acts = (p.actions || []).map((x) => x.id === t.dataset.a ? Object.assign({}, x, { [t.dataset.f]: t.value }) : x);
      guard(() => saveEv(t.dataset.id, Object.assign({}, p, { actions: acts }))); return; }
    if (t.dataset && t.dataset.act === "intValue") { const o = oppByKey(t.dataset.id); if (!o) return; const v = Math.max(0, Number(t.value) || 0); guard(() => storeOpp(o, { value: v })); return; }
  });
  // The recovery form keeps what is typed without redrawing.
  document.addEventListener("input", (ev) => { const t = ev.target; if (!t.dataset || t.dataset.act !== "recf" || !S.recDraft) return;
    if (t.dataset.f === "title") S.recDraft.title = t.value; else { const row = S.recDraft.actions[Number(t.dataset.i)]; if (row) row[t.dataset.f] = t.value; } });

  window.GarudIntel = { riskOf, actionsOf, oppsOf, allOpps, notesOf, recoveries, openPlan, rates, todayCards };
})();
