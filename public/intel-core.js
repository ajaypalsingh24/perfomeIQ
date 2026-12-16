// GARUD Upsell Intelligence and Client Risk Intelligence: the rules. Pure functions only, like ops-core.js:
// no screen, no database. ops-intel.js reads the data and draws; test/intel.test.mjs tests these rules.
//
// Every finding carries its evidence: a line of text and where in GARUD it came from (a screen to open).
// Numbers come from rules, never from AI. AI only reads notes, and only a sentence that is really in the note
// is kept as a quote.
(function (root) {
  "use strict";

  const DAY = 864e5;
  const days = (from, to) => Math.round((Date.parse(String(to).slice(0, 10)) - Date.parse(String(from).slice(0, 10))) / DAY);
  const n0 = (v) => Math.round(Number(v) || 0).toLocaleString("en-IN");
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

  /* ---------- risk ---------- */
  // Bands for the project health score. One score per client, used everywhere.
  const BANDS = [[85, "Healthy"], [70, "Attention"], [50, "High Risk"], [0, "Critical"]];
  const riskBand = (s) => BANDS.find(([min]) => s >= min)[1];
  // Points for the signals the 2.0 health score does not already count. The 2.0 points (overdue, blocked,
  // unbilled, kpi, drop, repeat) stay exactly as they are in OpsCore.POINTS.
  const RISK_POINTS = { feedback: 8, churn: 20, unpaid: 8, stale: 5, mom: 8, late: 3 };
  const FEEDBACK_MAX = 2, LATE_MAX = 3, STALE_DAYS = 3;

  // What to do about each kind of risk, and who usually does it.
  const FIX = {
    overdue: ["Agree a new date with the client today and put a second person on the late files.", "AM"],
    blocked: ["Fix the critical problems the QC run found, then check the file again.", "SEO lead"],
    stale: ["Escalate: the file has been blocked for days. The SEO lead clears it or reassigns it today.", "SEO lead"],
    unbilled: ["Finance drafts and raises the invoice for the signed-off work.", "Finance"],
    unpaid: ["Finance follows up on the payment; the AM mentions it on the next call.", "Finance"],
    kpi: ["The SEO lead reviews the pages behind the miss and shares a fix plan with the AM.", "SEO lead"],
    drop: ["Check ranking, indexing and tracking on the pages named, then tell the AM what changed.", "SEO lead"],
    mom: ["Walk the client through the month-on-month insights and the plan to recover the lost clicks.", "SEO lead"],
    repeat: ["Add a checklist rule or brief note so the same problem cannot ship again.", "SEO lead"],
    late: ["Plan next month's deadlines earlier and check capacity before promising dates.", "AM"],
    feedback: ["The AM calls the client within 48 hours and logs what was agreed.", "AM"],
    churn: ["Leadership calls the client this week; agree a recovery plan with dates.", "Leadership"],
  };

  // Words that mark a complaint or a client thinking of leaving. Rules first; AI can add more, with a quote.
  const CHURN_RE = /\b(cancel+(ing|ed|ation)?|terminat(e|ing|ion)|notice period|end (the|our) (contract|engagement)|pause (the|our) (work|retainer|contract)|another agency|other agenc(y|ies)|move (to|away)|switch(ing)? agenc|not renew|stop the retainer)\b/i;
  const COMPLAINT_RE = /\b(not happy|unhappy|disappointed|frustrat\w*|not satisfied|dissatisfied|poor (quality|work|results)|complain\w*|escalat\w*|unacceptable|again late|late again|delayed again|keeps? (missing|slipping)|no response|not responding|missed (the )?deadline|bad experience|concern(ed)? about)\b/i;

  // The sentence of a note that holds a match: evidence is a quote, never a paraphrase.
  const sentences = (t) => String(t || "").replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  const quoteOf = (t, re) => sentences(t).find((s) => re.test(s)) || "";
  const clip = (s, n = 180) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

  // Read one note with rules. AI results, when present, are merged in by noteFacts().
  function readNote(note, serviceOf) {
    const text = String(note.text || ""), out = { asks: [], concerns: [], competitors: [] };
    const churn = quoteOf(text, CHURN_RE), comp = quoteOf(text, COMPLAINT_RE);
    if (churn) out.concerns.push({ kind: "churn", quote: churn, by: "rule" });
    if (comp && comp !== churn) out.concerns.push({ kind: "complaint", quote: comp, by: "rule" });
    // A request: "can you also…", "we want…", "interested in…", "quote for…", naming a service.
    sentences(text).forEach((s) => {
      if (!/\b(can|could|would) you( also)?\b|\bwe (want|need|would like|are looking)|\binterested in\b|\bquote for\b|\bproposal for\b|\bhelp (us )?with\b|\badd\b.*\bto (the|our) (scope|retainer)/i.test(s)) return;
      const svc = serviceOf(s); if (svc) out.asks.push({ service: svc, quote: s, by: "rule" });
    });
    if (note.source === "competitor" || /\bcompetitor/i.test(text)) sentences(text).forEach((s) => { const svc = serviceOf(s); if (svc) out.competitors.push({ service: svc, quote: s, by: "rule" }); });
    return out;
  }
  // Rules plus AI, with any AI quote that is not really in the note dropped.
  function noteFacts(note, serviceOf) {
    const r = readNote(note, serviceOf), ai = note.ai || null, text = String(note.text || "").toLowerCase().replace(/\s+/g, " ");
    const real = (q) => q && text.includes(String(q).toLowerCase().replace(/\s+/g, " ").trim());
    if (ai) {
      (ai.asks || []).forEach((a) => { if (real(a.quote) && a.service && !r.asks.some((x) => x.service === a.service)) r.asks.push({ service: a.service, quote: a.quote, by: "ai" }); });
      (ai.concerns || []).forEach((a) => { if (real(a.quote) && !r.concerns.some((x) => x.kind === a.kind)) r.concerns.push({ kind: a.kind === "churn" ? "churn" : "complaint", quote: a.quote, by: "ai" }); });
      (ai.competitors || []).forEach((a) => { if (real(a.quote) && a.service && !r.competitors.some((x) => x.service === a.service)) r.competitors.push({ service: a.service, quote: a.quote, by: "ai" }); });
    }
    return r;
  }

  // x: { health: OpsCore.health(...) result, items, lines, invoices, kpis, drop, mom, repeats: [{name, runs}],
  //      notes: [{id, at, source, text, facts}], today, terms (payment days), am }
  // Returns { score, band, reasons: [{ key, pts, text, ev: [{ text, to }], action, owner }] }.
  function risk(x) {
    const today = x.today, out = [], items = x.items || [];
    const add = (key, pts, text, ev) => { if (pts) out.push({ key, pts: -Math.abs(pts), text, ev: ev || [], action: FIX[key][0], owner: FIX[key][1] === "AM" ? x.am || "Account manager" : FIX[key][1] }); };
    const fileEv = (i, extra) => ({ text: `${i.name}: ${i.owner || "no owner"}, due ${String(i.due).slice(0, 10)}${extra || ""}`, to: "board" });

    // The 2.0 reasons, kept with their points, now with evidence and a fix.
    (x.health ? x.health.reasons : []).forEach((r) => {
      const ev = r.key === "overdue" ? items.filter((i) => i.status === "overdue").map((i) => fileEv(i, `, ${days(i.due, today)} days late`))
        : r.key === "blocked" ? items.filter((i) => i.status === "blocked").map((i) => fileEv(i, i.run ? `, QC run "${i.run.name}"` : ""))
        : r.key === "unbilled" ? (x.lines || []).filter((l) => l.state === "ready" && l.readyDays > 2).map((l) => ({ text: `${l.name}: ₹${n0(l.amount)} ready ${l.readyDays} days, not raised`, to: "billing" }))
        : r.key === "kpi" ? (x.kpis || []).filter((k) => k.ok === false).map((k) => ({ text: `${k.scope === "overall" ? "" : k.scope === "branded" ? "Branded " : "Non-branded "}${k.kpi}: ${fmtKpi(k.kpi, k.value)} against a target of ${fmtKpi(k.kpi, k.target)}`, to: "pulse" }))
        : r.key === "drop" && x.drop ? [{ text: `Clicks ${n0(x.drop.before)} → ${n0(x.drop.now)} week on week`, to: "pulse" }].concat((x.drop.pages || []).slice(0, 3).map((p) => ({ text: `${p.page}: ${n0(p.before)} → ${n0(p.now)} clicks`, to: "pulse" })))
        : r.key === "repeat" ? (x.repeats || []).map((p) => ({ text: `"${p.name}" failed in ${p.runs} checks`, to: "failures" }))
        : [];
      out.push({ key: r.key, pts: r.pts, text: r.text, ev, action: FIX[r.key][0], owner: FIX[r.key][1] === "AM" ? x.am || "Account manager" : FIX[r.key][1] });
    });

    // New signals.
    const stale = items.filter((i) => i.status === "blocked" && i.run && i.run.date && days(i.run.date, today) > STALE_DAYS);
    if (stale.length) add("stale", RISK_POINTS.stale * stale.length, `${plural(stale.length, "file", "files")} blocked for more than ${STALE_DAYS} days`, stale.map((i) => fileEv(i, `, blocked since ${String(i.run.date).slice(0, 10)}`)));
    const late = items.filter((i) => i.status === "sent" && i.sent_at && i.due && i.sent_at > i.due);
    if (late.length) add("late", RISK_POINTS.late * Math.min(LATE_MAX, late.length), `${plural(late.length, "file was", "files were")} delivered after the deadline`, late.map((i) => fileEv(i, `, sent ${String(i.sent_at).slice(0, 10)}`)));
    const terms = Number(x.terms) || 30;
    const unpaid = (x.invoices || []).filter((v) => v.stage === "raised" && v.raised_at && days(v.raised_at, today) > terms);
    if (unpaid.length) add("unpaid", RISK_POINTS.unpaid, `${plural(unpaid.length, "invoice", "invoices")} unpaid past ${terms} days`, unpaid.map((v) => ({ text: `${v.number || v.line}: ₹${n0(v.amount)} raised ${String(v.raised_at).slice(0, 10)}, ${days(v.raised_at, today)} days`, to: "billing" })));
    if (x.mom && x.mom.totals) {
      const o = x.mom.totals.overall, nb = x.mom.totals.nonBranded, ch = (a) => (a[1].clicks ? (a[0].clicks - a[1].clicks) / a[1].clicks : 0);
      const worst = Math.min(ch(o), ch(nb));
      if (worst <= -0.1) add("mom", RISK_POINTS.mom, `${ch(nb) <= ch(o) ? "Non-branded clicks" : "Clicks"} down ${Math.round(-worst * 100)}% month on month`,
        [{ text: `${x.mom.curLabel}: clicks ${n0(o[1].clicks)} → ${n0(o[0].clicks)}, non-branded ${n0(nb[1].clicks)} → ${n0(nb[0].clicks)}`, to: "pulse" }]);
    }
    const recent = (x.notes || []).filter((nt) => !nt.at || days(nt.at, today) <= 60);
    const churn = recent.flatMap((nt) => nt.facts.concerns.filter((c) => c.kind === "churn").map((c) => ({ nt, c })));
    if (churn.length) add("churn", RISK_POINTS.churn, "The client has talked about leaving or pausing", churn.slice(0, 2).map(({ nt, c }) => ({ text: `“${clip(c.quote)}” (${nt.source || "note"}, ${String(nt.at).slice(0, 10)}${c.by === "ai" ? ", read by GARUD Intelligence" : ""})`, to: "history" })));
    const comp = recent.flatMap((nt) => nt.facts.concerns.filter((c) => c.kind === "complaint").map((c) => ({ nt, c })));
    if (comp.length) add("feedback", RISK_POINTS.feedback * Math.min(FEEDBACK_MAX, comp.length), `${plural(comp.length, "complaint", "complaints")} from the client in the last 60 days`, comp.slice(0, 3).map(({ nt, c }) => ({ text: `“${clip(c.quote)}” (${nt.source || "note"}, ${String(nt.at).slice(0, 10)}${c.by === "ai" ? ", read by GARUD Intelligence" : ""})`, to: "history" })));

    const score = Math.max(0, 100 + out.reduce((s, r) => s + r.pts, 0));
    return { score, band: riskBand(score), reasons: out.sort((a, b) => a.pts - b.pts) };
  }
  const fmtKpi = (k, v) => (v == null ? "—" : k === "ctr" ? (v * 100).toFixed(1) + "%" : k === "position" ? Number(v).toFixed(1) : n0(v));

  // A recovery plan drafted from the reasons: one action per reason, with its owner and a date.
  function draftRecovery(r, today) {
    const due = (d) => new Date(Date.parse(today) + d * DAY).toISOString().slice(0, 10);
    return r.reasons.slice(0, 6).map((x, i) => ({ id: `a${i + 1}`, text: x.action, owner: x.owner, due: due(x.key === "churn" || x.key === "blocked" || x.key === "stale" ? 2 : x.key === "feedback" ? 2 : 7), done: false, from: x.key }));
  }

  /* ---------- upsell ---------- */
  const STAGES = [["identified", "Identified"], ["review", "AM review"], ["proposal", "Proposal"], ["negotiation", "Negotiation"], ["won", "Won"], ["lost", "Lost"], ["converted", "In scope"]];
  const STAGE_NEXT = { identified: "review", review: "proposal", proposal: "negotiation", negotiation: "won" };
  const NEXT_STEP = {
    identified: "The AM reads the evidence and decides whether it is worth proposing.",
    review: "Write the proposal with the numbers shown here; GARUD does not send it.",
    proposal: "Follow up on the proposal; log the client's answer here.",
    negotiation: "Agree the price and the start month, then mark it won or lost.",
    won: "Turn it into a draft scope; it starts billing only after the scope is approved.",
    lost: "Nothing to do. The reason is kept so the same idea is not pitched blindly again.",
    converted: "Approve the draft scope on the client page.",
  };
  // Services an SEO agency usually sells, in the names OpsCore.SERVICES uses.
  const SVC = { content: "Content creation", blogs: "Blogs", tech: "Technical audit", onpage: "On-page optimisation", links: "Backlinks", reddit: "Reddit threads", schema: "Schema markup", local: "Local SEO", guest: "Guest posts" };

  // x: { client, scope: [service names], audit (stored GSC audit or null), mom (MomCore model or null), notes: [{facts, at, source}],
  //      risk: risk() result, rates: {service: monthly amount}, today }
  // Returns [{ key, client, service, reason, ev: [{text, to}], value, priority, next, signals }].
  function upsells(x) {
    const have = new Set((x.scope || []).map((s) => String(s).toLowerCase()));
    const inScope = (svc) => have.has(svc.toLowerCase()) || (svc === SVC.links && (have.has("guest posts") || have.has("backlinks")));
    const found = {}, put = (svc, signal, ev) => { if (inScope(svc)) return; const f = found[svc] = found[svc] || { service: svc, signals: [], ev: [] }; f.signals.push(signal); f.ev.push(...[].concat(ev)); };
    const a = x.audit, fs = (a && a.findings) || [], find = (re) => fs.find((f) => re.test(f.area + " " + f.title));
    const evF = (f) => ({ text: `GSC audit: ${f.title}`, to: "pulse" });
    if (a) {
      const strike = (a.striking || []).length, q = (a.questions || []).length, dec = (a.decay || []).length;
      if (strike >= 3) { put(SVC.content, "striking", [evF(find(/striking/i) || { title: `${strike} queries in striking distance` })]); put(SVC.links, "striking", [evF(find(/striking/i) || { title: `${strike} queries in striking distance` })]); }
      if (q >= 3) put(SVC.content, "questions", evF(find(/question/i) || { title: `${q} question searches` }));
      if (dec >= 1) put(SVC.onpage, "decay", evF(find(/lost clicks three months/i) || { title: `${dec} pages losing clicks` }));
      const gaps = (a.ctrGaps || []).length; if (gaps >= 3) put(SVC.onpage, "ctr", evF(find(/page one but win too few/i) || { title: `${gaps} queries with weak CTR` }));
      const tech = fs.filter((f) => /Indexing|Technical/.test(f.area) && f.kind !== "opportunity" && /Critical|High/.test(f.sev));
      if (tech.length) put(SVC.tech, "technical", tech.slice(0, 3).map(evF));
      const rich = find(/Rich result/i); if (rich) put(SVC.schema, "schema", evF(rich));
    }
    if (x.mom && x.mom.nbQueries) {
      const grow = x.mom.nbQueries.filter((r) => r.clicks && r.clicks[0] > (r.clicks[1] || 0)).slice(0, 3);
      if (grow.length >= 2) put(SVC.content, "demand", { text: `MoM: new non-branded demand, ${grow.map((r) => `“${r.key}”`).join(", ")}`, to: "pulse" });
    }
    (x.notes || []).forEach((nt) => {
      nt.facts.asks.forEach((k) => put(k.service, "ask", { text: `Client asked: “${clip(k.quote)}” (${nt.source || "note"}, ${String(nt.at).slice(0, 10)}${k.by === "ai" ? ", read by GARUD Intelligence" : ""})`, to: "history" }));
      nt.facts.competitors.forEach((k) => put(k.service, "competitor", { text: `Competitor note: “${clip(k.quote)}”`, to: "history" }));
    });
    // A healthy client hitting its targets is the right moment to propose more.
    const upset = x.risk && (x.risk.reasons || []).some((r) => r.key === "feedback" || r.key === "churn");
    const healthy = x.risk && x.risk.band === "Healthy" && !upset;
    return Object.values(found).map((f) => {
      const sig = Array.from(new Set(f.signals)), asked = sig.includes("ask"), value = Number((x.rates || {})[f.service]) || 0;
      const risky = x.risk && (x.risk.band === "High Risk" || x.risk.band === "Critical");
      const strength = sig.length + (asked ? 2 : 0) + (healthy ? 1 : 0);
      const priority = risky ? (asked ? "Medium" : "Low") : strength >= 3 ? "High" : strength >= 2 ? "Medium" : "Low";
      const why = { striking: "queries sit just off page one", questions: "people ask questions the site does not answer", demand: "new non-branded demand is showing up",
        decay: "pages are losing clicks month after month", ctr: "page-one queries win too few clicks", technical: "the audit found indexing or technical problems",
        schema: "rich results have errors", ask: "the client asked for it", competitor: "a competitor is doing it" };
      const reason = `${f.service} is not in the scope, and ${sig.map((s) => why[s]).join("; ")}.` + (risky ? (asked ? ` The client is ${x.risk.band}: answer the request, but fix delivery first.` : ` Hold it: the client is ${x.risk.band}, fix delivery first.`) : healthy ? " The client is healthy, so it is a good moment to propose." : upset ? " The client complained recently: settle that before proposing." : "");
      return { key: `${x.client}|${f.service}`, client: x.client, service: f.service, reason, ev: dedupe(f.ev), value, priority, signals: sig, next: NEXT_STEP.identified };
    }).sort((p, q) => RANKP[p.priority] - RANKP[q.priority] || q.value - p.value);
  }
  const RANKP = { High: 0, Medium: 1, Low: 2 };
  const dedupe = (ev) => { const s = new Set(); return ev.filter((e) => e && e.text && !s.has(e.text) && s.add(e.text)); };

  // The stored record wins over the fresh detection for stage and history; the detection keeps the evidence current.
  function mergeOpps(found, stored) {
    const byKey = Object.fromEntries((stored || []).map((s) => [s.key, s]));
    const out = found.map((f) => { const s = byKey[f.key]; delete byKey[f.key];
      return s ? Object.assign({}, f, { id: s.id, stage: s.stage, value: s.value != null && s.value !== "" ? Number(s.value) : f.value, history: s.history || [], note: s.note || "", lost_reason: s.lost_reason || "", next: NEXT_STEP[s.stage] || f.next }) : Object.assign({ stage: "identified", history: [] }, f); });
    // Kept records whose signal has gone (for example the service was added to scope) still show, from what was stored.
    Object.values(byKey).forEach((s) => out.push(Object.assign({ ev: [], signals: [], priority: "Low", reason: s.reason || "" }, s, { next: NEXT_STEP[s.stage] || "" })));
    return out;
  }
  const pipelineValue = (opps) => opps.filter((o) => ["identified", "review", "proposal", "negotiation"].includes(o.stage)).reduce((s, o) => s + (Number(o.value) || 0), 0);

  root.IntelCore = { BANDS, riskBand, RISK_POINTS, FIX, readNote, noteFacts, risk, draftRecovery, STAGES, STAGE_NEXT, NEXT_STEP, SVC, upsells, mergeOpps, pipelineValue, CHURN_RE, COMPLAINT_RE };
})(typeof window !== "undefined" ? window : globalThis);
