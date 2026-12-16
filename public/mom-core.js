// Month-on-month Search Console analysis, in the agency's own seven-tab format: Summary, Branded Queries,
// Blogs Wins, Pages, Queries, Non-Branded Pages, Non-Branded Queries. Pure functions: the screen, the Excel
// export and the tests all use this file. The pull itself is the googleMom step on the server.
(function (root) {
  "use strict";
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const ord = (d) => { const n = Number(d); return String(n).padStart(2, "0") + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"); };
  // "01st Nov - 30th Nov 26", the way the team labels a month.
  const label = (s) => `${ord(s.start.slice(8))} ${MON[+s.start.slice(5, 7) - 1]} - ${ord(s.end.slice(8))} ${MON[+s.end.slice(5, 7) - 1]} ${s.end.slice(2, 4)}`;
  const monthOf = (y, m) => { const last = new Date(Date.UTC(y, m, 0)).getUTCDate(), p = `${y}-${String(m).padStart(2, "0")}`; return { start: `${p}-01`, end: `${p}-${String(last).padStart(2, "0")}` }; };
  // The last full month and the one before it. Search Console's last 3 days are not final, so in the first
  // three days of a month the month before last is the newest full one.
  function months(today) {
    const d = new Date(Date.parse(String(today).slice(0, 10)) - 3 * 864e5);
    let y = d.getUTCFullYear(), m = d.getUTCMonth();            // month index 0-11 of "3 days ago"; the full month before it
    if (m === 0) { y--; m = 12; }
    const cur = monthOf(y, m), prev = m === 1 ? monthOf(y - 1, 12) : monthOf(y, m - 1);
    return { cur, prev };
  }

  const esc = (w) => String(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const brandRe = (terms) => (terms && terms.length ? new RegExp(terms.map(esc).join("|"), "i") : null);
  // Page type from the address: the client's own rules first ("/stay/*/itinerary/ = Itinerary"), then the common ones.
  function pageType(url, rules) {
    let p = String(url || "").replace(/^https?:\/\/[^/]+/i, "") || "/";
    for (const r of rules || []) { try { if (new RegExp(r.pattern, "i").test(p)) return r.type; } catch (e) { /* a bad rule is skipped */ } }
    const segs = p.replace(/[?#].*$/, "").split("/").filter(Boolean);
    if (!segs.length || /^(home|index(\.\w+)?)$/i.test(segs[segs.length - 1])) return "Home page";
    if (/blog|article|news|guide|post/i.test(segs[0])) return "Blog";
    if (/product|shop|item|p$/i.test(segs[0])) return "Product";
    if (/categor|collection|c$/i.test(segs[0])) return "Category";
    return segs.length === 1 ? "Landing page" : segs.length === 2 ? "Category" : "Listing page";
  }
  // Client rules are typed one per line: "/stay/[^/]+$ = Destination".
  const parseRules = (text) => String(text || "").split(/\n+/).map((l) => { const m = l.match(/^\s*(.+?)\s*=\s*(.+?)\s*$/); return m ? { pattern: m[1], type: m[2] } : null; }).filter(Boolean).slice(0, 30);

  // Two lists of rows ({key, clicks, impressions, ctr, position}) joined by key into one row per page or query.
  function join(now, before, kind, rules, re) {
    const map = new Map();
    (now || []).forEach((r) => map.set(r.key, { key: r.key, n: r, p: null }));
    (before || []).forEach((r) => { const x = map.get(r.key); if (x) x.p = r; else map.set(r.key, { key: r.key, n: null, p: r }); });
    return [...map.values()].map((x) => {
      const n = x.n || { clicks: 0, impressions: 0, ctr: 0, position: 0 }, p = x.p || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
      return { key: x.key, type: kind === "page" ? pageType(x.key, rules) : re && re.test(x.key) ? "Branded" : "Non - branded",
        clicks: [n.clicks, p.clicks], impressions: [n.impressions, p.impressions], ctr: [n.ctr, p.ctr], position: [n.position, p.position] };
    });
  }
  const dClicks = (r) => r.clicks[0] - r.clicks[1];

  // raw: what googleMom returns. {months:[cur, prev], totals:{overall:[a,b], branded:[a,b], nonBranded:[a,b]}, pages:[a,b], queries:[a,b], nbPages:[a,b], nbQueries:[a,b]}
  function build(raw, terms, rules) {
    const re = brandRe(terms), [cur, prev] = raw.months;
    const pages = join(raw.pages[0], raw.pages[1], "page", rules), queries = join(raw.queries[0], raw.queries[1], "query", rules, re);
    const nbPages = join(raw.nbPages[0], raw.nbPages[1], "page", rules), nbQueries = join(raw.nbQueries[0], raw.nbQueries[1], "query", rules, re).filter((q) => !re || !re.test(q.key));
    const losers = (xs) => xs.slice().sort((a, b) => dClicks(a) - dClicks(b) || b.clicks[1] - a.clicks[1]);
    const gainers = (xs) => xs.slice().sort((a, b) => dClicks(b) - dClicks(a) || b.clicks[0] - a.clicks[0]);
    return { cur, prev, curLabel: label(cur), prevLabel: label(prev), terms: terms || [], totals: raw.totals,
      pages: losers(pages), queries: losers(queries), brandedQueries: losers(queries.filter((q) => q.type === "Branded")),
      blogWins: gainers(pages.filter((p) => p.type === "Blog")).filter((p) => dClicks(p) > 0),
      nbPages: gainers(nbPages), nbQueries: gainers(nbQueries) };
  }

  // Numbers the way the sheet writes them. CTR is a share (0.0148), shown as a percentage with two places.
  const pct2 = (v) => (v * 100).toFixed(2) + "%";
  const num = (v) => Math.round(v);
  const pos = (v) => (v ? Number(Number(v).toFixed(2)) : 0);
  // Position: lower is better, so the change is before minus now (a positive number is an improvement).
  const posDiff = (r) => (r.position[0] && r.position[1] ? Number((r.position[1] - r.position[0]).toFixed(2)) : "");
  const rowCells = (r) => [num(r.clicks[0]), num(r.clicks[1]), num(dClicks(r)), num(r.impressions[0]), num(r.impressions[1]), num(r.impressions[0] - r.impressions[1]),
    pct2(r.ctr[0]), pct2(r.ctr[1]), pct2(r.ctr[0] - r.ctr[1]), pos(r.position[0]), pos(r.position[1]), posDiff(r)];
  function head(first, typed, cl, pl) {
    const pre = typed ? ["", ""] : [""], cols = [cl, pl, "Diff."];
    return [pre.concat(["Clicks", "", "", "Impressions", "", "", "CTR", "", "", "Position"]),
      [first].concat(typed ? [typed] : [], cols, cols, cols, cols)];
  }
  const change = (a, b) => (b ? ((a - b) / b * 100).toFixed(2) + "%" : "");
  function summaryRows(t, cl, pl) {
    const o = t.overall, nb = t.nonBranded, out = [["Month", cl, pl, "Diff.", "% Change"]];
    const line = (name, a, b, kind) => out.push(kind === "ctr" ? [name, pct2(a), pct2(b), pct2(a - b), change(a, b)]
      : kind === "pos" ? [name, pos(a), pos(b), Number((b - a).toFixed(2)), b ? ((b - a) / a * 100).toFixed(2) + "%" : ""]
      : [name, num(a), num(b), num(a - b), change(a, b)]);
    line("Clicks", o[0].clicks, o[1].clicks); line("Impressions", o[0].impressions, o[1].impressions);
    line("CTR", o[0].ctr, o[1].ctr, "ctr"); line("Avg Position", o[0].position, o[1].position, "pos");
    line("Non-branded impressions", nb[0].impressions, nb[1].impressions); line("Non-branded clicks", nb[0].clicks, nb[1].clicks);
    line("Non-branded CTR", nb[0].ctr, nb[1].ctr, "ctr"); line("Non-branded Position", nb[0].position, nb[1].position, "pos");
    return out;
  }
  // The seven tabs, as arrays of rows, in the order and wording of the team's sheet.
  function sheets(m) {
    const cl = m.curLabel, pl = m.prevLabel, list = (first, typed, rows, n) => head(first, typed, cl, pl).concat(rows.slice(0, n).map((r) => [r.key].concat(typed ? [r.type] : [], rowCells(r))));
    const summary = summaryRows(m.totals, cl, pl).concat([[]], list("Top Pages", "Page Type", m.pages, 10), [[]], list("Top Queries", "Query Type", m.queries, 10),
      [[]], [["Non-Branded Pages"]], list("Top Pages", "Page type", m.nbPages, 10), [[]], [["Non-Branded Queries"]], list("Top Queries", "Query type", m.nbQueries, 10));
    return { "Summary": summary, "Branded Queries": list("Top Queries", null, m.brandedQueries, 1000), "Blogs Wins": list("Top Pages", null, m.blogWins, 1000),
      "Pages": list("Top Pages", "Page type", m.pages, 1000), "Queries": list("Top Queries", "Query type", m.queries, 1000),
      "Non-Branded Pages": list("Top Pages", "Page type", m.nbPages, 1000), "Non-Branded Queries": list("Top Queries", "Query type", m.nbQueries, 1000) };
  }

  // What changed, in sentences a strategist would say in the client call. Rules only: each one names its numbers.
  function insights(m) {
    const o = m.totals.overall, nb = m.totals.nonBranded, br = m.totals.branded, out = [], say = (tone, text) => out.push({ tone, text });
    const p = (a, b) => (b ? Math.round((a - b) / b * 1000) / 10 : null), sg = (v) => (v > 0 ? "+" : "") + v + "%", f = (v) => Math.round(v).toLocaleString("en-IN");
    const dc = o[0].clicks - o[1].clicks, ci = p(o[0].impressions, o[1].impressions), cc = p(o[0].ctr, o[1].ctr);
    say(dc < 0 ? "down" : "up", `Clicks ${dc < 0 ? "fell" : "rose"} ${Math.abs(p(o[0].clicks, o[1].clicks))}% month on month: ${f(o[1].clicks)} → ${f(o[0].clicks)} (${dc > 0 ? "+" : ""}${f(dc)}).`);
    if (ci != null && cc != null && ci > 20 && cc < -20) say("note", `Impressions ${sg(ci)} but CTR ${sg(cc)}: the site is showing for many more searches it does not win clicks on yet. That is new visibility, not lost demand.`);
    if (br && br[1].clicks) { const b = br[0].clicks - br[1].clicks, n = nb[0].clicks - nb[1].clicks;
      say(b < 0 ? "down" : "up", `Branded clicks ${sg(p(br[0].clicks, br[1].clicks))} (${b > 0 ? "+" : ""}${f(b)}); non-branded ${sg(p(nb[0].clicks, nb[1].clicks))} (${n > 0 ? "+" : ""}${f(n)}).${b < 0 && n > 0 ? " The fall is in branded search, which follows demand for the brand more than SEO work." : ""}`); }
    const hidden = o[0].clicks - (br ? br[0].clicks : 0) - nb[0].clicks;
    if (br && br[0].clicks && hidden > o[0].clicks * 0.05) say("note", `${f(hidden)} clicks (${Math.round(hidden / o[0].clicks * 100)}%) came from searches Google hides for privacy. They are in the overall figure but in neither branded nor non-branded, so those two do not add up to the total.`);
    const lost = m.pages.filter((r) => dClicks(r) < 0), top = lost.slice(0, 5), topLost = -top.reduce((s, r) => s + dClicks(r), 0), allLost = -lost.reduce((s, r) => s + dClicks(r), 0);
    const share = allLost ? Math.round(topLost / allLost * 100) : 0;
    if (top.length) say("down", `${share >= 100 ? `All the lost clicks are on ${top.length === 1 ? "one page" : top.length + " pages"}` : `${top.length} pages carry ${share}% of the clicks pages lost`}: ${top.map((r) => `${r.key.replace(/^https?:\/\/[^/]+/, "") || "/"} (${f(dClicks(r))})`).join(", ")}.`);
    const posLost = m.pages.slice(0, 20).filter((r) => r.position[0] && r.position[1] && r.position[0] - r.position[1] >= 1 && dClicks(r) < 0).slice(0, 3);
    if (posLost.length) say("down", `Ranking slipped on ${posLost.map((r) => `${r.key.replace(/^https?:\/\/[^/]+/, "")} (${r.position[1].toFixed(1)} → ${r.position[0].toFixed(1)})`).join(", ")}: check these first for content, internal links or a competitor that moved.`);
    const ctrLost = m.pages.slice(0, 20).filter((r) => r.impressions[0] >= r.impressions[1] && r.ctr[1] > 0 && r.ctr[0] / r.ctr[1] < 0.7 && dClicks(r) < 0).slice(0, 3);
    if (ctrLost.length) say("down", `Same or more impressions, fewer clicks on ${ctrLost.map((r) => `${r.key.replace(/^https?:\/\/[^/]+/, "")} (CTR ${pct2(r.ctr[1])} → ${pct2(r.ctr[0])})`).join(", ")}: look at the title and description against what now shows above them.`);
    const wins = m.blogWins.slice(0, 3); if (wins.length) say("up", `Blog wins: ${wins.map((r) => `${r.key.replace(/^https?:\/\/[^/]+/, "")} (+${f(dClicks(r))})`).join(", ")}.`);
    const nq = m.nbQueries.filter((q) => dClicks(q) > 0).slice(0, 3); if (nq.length) say("up", `New non-branded demand: ${nq.map((q) => `“${q.key}” (+${f(dClicks(q))})`).join(", ")}.`);
    const lq = m.queries.filter((q) => dClicks(q) < 0).slice(0, 3); if (lq.length) say("down", `Queries that lost the most: ${lq.map((q) => `“${q.key}” (${f(dClicks(q))})`).join(", ")}.`);
    return out;
  }

  root.MomCore = { months, label, pageType, parseRules, build, sheets, insights, brandRe };
})(typeof window !== "undefined" ? window : globalThis);
