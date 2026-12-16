// Two reports from Search Console, each as a PDF and an Excel file:
//   Performance report: targets against what happened (overall, branded, non-branded), the month on month, insights.
//   GSC audit: the whole property, from trend to indexing, with findings, the logic behind each, and an action plan.
// Built in the browser with pdfmake (vendor) and SheetJS. The rules are MomCore and AuditCore.
(function () {
  "use strict";
  const X = () => window.PerformIQOps, A = window.AuditCore;
  const C = { ink: "#14161d", muted: "#5b6170", line: "#e3e6ec", soft: "#f3f4f8", iris: "#cc0000", irisSoft: "#fde8e8", crit: "#c2261d", critSoft: "#fde4e1", warn: "#9a5b00", warnSoft: "#fdecc8", good: "#137a43", goodSoft: "#e5f5ec", mark: "#ffe066" };
  const SEV = { Critical: [C.crit, C.critSoft], High: [C.warn, C.warnSoft], Medium: [C.iris, C.irisSoft], Low: [C.muted, C.soft] };
  const T = (v) => (typeof pdfT === "function" ? pdfT(v) : String(v == null ? "" : v));
  const fileOk = (t) => String(t).replace(/[^\w .()-]/g, "").replace(/\s+/g, " ").trim();
  const lined = { hLineWidth: (i, n) => (i === 0 || i === n.table.body.length ? 0 : 0.6), vLineWidth: () => 0, hLineColor: () => C.line, paddingLeft: () => 6, paddingRight: () => 6, paddingTop: () => 5, paddingBottom: () => 5, fillColor: (i) => (i === 0 ? C.soft : null) };
  const head = (t) => ({ text: t, bold: true, fontSize: 8, color: C.muted });
  const h1 = (t) => ({ text: T(t), fontSize: 15, bold: true, margin: [0, 18, 0, 6], headlineLevel: 1 });
  const h2 = (t) => ({ text: T(t), fontSize: 11.5, bold: true, margin: [0, 12, 0, 5] });
  const p = (t, o) => Object.assign({ text: T(t), margin: [0, 0, 0, 6], color: C.ink }, o || {});
  const table = (heads, rows, widths) => ({ table: { headerRows: 1, dontBreakRows: true, widths: widths || heads.map(() => "*"), body: [heads.map(head)].concat(rows.map((r) => r.map((c) => (typeof c === "object" ? c : { text: T(c), fontSize: 8.5 })))) }, layout: lined, margin: [0, 2, 0, 8] });
  const tile = (label, value, sub, tone) => ({ stack: [{ text: T(label), fontSize: 8, color: C.muted }, { text: T(value), fontSize: 17, bold: true, color: tone || C.ink, margin: [0, 2, 0, 1] }, { text: T(sub || ""), fontSize: 7.5, color: C.muted }], fillColor: C.soft, margin: [8, 8, 8, 8] });
  const tiles = (xs) => ({ table: { widths: xs.map(() => "*"), body: [xs] }, layout: { hLineWidth: () => 0, vLineWidth: () => 2, vLineColor: () => "#ffffff" }, margin: [0, 4, 0, 10] });
  const ringSvg = (score, col) => { const r = 40, c = 2 * Math.PI * r; return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="${r}" fill="none" stroke="#e6e8ee" stroke-width="10"/><circle cx="50" cy="50" r="${r}" fill="none" stroke="${col}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(score / 100 * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 50 50)"/></svg>`; };
  const doc = (title, client, content) => ({ pageSize: "A4", pageMargins: [40, 50, 40, 46], info: { title: T(title), author: "PerformIQ" },
    pageBreakBefore: (node, after) => node.headlineLevel === 1 && after.filter((n) => n.startPosition && n.startPosition.top < 790).length < 3,
    header: (page) => (page === 1 ? null : { columns: [{ text: "PerformIQ", bold: true, color: C.iris, fontSize: 8 }, { text: T(`${client} · ${title}`), alignment: "right", color: C.muted, fontSize: 8 }], margin: [40, 22, 40, 0] }),
    footer: (page, pages) => ({ columns: [{ text: T(`Generated ${new Date().toISOString().slice(0, 10)} from Google Search Console`), color: C.muted, fontSize: 7.5 }, { text: `Page ${page} of ${pages}`, alignment: "right", color: C.muted, fontSize: 7.5 }], margin: [40, 16, 40, 0] }),
    content, defaultStyle: { font: "Roboto", fontSize: 9, color: C.ink, lineHeight: 1.25 } });
  async function save(dd, name) {
    await loadPdf();
    await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("the PDF took too long")), 60000);
      try { window.pdfMake.createPdf(dd).download(name, () => { clearTimeout(t); res(); }); } catch (e) { clearTimeout(t); rej(e); } });
  }
  const cover = (kicker, title, client, site, period) => [{ canvas: [{ type: "rect", x: 0, y: 0, w: 515, h: 6, color: C.iris }] },
    { text: T(kicker), color: C.iris, bold: true, fontSize: 9, margin: [0, 16, 0, 2] }, { text: T(title), fontSize: 24, bold: true, margin: [0, 0, 0, 4] },
    { text: [{ text: "Client  ", color: C.muted }, { text: T(client), bold: true }, { text: "     Site  ", color: C.muted }, { text: T(site), bold: true }, { text: "     Period  ", color: C.muted }, { text: T(period), bold: true }], margin: [0, 0, 0, 12] }];

  /* ---------- Performance report ---------- */
  async function perfPdf(c, btn) {
    const ops = X(), mo = ops.momOf(c), m = ops.model(c); if (!mo) return toast("Pull month on month first.");
    if (btn) { btn.disabled = true; btn.textContent = "Building the PDF…"; }
    try {
      const SC = { overall: "Overall", branded: "Branded", nonBranded: "Non-branded" }, K = ops.KPI_NAME, show = ops.kpiShow, ins = MomCore.insights(mo);
      const t = (sc, k) => m.kpis.find((x) => x.scope === sc && x.kpi === k), o = mo.totals.overall;
      const rows = []; OpsCore.SCOPES.forEach((sc) => OpsCore.KPIS.forEach((k) => { const v = mo.totals[sc][0][k], b = mo.totals[sc][1][k], x = t(sc, k);
        const ch = k === "position" ? `${(b - v) > 0 ? "+" : ""}${(b - v).toFixed(1)} places` : b ? `${((v - b) / b * 100) > 0 ? "+" : ""}${((v - b) / b * 100).toFixed(1)}%` : "—";
        const good = k === "position" ? b - v >= 0 : v >= b;
        rows.push([SC[sc], K[k], { text: T(show(k, v)), bold: true, fontSize: 8.5 }, show(k, b), { text: T(ch), color: good ? C.good : C.crit, fontSize: 8.5 }, x ? show(k, x.target) : "—",
          x ? { text: x.ok ? "On target" : x.ok === false ? "Below target" : "—", color: x.ok ? C.good : x.ok === false ? C.crit : C.muted, bold: true, fontSize: 8.5 } : { text: "No target", color: C.muted, fontSize: 8.5 }]); }));
      const onT = m.kpis.filter((x) => x.ok).length, below = m.kpis.filter((x) => x.ok === false).length;
      const mlab = (sp) => new Date(sp.start + "T00:00:00Z").toLocaleString("en", { month: "short", timeZone: "UTC" }) + " " + sp.start.slice(2, 4);
      const scopeBars = A.barChart(OpsCore.SCOPES.flatMap((sc) => [{ label: `${SC[sc]}, ${mlab(mo.prev)}`, value: mo.totals[sc][1].clicks, color: "#ffc2c2", text: Math.round(mo.totals[sc][1].clicks).toLocaleString("en-IN") }, { label: `${SC[sc]}, ${mlab(mo.cur)}`, value: mo.totals[sc][0].clicks, color: C.iris, text: Math.round(mo.totals[sc][0].clicks).toLocaleString("en-IN") }]), { w: 515 });
      const pl = (xs, n, f) => xs.slice(0, n).map(f);
      const content = cover("Performance report", "Search performance, targets and month on month", c, mo.site || "", `${mo.curLabel} vs ${mo.prevLabel}`).concat([
        tiles([tile("Clicks", Math.round(o[0].clicks).toLocaleString("en-IN"), `${((o[0].clicks - o[1].clicks) / (o[1].clicks || 1) * 100).toFixed(1)}% month on month`, o[0].clicks >= o[1].clicks ? C.good : C.crit),
          tile("Impressions", Math.round(o[0].impressions).toLocaleString("en-IN"), `${((o[0].impressions - o[1].impressions) / (o[1].impressions || 1) * 100).toFixed(1)}%`),
          tile("CTR", (o[0].ctr * 100).toFixed(2) + "%", `was ${(o[1].ctr * 100).toFixed(2)}%`), tile("Avg position", o[0].position.toFixed(1), `was ${o[1].position.toFixed(1)}`),
          tile("Targets", m.kpis.length ? `${onT} of ${m.kpis.length}` : "None set", m.kpis.length ? `${below} below target` : "Set them on the SEO pulse page", below ? C.crit : C.good)]),
        h2("What happened"), { ul: ins.map((x) => ({ text: T(x.text), color: x.tone === "down" ? C.crit : x.tone === "up" ? C.good : C.ink, margin: [0, 0, 0, 4] })), margin: [0, 0, 0, 6] },
        h1("Targets vs actual"), p("Monthly targets for each half of search, checked against the last full month. Position is on target when it is that number or better.", { color: C.muted }),
        table(["Search", "Metric", "This month", "Last month", "Change", "Target", "Status"], rows, [62, 72, 62, 62, 62, 56, "*"]),
        h2("Clicks by search type"), { svg: scopeBars, width: 515, margin: [0, 0, 0, 8] },
        h1("Where it moved"), h2("Pages that lost the most clicks"),
        table(["Page", "Type", "Clicks", "Before", "Change", "Position"], pl(mo.pages.filter((r) => r.clicks[0] < r.clicks[1]), 12, (r) => [A.path(r.key), r.type, Math.round(r.clicks[0]), Math.round(r.clicks[1]), { text: String(Math.round(r.clicks[0] - r.clicks[1])), color: C.crit, fontSize: 8.5 }, r.position[0] ? r.position[0].toFixed(1) : ""]), ["*", 60, 40, 40, 44, 44]),
        h2("Blog wins"), table(["Page", "Clicks", "Before", "Change"], pl(mo.blogWins, 10, (r) => [A.path(r.key), Math.round(r.clicks[0]), Math.round(r.clicks[1]), { text: "+" + Math.round(r.clicks[0] - r.clicks[1]), color: C.good, fontSize: 8.5 }]), ["*", 50, 50, 50]),
        h2("Queries that lost the most"), table(["Query", "Type", "Clicks", "Before", "Change", "Position"], pl(mo.queries.filter((r) => r.clicks[0] < r.clicks[1]), 12, (r) => [r.key, r.type, Math.round(r.clicks[0]), Math.round(r.clicks[1]), { text: String(Math.round(r.clicks[0] - r.clicks[1])), color: C.crit, fontSize: 8.5 }, r.position[0] ? r.position[0].toFixed(1) : ""]), ["*", 66, 40, 40, 44, 44]),
        h2("Non-branded queries that grew"), table(["Query", "Clicks", "Before", "Change", "Position"], pl(mo.nbQueries.filter((r) => r.clicks[0] > r.clicks[1]), 12, (r) => [r.key, Math.round(r.clicks[0]), Math.round(r.clicks[1]), { text: "+" + Math.round(r.clicks[0] - r.clicks[1]), color: C.good, fontSize: 8.5 }, r.position[0] ? r.position[0].toFixed(1) : ""]), ["*", 44, 44, 44, 44]),
        h1("What to do next"), { ol: nextSteps(mo, m).map((x) => ({ text: [{ text: T(x[0]) + " ", bold: true }, T(x[1])], margin: [0, 0, 0, 5] })) },
        h2("How to read this"), p("Branded searches contain the client's brand terms; non-branded are the rest. Searches Google hides for privacy are in the overall figures but in neither half. Figures are final Search Console data for whole months.", { color: C.muted, fontSize: 8 })]);
      await save(doc("Performance report", c, content), fileOk(`${c} Performance report ${mo.curLabel}`) + ".pdf");
      X().logEvent(c, `Performance report downloaded for ${mo.curLabel}`, "report");
    } catch (e) { toast("The PDF could not be built: " + e.message); }
    if (btn) { btn.disabled = false; btn.textContent = "Performance report (PDF)"; }
  }
  // The next steps a strategist would put on the last page, from what moved.
  function nextSteps(mo, m) {
    const out = [], ins = MomCore.insights(mo).map((x) => x.text).join(" ");
    const lost = mo.pages.filter((r) => r.clicks[0] < r.clicks[1]).slice(0, 3).map((r) => A.path(r.key));
    if (lost.length) out.push(["Recover the pages that lost the most.", `Start with ${lost.join(", ")}: compare their ranking and what shows above them now, refresh the content and add internal links.`]);
    if (/Ranking slipped/.test(ins)) out.push(["Win back position on pages that slipped.", "Check the top three results for each page's main query and cover what they cover that this page does not."]);
    if (/Same or more impressions, fewer clicks/.test(ins)) out.push(["Rewrite titles and descriptions where CTR fell.", "Lead with the answer, add a number or the year, and match the intent of the main query."]);
    if (/CTR/.test(ins) && /new visibility/.test(ins)) out.push(["Turn the new impressions into clicks.", "Find the queries with many impressions at positions 8 to 20 and improve the pages that rank for them."]);
    const below = m.kpis.filter((x) => x.ok === false); if (below.length) out.push(["Close the gap on targets.", below.map((x) => `${{ overall: "Overall", branded: "Branded", nonBranded: "Non-branded" }[x.scope]} ${X().KPI_NAME[x.kpi]}`).join(", ") + " are below target this month."]);
    if (mo.blogWins.length) out.push(["Build on what is working.", `${A.path(mo.blogWins[0].key)} grew most: write supporting posts around it and link them to it.`]);
    if (!out.length) out.push(["Keep the course.", "Nothing moved enough to change the plan. Keep publishing to the agreed scope."]);
    return out;
  }

  /* ---------- GSC audit ---------- */
  const auditRow = (c) => X().mine(c, "snap").filter((r) => r.data.type === "audit").sort((a, b) => String(a.data.at).localeCompare(String(b.data.at))).pop() || null;
  async function runAudit(c, btn) {
    const st = document.getElementById("aud-" + S.clientIds[c]), say = (t) => { if (st) st.textContent = t; };
    btn.disabled = true;
    try {
      say("Reading 16 months of Search Console data…");
      const site = await X().siteFor(c), periods = A.periods(today());
      const raw = await api.fn("qc", { step: "googleAudit", refresh_token: S.google.refresh_token, site, brand: brandTerms(c), periods });
      say("Inspecting the top pages for indexing, canonicals and rich results…");
      const urls = raw.pagesCur.slice().sort((a, b) => b.clicks - a.clicks).slice(0, 20).map((r) => r.keys[0]), ins = [];
      for (let i = 0; i < urls.length; i += 10) { try { ins.push(...(await api.fn("qc", { step: "googleInspect", refresh_token: S.google.refresh_token, site, urls: urls.slice(i, i + 10) })).results); } catch (e) { break; } }
      say("Writing the findings…");
      const a = A.analyse(raw, ins, { today: today() });
      const keep = Object.assign({}, a, { pages: a.pages.slice(0, 300), queries: a.queries.slice(0, 300) });
      const data = { type: "audit", at: new Date().toISOString(), by: S.user.name, site, audit: keep };
      const old = auditRow(c); if (old) await X().saveOp(old.id, data); else await X().addOp(c, "snap", perNow(), data);
      X().logEvent(c, `GSC audit run: score ${a.score}, ${a.findings.length} findings, about ${a.gain.toLocaleString("en-IN")} extra clicks a month realistic in the plan`, "audit");
      render();
    } catch (e) { btn.disabled = false; say(e.message); }
  }
  function auditPdf(c, btn) {
    const r = auditRow(c); if (!r) return toast("Run the audit first."); const a = r.data.audit;
    if (btn) { btn.disabled = true; btn.textContent = "Building the PDF…"; }
    const f = A.f, pc = A.pc, sg = A.sign, path = A.path, ch = (x, y) => (y ? (x - y) / y : null);
    const scoreCol = a.score >= 85 ? C.good : a.score >= 60 ? C.warn : C.crit;
    const months = a.months.filter((m) => !m.partial), labels = months.map((m) => m.month.slice(2).replace("-", "/"));
    const clicksChart = A.lineChart([{ name: "Clicks", color: C.iris, values: months.map((m) => m.clicks) }], labels, { w: 515, h: 190 });
    const imprChart = A.lineChart([{ name: "Impressions", color: "#e0a800", values: months.map((m) => m.impressions) }], labels, { w: 515, h: 170 });
    const brandChart = A.stackChart(a.brandSplit.filter((m) => !m.partial).map((m) => ({ label: m.month.slice(2).replace("-", "/"), a: m.other, b: m.branded })), { w: 515, h: 180 });
    const devChart = A.barChart(a.devices.map((d) => ({ label: d.key, value: d.clicks, text: `${f(d.clicks)} clicks, CTR ${pc(d.ctr, 2)}, pos ${d.position.toFixed(1)}` })), { w: 515 });
    const ctyChart = A.barChart(a.countries.slice(0, 8).map((x) => ({ label: x.key, value: x.clicks, color: "#e23b3b", text: `${f(x.clicks)} (${pc(x.share, 0)})` })), { w: 515 });
    const finding = (x, i) => ({ unbreakable: true, margin: [0, 0, 0, 8], table: { widths: [4, "*"], body: [[{ text: "", fillColor: SEV[x.sev][0] }, { stack: [
      { columns: [{ text: T(`${i + 1}. ${x.title}`), bold: true, fontSize: 10.5 }, { text: T(`${x.sev}${x.kind === "opportunity" ? " opportunity" : x.kind === "insight" ? " insight" : ""}`), alignment: "right", bold: true, color: SEV[x.sev][0], fontSize: 8, width: 120 }] },
      { text: [{ text: "Evidence  ", bold: true, color: C.muted }, T(x.evidence)], margin: [0, 4, 0, 0] }, { text: [{ text: "Why it matters  ", bold: true, color: C.muted }, T(x.why)], margin: [0, 3, 0, 0] },
      { text: [{ text: "What to do  ", bold: true, color: C.iris }, T(x.action)], margin: [0, 3, 0, 0] },
      { text: T(`${x.impact ? `Estimated impact: about ${f(x.impact)} extra clicks a month. ` : ""}Effort: ${x.effort}. Area: ${x.area}.`), color: C.muted, fontSize: 7.5, margin: [0, 3, 0, 0] }], fillColor: C.soft, margin: [8, 6, 8, 6] }]] }, layout: "noBorders" });
    const top = a.findings.slice(0, 5);
    const content = cover("Search Console audit", "Technical, content and performance audit", c, a.site.replace(/^sc-domain:/, ""), `${a.periods.cur.start} to ${a.periods.cur.end}`).concat([
      { columns: [{ width: 110, stack: [{ svg: ringSvg(a.score, scoreCol), width: 96 }, { text: String(a.score), alignment: "center", bold: true, fontSize: 22, margin: [0, -64, 0, 0] }, { text: "out of 100", alignment: "center", fontSize: 7, color: C.muted, margin: [0, 0, 0, 30] }] },
        { stack: [{ text: T(`Search health: ${a.band}`), fontSize: 16, bold: true, color: scoreCol }, p(`${a.findings.filter((x) => x.kind === "issue").length} problems and ${a.findings.filter((x) => x.kind === "opportunity").length} opportunities found. A realistic estimate for working through the action plan is about ${f(a.gain)} extra clicks a month on current demand, and up to ${f(a.potential || a.gain)} if every action lands.`, { margin: [0, 4, 0, 6] }),
          p("The score starts at 100 and loses points only for problems: Critical 15, High 8, Medium 4, Low 1. Opportunities do not cost points.", { color: C.muted, fontSize: 8 })] }] },
      tiles([tile("Clicks, 90 days", f(a.cur.clicks), `${sg(ch(a.cur.clicks, a.prev.clicks), 1)} vs the 90 before`, a.cur.clicks >= a.prev.clicks ? C.good : C.crit), tile("Impressions", f(a.cur.impressions), sg(ch(a.cur.impressions, a.prev.impressions), 1)),
        tile("CTR", pc(a.cur.ctr, 2), `was ${pc(a.prev.ctr, 2)}`), tile("Avg position", a.cur.position.toFixed(1), `was ${a.prev.position.toFixed(1)}`), tile("Last year", a.yoy ? sg(ch(a.cur.clicks, a.yoy.clicks), 1) : "—", "clicks vs same 90 days")]),
      h2("The five things that matter most"), { ol: top.map((x) => ({ text: [{ text: T(x.title), bold: true }, { text: T(` — ${x.action}`), color: C.muted }], margin: [0, 0, 0, 4] })) },
      h1("1. Performance trend"), p("Sixteen months of clicks and impressions by month, from final Search Console data. The month in progress is left out."),
      { svg: clicksChart, width: 515 }, { svg: imprChart, width: 515, margin: [0, 6, 0, 6] },
      h2("Branded and non-branded clicks"), p(`Branded searches carry ${pc(a.brand.share, 0)} of clicks. Non-branded growth is where SEO work shows; hidden queries sit with non-branded here.`, { color: C.muted }), { svg: brandChart, width: 515 },
      h1("2. Devices and markets"), { svg: devChart, width: 515 }, h2("Top countries"), { svg: ctyChart, width: 515 },
      h1("3. Findings"), p("Each finding gives the numbers, why it matters, and what to do. Severity reflects how much traffic is at stake."),
      ...a.findings.map(finding),
      h1("4. Action plan"), table(["When", "Do this", "Est. clicks a month", "Effort"], a.plan.map((x) => [{ text: x.when, bold: true, fontSize: 8.5, color: x.when === "This week" ? C.crit : x.when === "This month" ? C.warn : C.muted }, `${x.title}: ${x.action}`, x.impact ? f(x.impact) : "—", x.effort]), [62, "*", 64, 44]),
      h1("5. The detail"),
      h2("Page one, too few clicks (CTR gaps)"), table(["Query", "Position", "CTR", "Expected", "Extra clicks/mo"], a.ctrGaps.slice(0, 12).map((q) => [q.key, q.position.toFixed(1), pc(q.ctr, 2), pc(q.expectedCtr, 1), f(q.gain)]), ["*", 48, 44, 50, 64]),
      h2("Striking distance (positions 8 to 20)"), table(["Query", "Page", "Impressions", "Position", "Extra clicks/mo"], a.striking.slice(0, 12).map((q) => [q.key, path(q.page), f(q.impressions), q.position.toFixed(1), f(q.gain)]), ["*", 130, 56, 44, 60]),
      h2("Cannibalisation"), table(["Query", "Competing pages (position)"], a.cannibal.slice(0, 10).map((x) => [x.query, x.pages.map((pg) => `${path(pg.page)} (${pg.position.toFixed(1)})`).join("\n")]), [150, "*"]),
      h2("Content decay"), table(["Page", ...a.periods.months.map((m) => m.start.slice(0, 7)), "Lost"], a.decay.slice(0, 10).map((x) => [path(x.key), x.a, x.b, x.c, { text: "-" + x.lost, color: C.crit, fontSize: 8.5 }]), ["*", 46, 46, 46, 40]),
      h2("Questions to answer"), table(["Question", "Impressions", "Position"], a.questions.slice(0, 12).map((q) => [q.key, f(q.impressions), q.position.toFixed(1)]), ["*", 60, 50]),
      h2("Top pages"), table(["Page", "Clicks", "Change", "Impressions", "CTR", "Position"], a.pages.slice(0, 15).map((x) => [path(x.key), f(x.clicks), { text: (x.diff > 0 ? "+" : "") + f(x.diff), color: x.diff < 0 ? C.crit : C.good, fontSize: 8.5 }, f(x.impressions), pc(x.ctr, 2), x.position.toFixed(1)]), ["*", 40, 44, 56, 40, 40]),
      h2("Index inspection of the top pages"), table(["Page", "Index", "Coverage", "Last crawl", "Canonical"], a.inspect.slice(0, 20).map((x) => [path(x.url), { text: x.verdict || (x.error ? "Error" : ""), color: x.verdict === "PASS" ? C.good : C.crit, bold: true, fontSize: 8 }, x.coverage || x.error || "", (x.lastCrawl || "").slice(0, 10), x.googleCanonical && x.userCanonical && x.googleCanonical !== x.userCanonical ? "Google chose another" : "OK"]), ["*", 40, 110, 50, 60]),
      h2("Sitemaps"), (a.sitemaps || []).length ? table(["Sitemap", "Last read", "URLs", "Errors", "Warnings"], a.sitemaps.map((s) => [s.path, s.lastDownloaded.slice(0, 10), s.submitted, s.errors, s.warnings]), ["*", 56, 40, 36, 44]) : p("No sitemap is submitted.", { color: C.crit }),
      h1("How this audit works"),
      { ul: ["Periods: the last 90 days of final data against the 90 days before; the same 90 days last year where 16 months are available; the last three full months for decay.",
        "CTR gaps: non-branded queries on page one with at least 200 impressions and a CTR under 60% of what this site usually earns at that position (its own median, from its non-branded queries; a blend of published CTR studies, lowered, where the site has too few queries at a position).",
        "Striking distance: non-branded queries at positions 8 to 20 with at least 150 impressions; the gain assumes a move into the top five.",
        "Cannibalisation: a non-branded query where two or more pages each take at least 10% of its impressions within 15 positions of each other.",
        "Content decay: pages that lost clicks in each of the last three months and ended at 70% or less of where they started.",
        "Estimated clicks are per month, on current demand. Each finding shows its potential if the action fully lands. The headline estimate is realistic: half the CTR rewrites, a third of the striking-distance moves (each query counted once) and half the decayed clicks recovered.",
        "Index status, canonicals, last crawl and rich results come from Google's URL Inspection for the 20 pages with the most clicks."].map((t) => ({ text: T(t), color: C.muted, fontSize: 8.5, margin: [0, 0, 0, 4] })) }]);
    save(doc("Search Console audit", c, content), fileOk(`${c} GSC audit ${a.periods.cur.end}`) + ".pdf").catch((e) => toast("The PDF could not be built: " + e.message))
      .finally(() => { if (btn) { btn.disabled = false; btn.textContent = "Audit report (PDF)"; } });
  }
  function auditXlsx(c) {
    const r = auditRow(c); if (!r) return toast("Run the audit first.");
    const wb = XLSX.utils.book_new(); Object.entries(A.sheets(r.data.audit)).forEach(([n, aoa]) => { const ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = aoa[0] && aoa[0].length > 6 ? Array(aoa[0].length).fill({ wch: 18 }).map((x, i) => (i === 0 ? { wch: 60 } : x)) : [{ wch: 50 }, { wch: 40 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 }];
      if (n === "Findings") ws["!cols"] = [{ wch: 10 }, { wch: 12 }, { wch: 14 }, { wch: 46 }, { wch: 60 }, { wch: 60 }, { wch: 60 }, { wch: 14 }, { wch: 8 }];
      XLSX.utils.book_append_sheet(wb, ws, n.slice(0, 31)); });
    XLSX.writeFile(wb, fileOk(`${c} GSC audit ${r.data.audit.periods.cur.end}`) + ".xlsx");
  }

  // The audit panel on the SEO pulse card.
  function panel(m) {
    const r = auditRow(m.name), a = r && r.data.audit, id = S.clientIds[m.name];
    const tone = a ? (a.score >= 85 ? "good" : a.score >= 60 ? "warn" : "crit") : "";
    return `<div class="audit"><div class="row"><h3 style="margin:0">GSC audit</h3><span class="small muted">${a ? `Run ${esc(fmtD(r.data.at.slice(0, 10), true))} by ${esc(r.data.by || "someone")}` : "Not run yet"}</span></div>
      ${a ? `<div class="row" style="justify-content:flex-start;gap:16px;align-items:center">${scoreRing(a.score, { good: "pass", warn: "fix", crit: "false_flag" }[tone], 74)}
        <div class="stack" style="gap:2px"><b>Search health: ${esc(a.band)}</b><span class="small muted">${a.findings.filter((x) => x.kind === "issue").length} problems, ${a.findings.filter((x) => x.kind === "opportunity").length} opportunities. The plan is worth about ${a.gain.toLocaleString("en-IN")} extra clicks a month (realistic), up to ${(a.potential || a.gain).toLocaleString("en-IN")}.</span></div></div>
        <ul class="insights">${a.findings.slice(0, 5).map((x) => `<li class="${x.kind === "opportunity" ? "up" : x.sev === "Critical" || x.sev === "High" ? "down" : "note"}"><b>${esc(x.title)}</b><br><span class="small">${esc(x.action)}</span></li>`).join("")}</ul>`
        : `<p class="small muted">Reads 16 months of Search Console and inspects the top 20 pages: trend, branded and non-branded, devices, countries, CTR gaps, striking distance, cannibalisation, content decay, zero-click pages, questions, sitemaps, indexing, canonicals and rich results. Every finding comes with the evidence, the reason and what to do.</p>`}
      <div class="row" style="justify-content:flex-start;gap:8px;flex-wrap:wrap"><button type="button" data-act="repAudit" data-id="${esc(m.name)}" ${api.kind === "demo" ? "disabled title=\"The preview cannot reach Google\"" : ""}>${a ? "Run again" : "Run the GSC audit"}</button>
        ${a ? `<button type="button" class="primary" data-act="repAuditPdf" data-id="${esc(m.name)}">Audit report (PDF)</button><button type="button" data-act="repAuditXlsx" data-id="${esc(m.name)}">Audit report (Excel)</button>` : ""}
        <span class="small" id="aud-${esc(id)}" role="status"></span></div></div>`;
  }

  document.addEventListener("click", (ev) => { const b = ev.target.closest("[data-act]"); if (!b || !/^rep/.test(b.dataset.act)) return; const id = b.dataset.id, a = b.dataset.act;
    if (a === "repPerfPdf") perfPdf(id, b); else if (a === "repAudit") runAudit(id, b); else if (a === "repAuditPdf") auditPdf(id, b); else if (a === "repAuditXlsx") auditXlsx(id); });
  window.Reports = { panel, perfPdf, auditPdf, auditXlsx, runAudit, nextSteps };
})();
