// The Search Console audit: what a senior SEO strategist reads out of Search Console, written as rules. Pure
// functions only. The pull is googleAudit and googleInspect on the server; the PDF and Excel are built from this.
// Every finding carries its evidence (numbers), the logic (why it matters), what to do, and an estimated impact.
(function (root) {
  "use strict";
  const DAY = 864e5, iso = (t) => new Date(t).toISOString().slice(0, 10), back = (today, n) => iso(Date.parse(today) - n * DAY);
  // Clicks a result usually gets at each position. A blend of published CTR studies: a yardstick, not a promise.
  const CURVE = [0, 0.28, 0.155, 0.105, 0.075, 0.055, 0.043, 0.034, 0.028, 0.023, 0.019];
  const expected = (pos) => (pos <= 1 ? CURVE[1] : pos <= 10 ? CURVE[Math.round(pos)] : pos <= 20 ? 0.011 : pos <= 30 ? 0.005 : 0.002);
  const pct = (a, b) => (b ? (a - b) / b : null), f = (n) => Math.round(n).toLocaleString("en-IN"), pc = (v, d = 1) => (v == null ? "—" : (v * 100).toFixed(d) + "%");
  const sign = (v, d = 0) => (v == null ? "—" : `${v > 0 ? "+" : ""}${(v * 100).toFixed(d)}%`);
  const path = (u) => String(u || "").replace(/^https?:\/\/[^/]+/i, "") || "/";

  // The windows: the last 90 days of final data against the 90 before; the last three full months; 16 months by day.
  function periods(today) {
    const end = back(today, 3), cur = { start: back(end, 89), end }, prev = { start: back(cur.start, 90), end: back(cur.start, 1) };
    const d = new Date(Date.parse(end)), months = [];
    for (let k = 3; k >= 1; k--) { const a = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - k, 1)), b = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - k + 1, 0)); months.push({ start: iso(a), end: iso(b) }); }
    return { cur, prev, months, trend: { start: back(end, 480), end } };
  }
  const agg = (rows) => { const c = rows.reduce((s, r) => s + r.clicks, 0), i = rows.reduce((s, r) => s + r.impressions, 0), pw = rows.reduce((s, r) => s + r.position * r.impressions, 0);
    return { clicks: c, impressions: i, ctr: i ? c / i : 0, position: i ? pw / i : 0 }; };
  const within = (rows, sp) => rows.filter((r) => r.keys[0] >= sp.start && r.keys[0] <= sp.end);
  function monthly(rows, end) {
    const by = {}; rows.forEach((r) => { const m = r.keys[0].slice(0, 7); (by[m] = by[m] || []).push(r); });
    // A month with fewer than 25 days of data (the first, cut by the 16-month window, and the one in progress) is marked partial.
    return Object.keys(by).sort().map((m) => Object.assign({ month: m, days: by[m].length, partial: m === String(end).slice(0, 7) || by[m].length < 25 }, agg(by[m])));
  }
  const keyed = (rows, i = 0) => new Map(rows.map((r) => [r.keys[i], r]));
  function join(cur, prev) {
    const a = keyed(cur), b = keyed(prev), out = [];
    new Set([...a.keys(), ...b.keys()]).forEach((k) => { const x = a.get(k) || { clicks: 0, impressions: 0, ctr: 0, position: 0 }, y = b.get(k) || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
      out.push({ key: k, clicks: x.clicks, prevClicks: y.clicks, diff: x.clicks - y.clicks, impressions: x.impressions, prevImpressions: y.impressions, ctr: x.ctr, prevCtr: y.ctr, position: x.position, prevPosition: y.position }); });
    return out;
  }
  const isBrand = (terms) => { const re = terms && terms.length ? new RegExp(terms.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "i") : null; return (q) => Boolean(re && re.test(q)); };
  const QUESTION = /^(how|what|why|when|where|which|who|whom|can|could|is|are|does|do|did|should|will|best way)\b|\?$/i;

  function analyse(raw, inspect, opts) {
    const P = raw.periods, brand = isBrand(raw.terms), today = (opts && opts.today) || P.cur.end;
    const cur = agg(within(raw.trend, P.cur)), prev = agg(within(raw.trend, P.prev));
    const yoySpan = { start: back(P.cur.start, 364), end: back(P.cur.end, 364) }, yoyRows = within(raw.trend, yoySpan), yoy = yoyRows.length >= 80 ? agg(yoyRows) : null;
    const months = monthly(raw.trend, P.trend.end), bMonths = monthly(raw.brandTrend || [], P.trend.end);
    const brandSplit = months.map((m) => { const b = bMonths.find((x) => x.month === m.month) || { clicks: 0 }; return { month: m.month, branded: b.clicks, other: Math.max(0, m.clicks - b.clicks), partial: m.partial }; });
    const bCur = agg(within(raw.brandTrend || [], P.cur)), bPrev = agg(within(raw.brandTrend || [], P.prev));
    const devices = join(raw.devCur.map((r) => r), raw.devPrev).map((d) => Object.assign(d, { key: d.key.charAt(0) + d.key.slice(1).toLowerCase() }));
    const ctTot = raw.country.reduce((s, r) => s + r.clicks, 0) || 1, countries = raw.country.slice(0, 10).map((r) => ({ key: r.keys[0].toUpperCase(), clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position, share: r.clicks / ctTot }));
    const pages = join(raw.pagesCur, raw.pagesPrev).sort((a, b) => b.clicks - a.clicks), queries = join(raw.queriesCur, raw.queriesPrev).sort((a, b) => b.clicks - a.clicks);
    queries.forEach((q) => { q.branded = brand(q.key); });
    const bestPage = {}; raw.queryPage.forEach((r) => { const q = r.keys[0]; if (!bestPage[q] || r.impressions > bestPage[q].impressions) bestPage[q] = { page: r.keys[1], impressions: r.impressions }; });

    // The site's own CTR at each position, from its non-branded queries: the fair yardstick, because a travel or
    // local query whose results are full of maps and boxes never gets the industry's CTR. Industry figures fill gaps.
    const own = {}; queries.filter((q) => !q.branded && q.impressions >= 200 && q.position >= 1 && q.position <= 20).forEach((q) => { const b = Math.min(20, Math.round(q.position)); (own[b] = own[b] || []).push(q.ctr); });
    const med = (xs) => { const v = xs.slice().sort((x, y) => x - y); return v[Math.floor(v.length / 2)]; };
    const target = (pos) => { const b = Math.min(20, Math.max(1, Math.round(pos))), xs = own[b]; return xs && xs.length >= 5 ? Math.min(expected(pos), med(xs)) : expected(pos) * 0.6; };
    // Opportunities and problems, each a list of rows with its own logic.
    const ctrGaps = queries.filter((q) => !q.branded && q.position > 0 && q.position <= 10 && q.impressions >= 200 && q.ctr < target(q.position) * 0.6)
      .map((q) => Object.assign(q, { expectedCtr: target(q.position), gain: Math.round(q.impressions * (target(q.position) - q.ctr) / 3), page: (bestPage[q.key] || {}).page || "" }))
      .filter((q) => q.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, 30);
    const striking = queries.filter((q) => !q.branded && q.position >= 8 && q.position <= 20 && q.impressions >= 150)
      .map((q) => Object.assign({}, q, { gain: Math.round(Math.max(0, q.impressions * target(5) - q.clicks) / 3), page: (bestPage[q.key] || {}).page || "" }))
      .sort((a, b) => b.gain - a.gain).slice(0, 30);
    const byQ = {}; raw.queryPage.forEach((r) => { if (brand(r.keys[0])) return; (byQ[r.keys[0]] = byQ[r.keys[0]] || []).push(r); });
    const cannibal = Object.entries(byQ).map(([q, rs]) => { const tot = rs.reduce((s, r) => s + r.impressions, 0), ps = rs.filter((r) => r.impressions >= Math.max(20, tot * 0.1) && r.position <= 40).sort((a, b) => b.impressions - a.impressions);
      return { query: q, impressions: tot, clicks: rs.reduce((s, r) => s + r.clicks, 0), pages: ps.slice(0, 4).map((r) => ({ page: r.keys[1], impressions: r.impressions, clicks: r.clicks, position: r.position })) }; })
      .filter((x) => x.impressions >= 100 && x.pages.length >= 2 && Math.abs(x.pages[0].position - x.pages[1].position) <= 15).sort((a, b) => b.impressions - a.impressions).slice(0, 25);
    const m = raw.months.map((rows) => keyed(rows));
    const decay = [...m[0].keys()].map((k) => ({ key: k, a: (m[0].get(k) || {}).clicks || 0, b: (m[1].get(k) || {}).clicks || 0, c: (m[2].get(k) || {}).clicks || 0 }))
      .filter((x) => x.a >= 30 && x.a > x.b && x.b > x.c && x.c <= x.a * 0.7).map((x) => Object.assign(x, { lost: x.a - x.c })).sort((a, b) => b.lost - a.lost).slice(0, 25);
    const zero = raw.pagesCur.filter((r) => r.impressions >= 500 && r.clicks <= Math.max(0, r.impressions * 0.0015)).map((r) => ({ key: r.keys[0], impressions: r.impressions, clicks: r.clicks, position: r.position })).sort((a, b) => b.impressions - a.impressions).slice(0, 25);
    const questions = queries.filter((q) => !q.branded && QUESTION.test(q.key) && q.impressions >= 50).sort((a, b) => b.impressions - a.impressions).slice(0, 30)
      .map((q) => Object.assign({}, q, { page: (bestPage[q.key] || {}).page || "" }));
    const newQ = queries.filter((q) => q.prevImpressions === 0 && q.clicks >= 5).sort((a, b) => b.clicks - a.clicks).slice(0, 20);
    const lostQ = queries.filter((q) => q.clicks === 0 && q.prevClicks >= 10).sort((a, b) => b.prevClicks - a.prevClicks).slice(0, 20);
    const decliners = pages.filter((p) => p.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, 25), gainers = pages.filter((p) => p.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 25);
    const longTail = (() => { const t = raw.queriesCur.reduce((s, r) => s + r.impressions, 0); return t ? raw.queriesCur.filter((r) => r.keys[0].split(/\s+/).length >= 4).reduce((s, r) => s + r.impressions, 0) / t : 0; })();

    // Findings: problems take points off the score; opportunities do not. Every one says why and what to do.
    const F = [], add = (o) => F.push(Object.assign({ kind: "issue", effort: "Medium", impact: 0 }, o));
    const ch = pct(cur.clicks, prev.clicks), ci = pct(cur.impressions, prev.impressions), cc = pct(cur.ctr, prev.ctr), yc = yoy ? pct(cur.clicks, yoy.clicks) : null;
    if (ch != null && ch <= -0.1) add({ sev: ch <= -0.25 ? "Critical" : "High", area: "Performance", title: `Clicks down ${sign(ch)} over the last 90 days`,
      evidence: `${f(prev.clicks)} → ${f(cur.clicks)} clicks; impressions ${sign(ci)}, CTR ${sign(cc)}, position ${prev.position.toFixed(1)} → ${cur.position.toFixed(1)}.${yc != null ? ` Against the same 90 days last year: ${sign(yc)}.` : ""}`,
      why: yc != null && yc > -0.05 ? "Down on the quarter but not on last year, so part of this is seasonal demand." : "Down on the quarter and not explained by the season, so something on the site or in the results changed.",
      action: "Start with the pages that lost the most clicks (Decliners) and check each for ranking, indexing, and changes in what Google shows above it.", impact: Math.round((prev.clicks - cur.clicks) / 3), effort: "Medium" });
    if (ci != null && cc != null && ci > 0.2 && cc < -0.2) add({ sev: "Medium", kind: "insight", area: "Performance", title: `Impressions ${sign(ci)} while CTR ${sign(cc)}`,
      evidence: `Impressions ${f(prev.impressions)} → ${f(cur.impressions)}; CTR ${pc(prev.ctr, 2)} → ${pc(cur.ctr, 2)}.`, why: "The site now shows for many more searches, mostly lower down or for broader intent. That is new visibility, not lost demand.",
      action: "Use the CTR gaps and Striking distance tabs to turn the new impressions into clicks.", effort: "Low" });
    const bShare = cur.clicks ? bCur.clicks / cur.clicks : 0;
    if (raw.terms && raw.terms.length && bShare > 0.6) add({ sev: "Medium", kind: "insight", area: "Brand", title: `${pc(bShare, 0)} of clicks are branded`,
      evidence: `${f(bCur.clicks)} of ${f(cur.clicks)} clicks came from searches for the brand.`, why: "Branded search follows marketing and demand for the brand. The SEO work shows in non-branded search, and here it is the smaller part.",
      action: "Set non-branded click targets on the SEO pulse page and grow them with the Striking distance and Question tabs.", effort: "High" });
    const mob = devices.find((d) => /mobile/i.test(d.key)), desk = devices.find((d) => /desktop/i.test(d.key));
    if (mob && desk && mob.impressions > 500 && desk.impressions > 500 && (mob.ctr < desk.ctr * 0.7 || mob.position - desk.position > 2)) add({ sev: "Medium", area: "Devices", title: "Mobile does worse than desktop",
      evidence: `Mobile CTR ${pc(mob.ctr, 2)} at position ${mob.position.toFixed(1)}; desktop ${pc(desk.ctr, 2)} at ${desk.position.toFixed(1)}.`, why: "Google indexes the mobile page first. A gap this size usually means the mobile page is slower, hides content, or its snippet is cut short.",
      action: "Check Core Web Vitals and the mobile layout of the top pages; keep titles under about 55 characters so they are not cut on phones.", effort: "Medium", impact: Math.round(mob.impressions * (desk.ctr - mob.ctr) * 0.5 / 3) });
    const ctrGain = ctrGaps.reduce((s, q) => s + q.gain, 0);
    if (ctrGaps.length) add({ sev: ctrGain > cur.clicks / 30 ? "High" : "Medium", kind: "opportunity", area: "CTR", title: `${ctrGaps.length} queries rank on page one but win too few clicks`,
      evidence: ctrGaps.slice(0, 3).map((q) => `“${q.key}” position ${q.position.toFixed(1)}, CTR ${pc(q.ctr, 2)} against about ${pc(q.expectedCtr, 1)} expected`).join("; ") + ".",
      why: "At these positions this site's other pages earn far more clicks. The ranking is there; the title and description are not winning the click, or a rich result is taking it.",
      action: "Rewrite the title and meta description of each page for its main query: lead with the answer, add a number or year, and match the searcher's intent. Add FAQ or review schema where it fits.", impact: ctrGain, effort: "Low" });
    const strGain = striking.reduce((s, q) => s + q.gain, 0);
    if (striking.length) add({ sev: "High", kind: "opportunity", area: "Rankings", title: `${striking.length} queries are in striking distance (positions 8 to 20)`,
      evidence: striking.slice(0, 3).map((q) => `“${q.key}” at ${q.position.toFixed(1)} with ${f(q.impressions)} impressions`).join("; ") + ".",
      why: "Moving from the bottom of page one or page two into the top five multiplies clicks; these pages already rank, so they move fastest.",
      action: "For each query, improve the page that ranks: cover the subtopics the top three cover, add internal links from strong pages with the query as anchor, refresh the date and facts.", impact: strGain, effort: "Medium" });
    if (cannibal.length >= 2) add({ sev: cannibal.length >= 8 ? "High" : "Medium", area: "Content", title: `${cannibal.length} queries are split between two or more pages`,
      evidence: cannibal.slice(0, 3).map((x) => `“${x.query}”: ${x.pages.map((p) => `${path(p.page)} (${p.position.toFixed(1)})`).join(" vs ")}`).join("; ") + ".",
      why: "When two pages compete for one query, Google swaps between them and neither ranks as well as one strong page would.",
      action: "Pick one page per query. Merge the weaker page into it with a 301, or change the weaker page's focus and link it to the main one.", impact: Math.round(cannibal.reduce((s, x) => s + x.impressions, 0) * 0.01 / 3), effort: "Medium" });
    const lostDecay = decay.reduce((s, x) => s + x.lost, 0);
    if (decay.length) add({ sev: lostDecay > cur.clicks / 30 ? "High" : "Medium", area: "Content", title: `${decay.length} pages have lost clicks three months running`,
      evidence: decay.slice(0, 3).map((x) => `${path(x.key)}: ${x.a} → ${x.b} → ${x.c}`).join("; ") + ".", why: "A steady fall month after month is content decay: newer, fresher pages are overtaking it. It rarely recovers on its own.",
      action: "Refresh each page: update facts and dates, answer what the current top results answer, improve the intro and add internal links. Re-request indexing after.", impact: lostDecay, effort: "Medium" });
    if (zero.length) add({ sev: "Low", area: "Content", title: `${zero.length} ${zero.length === 1 ? "page is" : "pages are"} seen but almost never clicked`, evidence: zero.slice(0, 3).map((x) => `${path(x.key)}: ${f(x.impressions)} impressions, ${x.clicks} clicks`).join("; ") + ".",
      why: "Google shows these pages, but for searches they do not satisfy, or below results that answer first.", action: "Match each page to the queries it shows for, or retarget it; if it has no purpose, noindex it or merge it.", effort: "Low" });
    if (questions.length) add({ sev: "Medium", kind: "opportunity", area: "Content", title: `${questions.length} question searches to answer directly`, evidence: questions.slice(0, 3).map((q) => `“${q.key}” (${f(q.impressions)} impressions, position ${q.position.toFixed(1)})`).join("; ") + ".",
      why: "Question searches feed featured snippets, People Also Ask and AI answers. A short, direct answer near the top of the page is what gets picked.",
      action: "Add a Quick Answer of under 60 words and an FAQ section with these questions to the page that ranks, with FAQ schema.", impact: Math.round(questions.reduce((s, q) => s + q.impressions, 0) * 0.01 / 3), effort: "Low" });
    if (lostQ.length >= 3) add({ sev: "Medium", area: "Rankings", title: `${lostQ.length} queries that brought clicks before brought none`, evidence: lostQ.slice(0, 4).map((q) => `“${q.key}” (${q.prevClicks} → 0)`).join("; ") + ".",
      why: "A query that drops to zero clicks usually means the page fell out of the top results for it, or was removed or redirected.", action: "Check the page that used to rank for each: is it still live, indexed and on the same address?", impact: Math.round(lostQ.reduce((s, q) => s + q.prevClicks, 0) / 3), effort: "Low" });
    (raw.sitemaps || []).forEach((sm) => {
      if (sm.errors) add({ sev: "Critical", area: "Technical", title: `Sitemap has ${sm.errors} error${sm.errors === 1 ? "" : "s"}`, evidence: `${sm.path}: ${sm.errors} errors, ${sm.warnings} warnings.`, why: "Google could not read part of this sitemap, so pages in it may not be found.", action: "Open the sitemap report in Search Console, fix the errors and resubmit.", effort: "Low" });
      else if (sm.warnings) add({ sev: "Medium", area: "Technical", title: `Sitemap has ${sm.warnings} warning${sm.warnings === 1 ? "" : "s"}`, evidence: `${sm.path}: ${sm.warnings} warnings.`, why: "Warnings often mean blocked or redirected addresses in the sitemap.", action: "List only live, indexable, canonical URLs in the sitemap.", effort: "Low" });
      if (sm.lastDownloaded && Date.parse(today) - Date.parse(sm.lastDownloaded) > 30 * DAY) add({ sev: "Medium", area: "Technical", title: "A sitemap has not been read for over a month", evidence: `${sm.path} was last read on ${sm.lastDownloaded.slice(0, 10)}.`, why: "New and changed pages are found more slowly when the sitemap is not being read.", action: "Check it returns 200 and is listed in robots.txt, then resubmit it.", effort: "Low" }); });
    if (raw.sitemaps && !raw.sitemaps.length) add({ sev: "High", area: "Technical", title: "No sitemap is submitted", evidence: "Search Console lists no sitemap for this property.", why: "Without a sitemap Google finds pages only through links, which is slower and misses orphan pages.", action: "Submit the XML sitemap in Search Console and add it to robots.txt.", effort: "Low" });
    const ins = (inspect || []).filter((x) => !x.error);
    const notIdx = ins.filter((x) => x.verdict && x.verdict !== "PASS"), canon = ins.filter((x) => x.googleCanonical && x.userCanonical && x.googleCanonical !== x.userCanonical);
    const stale = ins.filter((x) => x.lastCrawl && Date.parse(today) - Date.parse(x.lastCrawl) > 60 * DAY), rich = ins.filter((x) => x.richIssues && x.richIssues.length);
    if (notIdx.length) add({ sev: "Critical", area: "Indexing", title: `${notIdx.length} of the top pages ${notIdx.length === 1 ? "is" : "are"} not indexed as ${notIdx.length === 1 ? "it" : "they"} should be`, evidence: notIdx.slice(0, 3).map((x) => `${path(x.url)}: ${x.coverage || x.verdict}`).join("; ") + ".", why: "A page that is not indexed cannot rank at all, and these are pages that matter.", action: "Fix the cause shown (noindex, redirect, canonical, blocked by robots.txt), then request indexing.", effort: "Low" });
    if (canon.length) add({ sev: "High", area: "Indexing", title: `Google picked a different canonical for ${canon.length} page${canon.length === 1 ? "" : "s"}`, evidence: canon.slice(0, 3).map((x) => `${path(x.url)}: yours ${path(x.userCanonical)}, Google's ${path(x.googleCanonical)}`).join("; ") + ".", why: "Google is treating these as duplicates of another page, so the page you meant may not rank.", action: "Make the content distinct or point the canonical, internal links and sitemap at one address.", effort: "Medium" });
    if (stale.length) add({ sev: "Medium", area: "Indexing", title: `${stale.length} top page${stale.length === 1 ? " has" : "s have"} not been crawled in 60 days`, evidence: stale.slice(0, 3).map((x) => `${path(x.url)}: last crawled ${x.lastCrawl.slice(0, 10)}`).join("; ") + ".", why: "Changes to these pages are not reaching Google.", action: "Link to them from frequently crawled pages and request indexing after each update.", effort: "Low" });
    if (rich.length) add({ sev: "Medium", area: "Structured data", title: `Rich result issues on ${rich.length} page${rich.length === 1 ? "" : "s"}`, evidence: rich.slice(0, 2).map((x) => `${path(x.url)}: ${x.richIssues[0]}`).join("; ") + ".", why: "Broken structured data loses rich results such as FAQs, reviews and breadcrumbs in the listing.", action: "Fix the fields named and test the page in the Rich Results Test.", effort: "Low" });

    const W = { Critical: 15, High: 8, Medium: 4, Low: 1 }, R = { Critical: 0, High: 1, Medium: 2, Low: 3 }, E = { Low: 1, Medium: 2, High: 3 };
    const score = Math.max(0, 100 - F.filter((x) => x.kind === "issue").reduce((s, x) => s + W[x.sev], 0));
    F.sort((a, b) => R[a.sev] - R[b.sev] || b.impact - a.impact);
    // The plan: fix what blocks rankings first, then the cheapest clicks, then the content work.
    const plan = F.filter((x) => x.kind !== "insight").map((x) => Object.assign({}, x, { priority: (4 - R[x.sev]) * 10 + Math.min(30, Math.round(x.impact / 50)) - E[x.effort] * 3 }))
      .sort((a, b) => b.priority - a.priority).map((x, i) => Object.assign(x, { when: x.sev === "Critical" || (x.effort === "Low" && i < 4) ? "This week" : i < 7 ? "This month" : "This quarter" }));
    return { site: raw.site, periods: P, cur, prev, yoy, months, brandSplit, brand: { cur: bCur, prev: bPrev, share: bShare }, devices, countries, appearance: (raw.appearance || []).map((r) => ({ key: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr })),
      pages, queries, decliners, gainers, ctrGaps, striking, cannibal, decay, zero, questions, newQ, lostQ, longTail, sitemaps: raw.sitemaps, inspect: inspect || [], findings: F, plan, score,
      band: score >= 85 ? "Healthy" : score >= 60 ? "Needs work" : "At risk", potential: Math.round(ctrGain + strGain + lostDecay),
      // What usually lands: half the CTR rewrites, a third of the striking-distance moves (each query counted once), half the decay recovered.
      gain: Math.round(0.5 * ctrGain + 0.3 * striking.filter((q) => !ctrGaps.some((g) => g.key === q.key)).reduce((s, q) => s + q.gain, 0) + 0.5 * lostDecay) };
  }

  // Charts as SVG text, for the PDF and the screen alike.
  function lineChart(series, labels, o) {
    o = Object.assign({ w: 520, h: 200, pad: 34 }, o || {}); const all = series.flatMap((s) => s.values), max = Math.max(1, ...all), n = labels.length;
    const X = (i) => o.pad + (n > 1 ? i * (o.w - o.pad - 10) / (n - 1) : 0), Y = (v) => o.h - 24 - (v / max) * (o.h - 44);
    const ticks = [0, 0.5, 1].map((t) => `<line x1="${o.pad}" x2="${o.w - 10}" y1="${Y(max * t)}" y2="${Y(max * t)}" stroke="#e6e8ee"/><text x="${o.pad - 6}" y="${Y(max * t) + 4}" font-size="9" text-anchor="end" fill="#5b6170">${max * t >= 1000 ? Math.round(max * t / 100) / 10 + "k" : Math.round(max * t)}</text>`).join("");
    const lines = series.map((s) => `<polyline fill="none" stroke="${s.color}" stroke-width="2" points="${s.values.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ")}"/>`).join("");
    const xl = labels.map((l, i) => (i % Math.ceil(n / 8) === 0 || i === n - 1 ? `<text x="${X(i)}" y="${o.h - 8}" font-size="9" text-anchor="middle" fill="#5b6170">${l}</text>` : "")).join("");
    const key = series.map((s, i) => `<rect x="${o.pad + i * 120}" y="4" width="10" height="3" fill="${s.color}"/><text x="${o.pad + 14 + i * 120}" y="9" font-size="9" fill="#14161d">${s.name}</text>`).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${o.w}" height="${o.h}" viewBox="0 0 ${o.w} ${o.h}">${ticks}${lines}${xl}${key}</svg>`;
  }
  function barChart(items, o) {
    o = Object.assign({ w: 520, h: 26 * items.length + 20, color: "#cc0000" }, o || {}); const max = Math.max(1, ...items.map((x) => x.value)), lw = 170;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${o.w}" height="${o.h}" viewBox="0 0 ${o.w} ${o.h}">${items.map((x, i) => { const y = 8 + i * 26, w = (o.w - lw - 70) * x.value / max;
      return `<text x="${lw - 8}" y="${y + 13}" font-size="9.5" text-anchor="end" fill="#14161d">${String(x.label).slice(0, 34)}</text><rect x="${lw}" y="${y + 3}" width="${Math.max(2, w).toFixed(1)}" height="14" rx="3" fill="${x.color || o.color}"/><text x="${lw + w + 6}" y="${y + 13}" font-size="9" fill="#5b6170">${x.text || x.value}</text>`; }).join("")}</svg>`;
  }
  function stackChart(rows, o) {
    o = Object.assign({ w: 520, h: 200, pad: 34 }, o || {}); const max = Math.max(1, ...rows.map((r) => r.a + r.b)), n = rows.length, bw = (o.w - o.pad - 10) / n * 0.7;
    const X = (i) => o.pad + i * (o.w - o.pad - 10) / n, H = (v) => v / max * (o.h - 44);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${o.w}" height="${o.h}" viewBox="0 0 ${o.w} ${o.h}">${rows.map((r, i) => `<rect x="${X(i).toFixed(1)}" y="${(o.h - 24 - H(r.a)).toFixed(1)}" width="${bw.toFixed(1)}" height="${H(r.a).toFixed(1)}" fill="#cc0000"/><rect x="${X(i).toFixed(1)}" y="${(o.h - 24 - H(r.a) - H(r.b)).toFixed(1)}" width="${bw.toFixed(1)}" height="${H(r.b).toFixed(1)}" fill="#ffc94a"/>${i % Math.ceil(n / 8) === 0 || i === n - 1 ? `<text x="${(X(i) + bw / 2).toFixed(1)}" y="${o.h - 8}" font-size="9" text-anchor="middle" fill="#5b6170">${r.label}</text>` : ""}`).join("")}
      <rect x="${o.pad}" y="4" width="10" height="6" fill="#ffc94a"/><text x="${o.pad + 14}" y="10" font-size="9">${o.top || "Branded"}</text><rect x="${o.pad + 90}" y="4" width="10" height="6" fill="#cc0000"/><text x="${o.pad + 104}" y="10" font-size="9">${o.bottom || "Non-branded and hidden"}</text></svg>`;
  }

  // The workbook: one tab per section, the way an analyst would hand it over.
  function sheets(a) {
    const rowsQ = (xs) => xs.map((q) => [q.key, Math.round(q.clicks), Math.round(q.prevClicks), Math.round(q.diff), Math.round(q.impressions), pc(q.ctr, 2), q.position ? +q.position.toFixed(1) : ""]);
    const H = ["Clicks (last 90 days)", "Clicks (90 days before)", "Change", "Impressions", "CTR", "Position"];
    return {
      "Summary": [["Search Console audit", a.site], ["Period", `${a.periods.cur.start} to ${a.periods.cur.end}`, "compared with", `${a.periods.prev.start} to ${a.periods.prev.end}`], [],
        ["Search health score", a.score, a.band], ["Estimated extra clicks a month from the plan (realistic)", a.gain], ["Up to, if every action lands", a.potential || a.gain], [],
        ["Metric", "Last 90 days", "90 days before", "Change", "Same 90 days last year"],
        ["Clicks", Math.round(a.cur.clicks), Math.round(a.prev.clicks), sign(pct(a.cur.clicks, a.prev.clicks), 1), a.yoy ? Math.round(a.yoy.clicks) : ""],
        ["Impressions", Math.round(a.cur.impressions), Math.round(a.prev.impressions), sign(pct(a.cur.impressions, a.prev.impressions), 1), a.yoy ? Math.round(a.yoy.impressions) : ""],
        ["CTR", pc(a.cur.ctr, 2), pc(a.prev.ctr, 2), sign(pct(a.cur.ctr, a.prev.ctr), 1), a.yoy ? pc(a.yoy.ctr, 2) : ""],
        ["Average position", +a.cur.position.toFixed(1), +a.prev.position.toFixed(1), (a.prev.position - a.cur.position).toFixed(1) + " places", a.yoy ? +a.yoy.position.toFixed(1) : ""],
        ["Branded share of clicks", pc(a.brand.share, 1)], ["Long-tail share of impressions (4+ words)", pc(a.longTail, 1)]],
      "Findings": [["Severity", "Type", "Area", "Finding", "Evidence", "Why it matters", "What to do", "Est. extra clicks a month", "Effort"]].concat(a.findings.map((x) => [x.sev, x.kind, x.area, x.title, x.evidence, x.why, x.action, x.impact || "", x.effort])),
      "Action plan": [["When", "Action", "Finding", "Est. extra clicks a month", "Effort"]].concat(a.plan.map((x) => [x.when, x.action, x.title, x.impact || "", x.effort])),
      "Monthly trend": [["Month", "Clicks", "Impressions", "CTR", "Position", "Branded clicks", "Note"]].concat(a.months.map((m) => { const b = a.brandSplit.find((x) => x.month === m.month) || {}; return [m.month, Math.round(m.clicks), Math.round(m.impressions), pc(m.ctr, 2), +m.position.toFixed(1), b.branded == null ? "" : Math.round(b.branded), m.partial ? "Month in progress" : ""]; })),
      "Pages": [["Page"].concat(H)].concat(rowsQ(a.pages.slice(0, 1000))), "Decliners": [["Page"].concat(H)].concat(rowsQ(a.decliners)), "Gainers": [["Page"].concat(H)].concat(rowsQ(a.gainers)),
      "Queries": [["Query"].concat(H, ["Branded"])].concat(a.queries.slice(0, 1000).map((q, i) => rowsQ([q])[0].concat([q.branded ? "Yes" : ""]))),
      "CTR gaps": [["Query", "Page", "Impressions", "Position", "CTR", "Expected CTR", "Est. extra clicks a month"]].concat(a.ctrGaps.map((q) => [q.key, q.page, Math.round(q.impressions), +q.position.toFixed(1), pc(q.ctr, 2), pc(q.expectedCtr, 1), q.gain])),
      "Striking distance": [["Query", "Page", "Impressions", "Position", "Clicks", "Est. extra clicks a month in the top 5"]].concat(a.striking.map((q) => [q.key, q.page, Math.round(q.impressions), +q.position.toFixed(1), Math.round(q.clicks), q.gain])),
      "Cannibalisation": [["Query", "Impressions", "Page", "Page impressions", "Page position"]].concat(a.cannibal.flatMap((x) => x.pages.map((p, i) => [i ? "" : x.query, i ? "" : Math.round(x.impressions), p.page, Math.round(p.impressions), +p.position.toFixed(1)]))),
      "Content decay": [["Page", ...a.periods.months.map((m) => m.start.slice(0, 7)), "Clicks lost"]].concat(a.decay.map((x) => [x.key, x.a, x.b, x.c, x.lost])),
      "Zero-click pages": [["Page", "Impressions", "Clicks", "Position"]].concat(a.zero.map((x) => [x.key, Math.round(x.impressions), x.clicks, +x.position.toFixed(1)])),
      "Questions": [["Question", "Page", "Impressions", "Clicks", "Position"]].concat(a.questions.map((q) => [q.key, q.page, Math.round(q.impressions), Math.round(q.clicks), +q.position.toFixed(1)])),
      "New and lost queries": [["New queries", "Clicks"]].concat(a.newQ.map((q) => [q.key, Math.round(q.clicks)]), [[], ["Lost queries", "Clicks before"]], a.lostQ.map((q) => [q.key, Math.round(q.prevClicks)])),
      "Devices": [["Device", "Clicks", "Clicks before", "Impressions", "CTR", "Position"]].concat(a.devices.map((d) => [d.key, Math.round(d.clicks), Math.round(d.prevClicks), Math.round(d.impressions), pc(d.ctr, 2), +d.position.toFixed(1)])),
      "Countries": [["Country", "Clicks", "Share", "Impressions", "CTR", "Position"]].concat(a.countries.map((c) => [c.key, Math.round(c.clicks), pc(c.share, 1), Math.round(c.impressions), pc(c.ctr, 2), +c.position.toFixed(1)])),
      "Sitemaps": [["Sitemap", "Last submitted", "Last read", "Submitted URLs", "Errors", "Warnings"]].concat((a.sitemaps || []).map((s) => [s.path, s.lastSubmitted.slice(0, 10), s.lastDownloaded.slice(0, 10), s.submitted, s.errors, s.warnings])),
      "Index inspection": [["Page", "Verdict", "Coverage", "Google's canonical", "Your canonical", "Last crawl", "Robots", "Rich results", "Rich result issues"]].concat(a.inspect.map((x) => [x.url, x.verdict || x.error || "", x.coverage || "", x.googleCanonical || "", x.userCanonical || "", (x.lastCrawl || "").slice(0, 10), x.robots || "", x.rich || "", (x.richIssues || []).join("; ")]))
    };
  }

  root.AuditCore = { periods, analyse, expected, lineChart, barChart, stackChart, sheets, agg, monthly, path, pc, sign, f };
})(typeof window !== "undefined" ? window : globalThis);
