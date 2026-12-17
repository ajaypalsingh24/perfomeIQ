// The sample month for the preview (?demo). Fictional clients, built around today's date so the story is the
// same whenever it is opened: ABC Technologies at risk (56), Global Tech on watch with a traffic drop (65),
// XYZ Solutions with a blocked file (80), Northwind Retail healthy (95). Nothing here touches a real workspace.
(function (root) {
  "use strict";
  function seed(uid, now) {
    const d0 = new Date(), T = d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0") + "-" + String(d0.getDate()).padStart(2, "0");
    const P = T.slice(0, 7), day = Number(T.slice(8, 10)), last = new Date(Date.UTC(+P.slice(0, 4), +P.slice(5, 7), 0)).getUTCDate();
    const at = (n) => `${P}-${String(Math.max(1, Math.min(last, n))).padStart(2, "0")}`;   // a day of this month
    const ago = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
    const prevMonth = (k) => { const dt = new Date(Date.UTC(+P.slice(0, 4), +P.slice(5, 7) - 1 - k, 12)); return dt.toISOString().slice(0, 10); };
    const db = { user: null, clients: [], checks: [], runs: [], process_status: [], ops: [] };
    const META = { ready: { _f: 0, _c: 0, _m: 0, _n: 0, _v: 0, _s: 3 }, signoff: { _f: 1, _c: 0, _m: 0, _n: 1, _v: 0, _s: 1 }, qc: { _f: 2, _c: 0, _m: 0, _n: 2, _v: 0, _s: 0 },
      fix: { _f: 3, _c: 0, _m: 2, _n: 1, _v: 0, _s: 0 }, blocked: { _f: 4, _c: 2, _m: 1, _n: 1, _v: 0, _s: 0 } };
    const FAILS = { ready: {}, signoff: { Q8: 1 }, qc: { Q8: 2 }, fix: { Q4: 2, Q8: 1 }, blocked: { Q1: 2, Q4: 1, Q8: 1 } };
    const run = (client, name, date, state, by) => { const r = { id: uid(), client_id: client.id, name, run_date: date, row_count: 12, pass_count: state === "blocked" ? 6 : state === "fix" ? 9 : 11,
      fails: Object.assign({}, FAILS[state], META[state]), cleared: state === "ready", mode: "ai", by_name: by, created_at: date + "T10:00:00.000Z" }; db.runs.push(r); return r; };
    const op = (client, kind, period, data) => { const r = { id: uid(), client_id: client.id, kind, period, data, updated_by: "Sample", created_at: now(), updated_at: now() }; db.ops.push(r); return r; };

    const C = [
      { name: "ABC Technologies", am: "Rohan Mehta", site: "https://www.abctech.example", lines: [["SEO retainer", 70000, "monthly"], ["Reddit", 30000, "signoff"]],
        items: [["Blogs", 6, 6, "Priya Nair", "SEO retainer"], ["Reddit posts", 5, 5, "Kabir Rao", "Reddit"], ["Backlinks", 20, 1, "Meera Nair", "SEO retainer"]],
        // file state, in plan order. o = overdue, p = planned, s = sent (signed off first)
        states: { "Blogs": ["o", "o", "ready", "ready", "qc", "p"], "Reddit posts": ["s", "s", "s", "ready", "ready"], "Backlinks": ["s"] },
        invoices: { "SEO retainer": { stage: "raised", ready_at: at(1), raised_at: at(2), number: "INV-2041" }, "Reddit": { stage: "ready", ready_at: ago(3) } },
        targets: [["clicks", 12000], ["impressions", 400000], ["position", 12]], d28: { clicks: 10400, impressions: 380000, ctr: 0.027, position: 9.8 }, d7: [2600, 2550, 2480],
        draft: { version: 4, items: [["Blogs", 11, 11, "Priya Nair", "SEO retainer"], ["Reddit posts", 10, 10, "Kabir Rao", "Reddit"], ["Backlinks", 20, 1, "Meera Nair", "SEO retainer"]], lines: [["SEO retainer", 75000, "monthly"], ["Reddit", 40000, "signoff"]], note: "Client asked for 5 more blogs and 5 more Reddit posts from next month." } },
      { name: "Global Tech", am: "Meera Nair", site: "https://www.globaltech.example", terms: "global tech, globaltech", mom: true, lines: [["SEO retainer", 80000, "monthly"], ["Content", 20000, "signoff"]],
        items: [["Blogs", 4, 4, "Priya Nair", "Content"], ["Technical audit", 1, 1, "Rohan Mehta", "SEO retainer"], ["Backlinks", 15, 1, "Kabir Rao", "SEO retainer"], ["On-page report", 1, 1, "Meera Nair", "SEO retainer"], ["Search Console report", 1, 1, "Meera Nair", "SEO retainer"]],
        states: { "Blogs": ["s", "ready", "signoff", "p"], "Technical audit": ["s"], "Backlinks": ["ready"], "On-page report": ["qc"], "Search Console report": ["s"] },
        invoices: { "SEO retainer": { stage: "ready", ready_at: ago(15) } },
        targets: [["clicks", 13000], ["ctr", 0.03], ["position", 15], ["nonBranded.clicks", 7500], ["branded.ctr", 0.06]], d28: { clicks: 11800, impressions: 490000, ctr: 0.024, position: 11.2 }, d7: [2450, 3400, 3300],
        pages: [["/blog/cloud-migration-guide", 900, 500], ["/services/managed-it", 700, 450], ["/blog/zero-trust-checklist", 400, 300], ["/pricing", 300, 233], ["/", 1100, 1050]] },
      { name: "XYZ Solutions", am: "Kabir Rao", site: "https://www.xyzsolutions.example", lines: [["Retainer", 45000, "monthly"], ["Link building", 45000, "signoff"]],
        items: [["Blogs", 5, 5, "Meera Nair", "Retainer"], ["Guest posts", 4, 4, "Rohan Mehta", "Link building"], ["Backlinks", 25, 1, "Rohan Mehta", "Link building"]],
        states: { "Blogs": ["s", "s", "ready", "ready", "p"], "Guest posts": ["blocked", "qc", "ready", "ready"], "Backlinks": ["p"] },
        invoices: { "Retainer": { stage: "raised", ready_at: at(1), raised_at: at(1), number: "INV-2038" } },
        targets: [["clicks", 8000], ["position", 14]], d28: { clicks: 9100, impressions: 310000, ctr: 0.029, position: 10.5 }, d7: [2200, 2150, 2000],
        repeat: "Q4" },
      { name: "Northwind Retail", am: "Priya Nair", site: "https://www.northwind.example", lines: [["SEO retainer", 60000, "monthly"]],
        items: [["Blogs", 4, 4, "Kabir Rao", "SEO retainer"], ["Technical audit", 1, 1, "Meera Nair", "SEO retainer"], ["Monthly report", 1, 1, "Priya Nair", "SEO retainer"]],
        states: { "Blogs": ["s", "s", "ready", "qc"], "Technical audit": ["ready"], "Monthly report": ["p"] },
        invoices: { "SEO retainer": { stage: "raised", ready_at: at(1), raised_at: at(3), number: "INV-2036" } },
        targets: [["clicks", 6000], ["impressions", 200000]], d28: { clicks: 5400, impressions: 260000, ctr: 0.021, position: 13.4 }, d7: [1400, 1380, 1290] }];

    C.forEach((c, ci) => {
      const client = { id: uid(), name: c.name, created_at: "2026-07-0" + (ci + 1), account_manager: c.am, currency: "INR", payment_terms: 30, finance_email: "accounts@" + c.site.replace(/^https:\/\/www\./, ""),
        brand: { site: c.site, terms: c.terms || c.name, scope: c.items.map((i) => `${i[0]} ${i[1]}`).join("\n"), qc2: c.am, qc3: "Ajaypal Singh Rathore" } };
      db.clients.push(client);
      const scopeOf = (items, lines) => ({ items: items.map(([name, count, files, owner, line]) => ({ name, count, files, owner, line, due: 25 })), lines: lines.map(([name, amount, rule]) => ({ name, amount, rule })) });
      op(client, "scope", null, Object.assign({ version: c.draft ? 3 : 1, status: "approved", approved_by: c.am, approved_at: prevMonth(2), effective: prevMonth(2).slice(0, 7), note: "Signed SOW." }, scopeOf(c.items, c.lines)));
      if (c.draft) op(client, "scope", null, Object.assign({ version: c.draft.version, status: "draft", note: c.draft.note, effective: "" }, scopeOf(c.draft.items, c.draft.lines)));
      // This month's plan, with the runs behind each file.
      c.items.forEach(([name, count, files, owner, line]) => { const st = c.states[name];
        for (let i = 1; i <= files; i++) { const s = st[i - 1], fileName = files === 1 ? (count > 1 ? `${name} (${count})` : name) : `${name} ${i} of ${files}`;
          const spread = files === 1 ? 20 : Math.round(25 - 20 * (files - i) / (files - 1));
          const due = s === "o" ? at(day - 2 - i) : s === "p" ? at(Math.max(day + 4, 22)) : at(spread);
          let rid = null; const runState = s === "s" ? "ready" : (s === "o" || s === "p") ? null : s;
          if (runState) rid = run(client, fileName, at(Math.min(day, Number(due.slice(8)))), runState, owner).id;
          op(client, "plan", P, { key: `${name}#${i}`, group: name, name: fileName, owner, due, line, status: s === "s" ? "sent" : "planned", run_id: rid, sent_at: s === "s" ? (due < at(day - 1) ? due : at(day - 1)) : "" }); } });
      Object.entries(c.invoices).forEach(([line, inv]) => { const l = c.lines.find((x) => x[0] === line); op(client, "invoice", P, Object.assign({ line, amount: l[1] }, inv)); });
      op(client, "kpi", null, { targets: c.targets.map(([kpi, target]) => ({ kpi, target })) });
      const [now7, prev7, yoy7] = c.d7, ratio = (x) => ({ clicks: x, impressions: Math.round(x * 38), ctr: 0.026, position: c.d28.position });
      op(client, "snap", P, { week: ago(3), site: c.site, d7: ratio(now7), prev7: ratio(prev7), yoy7: ratio(yoy7), d28: c.d28, pulled_by: "Sample",
        pages: (c.pages || []).map(([page, before, nowv]) => ({ page, before, now: nowv })) });
      if (c.mom && root.MomCore) op(client, "snap", P, momSample(c.site));
      if (c.mom && root.AuditCore) op(client, "snap", P, { type: "audit", at: new Date().toISOString(), by: "Sample", site: c.site, audit: auditSample(c.site) });
      op(client, "event", null, { text: `Scope v${c.draft ? 3 : 1} approved`, by: c.am, at: prevMonth(2), type: "scope" });
      // History for the client page and the repeat-problem count: three old checks for XYZ fail the same way.
      [3, 2, 1].forEach((k) => { const r = run(client, `Blogs QC, ${new Date(prevMonth(k)).toLocaleString("en", { month: "long" })}`, prevMonth(k), "ready", c.am);
        r.fails = Object.assign({}, c.repeat ? { [c.repeat]: 2 } : {}, META.ready); });
    });
    // Upsell and Risk Intelligence: notes, a rate card, one opportunity already in proposal and one recovery plan.
    const cl = (n) => db.clients.find((x) => x.name === n), fwd = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), stamp = (n) => new Date(Date.now() - n * 864e5).toISOString();
    op(cl("ABC Technologies"), "event", null, { type: "note", source: "email", at: ago(4), by: "Rohan Mehta",
      text: "Hi Rohan, we are not happy that the blogs are late again this month. Please share a revised timeline by Friday. Also, could you also look at technical SEO? Our developers say several product pages are not getting indexed." });
    op(cl("Northwind Retail"), "event", null, { type: "note", source: "competitor", at: ago(9), by: "Priya Nair",
      text: "ShopEase, their main competitor, is all over Reddit threads in the home decor category. They have also grown their backlinks fast this year and now outrank Northwind on three money keywords." });
    op(cl("Global Tech"), "event", null, { type: "note", source: "call", at: ago(6), by: "Meera Nair",
      text: "Monthly call with Anita. She asked why clicks fell last month and wants the recovery plan before the next review. Happy with the blog quality." });
    op(cl("ABC Technologies"), "event", null, { type: "ratecard", by: "Ajaypal Singh Rathore", at: stamp(20), rates: { "Blogs": 24000, "Content strategies": 20000, "Content creation": 30000, "Backlinks": 40000,
      "Guest posts": 45000, "Reddit threads": 30000, "Quora answers": 15000, "Technical audit": 35000, "On-page optimisation": 25000, "Meta tags": 10000, "Keyword research": 15000,
      "Local SEO": 20000, "Schema markup": 15000, "Monthly report": 10000 } });
    op(cl("Northwind Retail"), "event", null, { type: "upsell", key: "Northwind Retail|Backlinks", client: "Northwind Retail", service: "Backlinks", stage: "proposal", value: 40000, priority: "High",
      reason: "Backlinks is not in the scope, and a competitor is doing it.", ev: [], at: stamp(8), by: "Priya Nair",
      history: [{ from: "identified", to: "review", by: "Priya Nair", at: stamp(7) }, { from: "review", to: "proposal", by: "Priya Nair", at: stamp(2) }] });
    op(cl("Global Tech"), "event", null, { type: "recovery", title: "Win back non-branded clicks", status: "open", by: "Meera Nair", at: stamp(5), band: "High Risk", score: 57,
      actions: [{ id: "a1", text: "Walk Anita through the month-on-month insights and the plan", owner: "Meera Nair", due: ago(2), done: true, done_by: "Meera Nair", done_at: stamp(3) },
        { id: "a2", text: "Refresh /blog/cloud-migration-guide and /services/managed-it", owner: "Priya Nair", due: fwd(5), done: false },
        { id: "a3", text: "Check indexing and canonicals on the pages that lost clicks", owner: "Rohan Mehta", due: ago(1), done: false }] });
    db.process_status = [];
    Object.assign(db, peopleSeed(uid, T)); db.lead_entries = leadSeed(T);
    return db;
    // A GSC audit for Global Tech, from a fictional 16 months of Search Console.
    function auditSample(site) {
      const A = root.AuditCore, Pd = A.periods(T), r = (keys, c, i, pos) => ({ keys: [].concat(keys), clicks: c, impressions: i, ctr: i ? c / i : 0, position: pos }), u = (x) => site + x;
      const days = []; for (let t = Date.parse(Pd.trend.start); t <= Date.parse(Pd.trend.end); t += 864e5) days.push(new Date(t).toISOString().slice(0, 10));
      const wave = (d, i) => 1 + 0.12 * Math.sin(i / 30);
      const trend = days.map((d, i) => r(d, Math.round((d >= Pd.cur.start ? 395 : 450) * wave(d, i)), Math.round((d >= Pd.cur.start ? 17500 : 14200) * wave(d, i)), d >= Pd.cur.start ? 11.2 : 10.4));
      const brandTrend = days.map((d) => r(d, d >= Pd.cur.start ? 128 : 136, 2000, 2.1));
      const raw = { site, periods: Pd, terms: ["global tech", "globaltech"], trend, brandTrend,
        devCur: [r("MOBILE", 20200, 1150000, 12.6), r("DESKTOP", 14900, 420000, 8.4), r("TABLET", 450, 30000, 11)], devPrev: [r("MOBILE", 23800, 900000, 11.5), r("DESKTOP", 16300, 360000, 8.2), r("TABLET", 400, 25000, 10.8)],
        country: [r("ind", 21000, 900000, 10.8), r("usa", 6900, 380000, 12.4), r("gbr", 2400, 120000, 11.9), r("are", 1600, 60000, 9.8), r("sgp", 1100, 40000, 10.1)], appearance: [],
        pagesCur: [r(u("/"), 9300, 123000, 2.1), r(u("/blog/cloud-migration-guide"), 5700, 360000, 9.4), r(u("/services/managed-it"), 4800, 264000, 7.9), r(u("/blog/zero-trust-checklist"), 3600, 183000, 8.8), r(u("/pricing"), 2700, 36000, 3.2), r(u("/blog/soc2-guide"), 1950, 162000, 6.1), r(u("/blog/ai-helpdesk-tools"), 1260, 141000, 7.4), r(u("/blog/old-vpn-review"), 30, 52000, 23)],
        pagesPrev: [r(u("/"), 9900, 120000, 2.0), r(u("/blog/cloud-migration-guide"), 8100, 354000, 6.9), r(u("/services/managed-it"), 7050, 258000, 5.6), r(u("/blog/zero-trust-checklist"), 4350, 156000, 8.1), r(u("/pricing"), 3000, 35400, 3.1), r(u("/blog/soc2-guide"), 900, 93000, 8.2), r(u("/blog/ai-helpdesk-tools"), 270, 27000, 11.6), r(u("/blog/old-vpn-review"), 900, 60000, 9)],
        queriesCur: [r("global tech", 6300, 29400, 1.1), r("globaltech", 2700, 12300, 1.2), r("managed it services", 1800, 156000, 8.4), r("cloud migration checklist", 1500, 114000, 9.1), r("soc 2 compliance guide", 780, 63000, 5.8), r("ai helpdesk tools", 570, 48000, 6.9), r("it support company near me", 140, 42000, 4.6), r("how to migrate to the cloud", 90, 21000, 9.6), r("what is zero trust security", 60, 15000, 11.4), r("best vpn for business", 0, 9000, 24)],
        queriesPrev: [r("global tech", 6600, 29700, 1.1), r("globaltech", 2850, 12000, 1.1), r("managed it services", 2700, 150000, 6.2), r("cloud migration checklist", 2340, 108000, 7.0), r("soc 2 compliance guide", 240, 27000, 9.4), r("ai helpdesk tools", 60, 9000, 12.8), r("best vpn for business", 420, 10000, 7.5)],
        queryPage: [r(["managed it services", u("/services/managed-it")], 1200, 96000, 7.9), r(["managed it services", u("/blog/what-is-managed-it")], 500, 52000, 10.2), r(["cloud migration checklist", u("/blog/cloud-migration-guide")], 1500, 114000, 9.1), r(["how to migrate to the cloud", u("/blog/cloud-migration-guide")], 90, 21000, 9.6)],
        months: [[r(u("/blog/old-vpn-review"), 420, 26000, 8.5), r(u("/blog/cloud-migration-guide"), 2600, 120000, 7.2)], [r(u("/blog/old-vpn-review"), 160, 20000, 14), r(u("/blog/cloud-migration-guide"), 2000, 118000, 8.4)], [r(u("/blog/old-vpn-review"), 20, 15000, 22), r(u("/blog/cloud-migration-guide"), 1700, 120000, 9.4)]],
        sitemaps: [{ path: site + "/sitemap_index.xml", lastSubmitted: "2026-03-02T00:00:00Z", lastDownloaded: back(41), isPending: false, isIndex: true, warnings: 4, errors: 0, submitted: 412 }] };
      const ins = [{ url: u("/"), verdict: "PASS", coverage: "Submitted and indexed", googleCanonical: u("/"), userCanonical: u("/"), lastCrawl: back(2), robots: "ALLOWED", rich: "PASS", richIssues: [] },
        { url: u("/blog/cloud-migration-guide"), verdict: "PASS", coverage: "Submitted and indexed", googleCanonical: u("/blog/cloud-migration-guide"), userCanonical: u("/blog/cloud-migration-guide"), lastCrawl: back(75), robots: "ALLOWED", rich: "FAIL", richIssues: ["FAQ: Missing field \"acceptedAnswer\""] },
        { url: u("/services/managed-it"), verdict: "PASS", coverage: "Submitted and indexed", googleCanonical: u("/managed-it-services"), userCanonical: u("/services/managed-it"), lastCrawl: back(9), robots: "ALLOWED", richIssues: [] },
        { url: u("/blog/old-vpn-review"), verdict: "NEUTRAL", coverage: "Crawled - currently not indexed", googleCanonical: "", userCanonical: u("/blog/old-vpn-review"), lastCrawl: back(98), robots: "ALLOWED", richIssues: [] }];
      const a = A.analyse(raw, ins, { today: T }); return Object.assign({}, a, { pages: a.pages.slice(0, 300), queries: a.queries.slice(0, 300) });
    }
    function back(n) { return new Date(Date.now() - n * 864e5).toISOString(); }
    // A month-on-month pull for Global Tech: clicks down 12%, non-branded carrying the fall, two blog wins.
    function momSample(site) {
      const mm = root.MomCore.months(T), r = (key, c, i, pos) => ({ key, clicks: c, impressions: i, ctr: i ? c / i : 0, position: pos });
      const u = (p) => site + p;
      const pages = [[r(u("/"), 3100, 41000, 2.1), r(u("/services/managed-it"), 1600, 88000, 7.9), r(u("/blog/cloud-migration-guide"), 1900, 120000, 9.4), r(u("/blog/zero-trust-checklist"), 1200, 61000, 8.8),
          r(u("/pricing"), 900, 12000, 3.2), r(u("/blog/soc2-guide"), 650, 54000, 6.1), r(u("/blog/ai-helpdesk-tools"), 420, 47000, 7.4)],
        [r(u("/"), 3300, 40000, 2.0), r(u("/services/managed-it"), 2350, 86000, 5.6), r(u("/blog/cloud-migration-guide"), 2700, 118000, 6.9), r(u("/blog/zero-trust-checklist"), 1450, 52000, 8.1),
          r(u("/pricing"), 1000, 11800, 3.1), r(u("/blog/soc2-guide"), 300, 31000, 8.2), r(u("/blog/ai-helpdesk-tools"), 90, 9000, 11.6)]];
      const queries = [[r("global tech", 2100, 9800, 1.1), r("globaltech", 900, 4100, 1.2), r("managed it services", 600, 52000, 8.4), r("cloud migration checklist", 500, 38000, 9.1), r("soc 2 compliance guide", 260, 21000, 5.8), r("ai helpdesk tools", 190, 16000, 6.9)],
        [r("global tech", 2200, 9900, 1.1), r("globaltech", 950, 4000, 1.1), r("managed it services", 900, 50000, 6.2), r("cloud migration checklist", 780, 36000, 7.0), r("soc 2 compliance guide", 80, 9000, 9.4), r("ai helpdesk tools", 20, 3000, 12.8)]];
      const nb = (l) => l.filter((q) => !/global ?tech/i.test(q.key));
      return { type: "mom", site, terms: ["global tech", "globaltech"], months: [mm.cur, mm.prev], pulled_by: "Sample", pulled_at: new Date().toISOString(),
        totals: { overall: [r("", 11800, 490000, 11.2), r("", 13400, 452000, 10.6)].map((x) => Object.assign(x, { ctr: x.clicks / x.impressions })),
          branded: [r("", 3900, 61000, 2.1), r("", 4100, 60000, 2.0)], nonBranded: [r("", 7900, 429000, 12.5), r("", 9300, 392000, 11.8)] },
        pages, queries, nbPages: [pages[0].slice(1), pages[1].slice(1)], nbQueries: [nb(queries[0]), nb(queries[1])] };
    }
  }
  // People performance in the preview: a fictional team of eight and what managers and HR wrote about them.
  const EM = (n) => n.split(" ")[0].toLowerCase() + "@preview.example";
  const TEAM = [
    ["hr", "Ananya Kapoor", "People and HR", "HR Manager", "lead", "hr", null],
    ["meera", "Meera Nair", "SEO", "Head of SEO", "lead", "leadership", null],
    ["rohan", "Rohan Mehta", "Accounts", "Senior Account Manager", "am", "manager", "meera"],
    ["kabir", "Kabir Rao", "Accounts", "Account Manager", "am", "employee", "meera"],
    ["priya", "Priya Nair", "Content", "Content Writer", "execution", "employee", "rohan"],
    ["sana", "Sana Iqbal", "Content", "Senior Content Writer", "execution", "employee", "rohan"],
    ["dev", "Dev Malhotra", "Off-page", "Off-page Executive", "execution", "employee", "meera"],
    ["isha", "Isha Kulkarni", "Content", "Content Writer", "execution", "employee", "rohan"]];
  const pid = (k) => "p-" + k;
  function peopleSeed(uid, T) {
    const ago = (n) => new Date(Date.now() - n * 864e5 - (n % 5) * 37 * 6e4).toISOString(), day = (n) => ago(n).slice(0, 10), fwd = (n) => new Date(Date.parse(T) + n * 864e5).toISOString().slice(0, 10);
    const month = (k) => { const d = new Date(Date.UTC(+T.slice(0, 4), +T.slice(5, 7) - 1 - k, 1)); return d.toISOString().slice(0, 7); };
    const people = TEAM.map(([k, name, department, designation, track, access, mgr]) => ({ id: pid(k), name, email: EM(name), aliases: [], department, designation, track, access,
      manager_id: mgr ? pid(mgr) : null, joined_on: k === "isha" ? day(6) : "2025-04-01", left_on: null, leave: k === "priya" ? [{ from: day(40), to: day(36), note: "Annual leave" }] : [], active: true, updated_by: "Sample", created_at: ago(200) }));
    let n = 0; const e = (person, kind, by, daysAgo, data, extra) => Object.assign({ id: "e" + (++n), person_id: pid(person), kind, period: month(0), data, employee_can_see: kind !== "hr_note" && kind !== "ai_draft",
      author_id: pid(by), author_name: TEAM.find((t) => t[0] === by)[1], created_at: ago(daysAgo) }, extra || {});
    const q = (() => { const m = +T.slice(5, 7); return `${T.slice(0, 4)}-Q${Math.ceil(m / 3)}`; })();
    const entries = [
      e("priya", "rating", "rohan", 3, { ratings: { quality: 5, delivery: 4, ownership: 5, impact: 5, business: 4, collab: 5 }, text: "Reliable, and helps the new writers." }, { period: q }),
      e("priya", "feedback", "rohan", 5, { text: "Strong month. The Global Tech blogs went out clean and early. Next: keep an eye on internal links in long posts." }),
      e("priya", "initiative", "rohan", 30, { text: "Built the blog brief template the whole content team now uses." }),
      e("priya", "review", "hr", 80, { type: "Quarterly review", summary: "A dependable writer with clean first drafts. Ready for more complex briefs.", strengths: ["Clean first drafts", "Meets deadlines"], improvements: ["Internal linking in long posts"], goals: ["Write two content strategies by the end of next quarter"], official_by_hr: true }, { period: month(3) }),
      e("sana", "rating", "rohan", 4, { ratings: { quality: 3, delivery: 2, ownership: 3, impact: 3, business: 3, collab: 4 }, text: "Was excellent until October; deadlines have slipped since." }, { period: q }),
      e("dev", "rating", "meera", 8, { ratings: { quality: 2, delivery: 1, ownership: 2, impact: 2, business: 2, collab: 2 }, text: "Needs closer support on guest post quality." }, { period: q }),
      e("dev", "pip", "hr", 21, { areas: ["Guest post quality: SEO advice is often wrong (Q4)", "Deadlines on backlink reports"], targets: ["First-time QC pass at 70% or more by the review date", "No more than one late file a month"], review_date: fwd(9), text: "Weekly 30-minute review with Meera. Pairing with Kabir on two guest posts." }),
      e("dev", "hr_note", "hr", 20, { text: "Dev mentioned a family matter in October. Offered flexible hours. Keep this in mind in the review." }),
      e("dev", "self", "dev", 12, { text: "Two of my clients changed their briefs late in November, which pushed my files. I know the guest posts need work and I have started using the checklist.", achievements: ["Closed the ABC backlink gap list"], challenges: "Briefs changing after I start." }),
      e("dev", "exclude", "meera", 25, { item_id: "h-dev-1-2", item_name: "XYZ Solutions: Guest posts 3", reason: "The client took five days to approve the topic." }, { period: month(1) }),
      e("kabir", "review", "meera", 2, { type: "Quarterly review", summary: "Kabir grew XYZ with a guest post upsell and runs billing on time. Wants to take on a second client.", strengths: ["Billing on time", "Client calls"], improvements: ["Write QC remarks the writers can act on"], goals: ["Win one more upsell worth ₹20,000 a month by the end of next quarter"] }, { period: q, employee_can_see: false }),
      e("rohan", "feedback", "meera", 9, { text: "ABC is back on track thanks to the recovery plan. Please give Sana written feedback this month." })];
    return { people, perf_entries: entries, perf_settings: [] };
  }
  // Five months of earlier work for the preview's team, so the trend, the decline and the low score have something to show.
  // Only the People screens read this; the other screens keep the same sample month as before.
  function peopleHistory(T) {
    const CL = ["ABC Technologies", "Global Tech", "XYZ Solutions", "Northwind Retail"], items = [], runs = [], opps = [], recoveries = [], invoices = [];
    const md = (k, d) => { const x = new Date(Date.UTC(+T.slice(0, 4), +T.slice(5, 7) - 1 - k, 1)); const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate(); return x.toISOString().slice(0, 8) + String(Math.min(d, last)).padStart(2, "0"); };
    const rnd = (seed) => { let h = 2166136261; for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; };
    const add = (who, k, i, group, client, good, late, rounds, codes) => {
      const id = `h-${who}-${k}-${i}`, due = md(k, 4 + i * 4), sub = md(k, 4 + i * 4 + (late ? 2 : 0)), name = `${group} ${i + 1}`, owner = TEAM.find((t) => t[0] === who)[1];
      if (k === 0 && due >= T) return;
      const rid = id + "-r0"; for (let r = 0; r < rounds; r++) runs.push({ id: id + "-r" + r, client, name: `QC ${client} ${name} ${owner.split(" ")[0]} ${md(k, 1).slice(0, 7)}`, date: md(k, 4 + i * 4 + (late ? 2 : 0) + r), fails: r ? {} : good ? (codes.minor ? { Q8: 1 } : {}) : codes.bad, cleared: true, by: "QC" });
      items.push({ id, client, name, group, owner, due, status: k === 0 && i === 0 && !good ? "fix" : "sent", sent_at: md(k, 4 + i * 4 + (late ? 3 : 1)), run_id: rid });
    };
    const plan = { priya: ["Blogs", 6, 0.96, 0.04], sana: ["Blogs", 6, 0.95, 0], dev: ["Guest posts", 5, 0.15, 0.7], kabir: ["Reddit posts", 4, 0.85, 0.1], rohan: ["Technical audit", 2, 0.8, 0], meera: ["Monthly report", 2, 0.9, 0] };
    for (let k = 0; k <= 5; k++) Object.entries(plan).forEach(([who, [group, count, q, lr]]) => {
      // Sana was the team's best writer until three months ago; then quality and deadlines slipped.
      const qq = who === "sana" && k <= 2 ? 0.4 : q, ll = who === "sana" && k <= 2 ? 0.45 : lr;
      for (let i = 0; i < count; i++) { const g = rnd(`${who}${k}${i}q`) < qq, late = rnd(`${who}${k}${i}l`) < ll;
        add(who, k, i, group, CL[(i + k) % 4], g, late, g ? 1 : 1 + (rnd(`${who}${k}${i}r`) < 0.5 ? 1 : 0), { minor: rnd(`${who}${k}${i}m`) < 0.3, bad: who === "dev" ? { Q4: 2, Q2: 1, Q8: 1 } : rnd(`${who}${k}${i}c`) < 0.2 ? { Q1: 1 } : { Q2: 1, Q8: 1 } }); } });
    const st = (k, d) => md(k, d) + "T10:00:00.000Z";
    opps.push({ id: "ho1", key: "ABC Technologies|Content creation", client: "ABC Technologies", service: "Content creation", stage: "converted", value: 25000, by: "Rohan Mehta", at: st(2, 3),
      history: [{ from: "identified", to: "review", by: "Rohan Mehta", at: st(2, 3) }, { from: "negotiation", to: "won", by: "Rohan Mehta", at: st(1, 12) }, { from: "won", to: "converted", by: "Rohan Mehta", at: st(1, 13) }] });
    opps.push({ id: "ho2", key: "XYZ Solutions|Guest posts", client: "XYZ Solutions", service: "Guest posts", stage: "won", value: 20000, by: "Priya Nair", at: st(3, 6),
      history: [{ from: "identified", to: "review", by: "Priya Nair", at: st(3, 6) }, { from: "negotiation", to: "won", by: "Kabir Rao", at: st(2, 20) }] });
    opps.push({ id: "ho3", key: "XYZ Solutions|Videos", client: "XYZ Solutions", service: "Videos", stage: "lost", value: 30000, by: "Kabir Rao", at: st(2, 2), lost_reason: "Budget moved to paid ads",
      history: [{ from: "proposal", to: "lost", by: "Kabir Rao", at: st(1, 9) }] });
    opps.push({ id: "ho4", key: "Global Tech|Technical audit", client: "Global Tech", service: "Technical audit", stage: "won", value: 30000, by: "Meera Nair", at: st(2, 1),
      history: [{ from: "negotiation", to: "won", by: "Meera Nair", at: st(1, 18) }] });
    recoveries.push({ client: "ABC Technologies", title: "Get ABC's blogs back on schedule", status: "resolved", by: "Rohan Mehta", at: st(3, 5), resolved_at: st(1, 25), resolved_by: "Rohan Mehta",
      actions: [{ text: "Agree a new blog calendar with ABC", owner: "Rohan Mehta", due: md(3, 12), done: true, done_at: st(3, 10) }, { text: "Two writers on ABC for a month", owner: "Rohan Mehta", due: md(2, 1), done: true, done_at: st(3, 28) }] });
    for (let k = 1; k <= 3; k++) CL.forEach((c, i) => invoices.push({ client: c, line: "SEO retainer", period: md(k, 1).slice(0, 7), ready_at: md(k, 1), raised_at: md(k, c === "XYZ Solutions" && k === 2 ? 7 : 2), stage: "raised" }));
    return { items, runs, opps, recoveries, invoices };
  }
  // Leadership in the preview: this quarter's plans for Meera (department) and Rohan (team), two monthly reports each,
  // the questions GARUD asked after month 2, a few answers, and one goal change waiting for approval.
  function leadSeed(T) {
    const y = +T.slice(0, 4), qn = Math.ceil(+T.slice(5, 7) / 3), q = `${y}-Q${qn}`, m0 = (qn - 1) * 3 + 1;
    const day = (mo, d, h) => new Date(Date.UTC(y, m0 - 1 + mo, d, h || 9, 30)).toISOString(), end = new Date(Date.UTC(y, m0 + 2, 0)).toISOString().slice(0, 10);
    const mid = new Date(Date.UTC(y, m0, 15)).toISOString().slice(0, 10);
    let n = 0; const out = [], NAME = Object.fromEntries(TEAM.map((t) => [t[0], t[1]]));
    const E = (kind, plan, leader, person, by, at, data) => { const id = kind === "plan" ? "lp-" + leader : "le" + (++n); out.push({ id, kind, quarter: q, plan_id: kind === "plan" ? id : plan, leader_id: pid(leader), person_id: pid(person), data, author_id: pid(by), author_name: NAME[by], created_at: at }); return id; };
    const G = (plan, leader, key, owner, level, category, title, extra) => E("goal", plan, leader, owner, leader, day(-1, 20, 10), Object.assign({ key, level, category, title, owner_id: pid(owner), deadline: end, metric: "none" }, extra));
    // Meera's department plan, approved by HR before the quarter.
    const pm = E("plan", null, "meera", "meera", "meera", day(-1, 18), { title: `${q.slice(-2)} ${y} plan: SEO department` });
    G(pm, "meera", "m-rev", "meera", "org", "revenue", "Grow monthly retainers by ₹1,00,000", { target: 100000, unit: "₹ a month", metric: "upsell", kpi: "New monthly revenue won", outcome: "Two clients take a second service." });
    G(pm, "meera", "m-ai", "meera", "team", "ai", "Automate 3 monthly client reports", { target: 3, unit: "reports", kpi: "Reports built by GARUD with no manual export", outcome: "Ten hours a month back for the SEO leads." });
    G(pm, "meera", "m-abc", "rohan", "individual", "client", "Bring ABC Technologies back to Healthy", { target: 85, unit: "health score", metric: "health", client: "ABC Technologies", kpi: "Client health score" });
    G(pm, "meera", "m-kab", "kabir", "individual", "revenue", "Win one upsell worth ₹20,000 a month", { target: 20000, unit: "₹ a month", metric: "upsell", kpi: "Upsell value won" });
    G(pm, "meera", "m-dev", "dev", "individual", "individual", "First-time QC pass of 70% on guest posts", { target: 70, unit: "%", metric: "first_pass", kpi: "First-time QC pass", deadline: mid });
    G(pm, "meera", "m-lead", "meera", "team", "leader", "Monthly 1:1 with every direct report", { target: 9, unit: "meetings", kpi: "1:1s held" });
    const sm = E("submit", pm, "meera", "meera", "meera", day(-1, 21), { goals: 6 }); E("approve", pm, "meera", "meera", "hr", day(-1, 24), { goals: 6, submit_id: sm });
    // Rohan's team plan, approved by Meera before the quarter.
    const pr = E("plan", null, "rohan", "rohan", "rohan", day(-1, 19), { title: `${q.slice(-2)} ${y} plan: Accounts and content` });
    G(pr, "rohan", "r-rev", "rohan", "team", "process", "Cut revisions to one round per file", { target: 85, unit: "%", kpi: "Files that pass QC in one round" });
    G(pr, "rohan", "r-pri", "priya", "individual", "individual", "Hand in 30 blogs", { target: 30, unit: "blogs", metric: "files", kpi: "Blogs handed in" });
    G(pr, "rohan", "r-pri2", "priya", "individual", "learning", "Finish the schema markup course", { kpi: "Course certificate", outcome: "Priya reviews schema on the team's blogs." });
    G(pr, "rohan", "r-san", "sana", "individual", "individual", "First-time QC pass of 90%", { target: 90, unit: "%", metric: "first_pass", kpi: "First-time QC pass" });
    G(pr, "rohan", "r-isha", "isha", "individual", "learning", "Onboarding: hand in 5 blogs", { target: 5, unit: "blogs", metric: "files", kpi: "Blogs handed in" });
    G(pr, "rohan", "r-coach", "rohan", "team", "leader", "Coach Sana back to on-time delivery", { kpi: "Sana's files on time", outcome: "Sana is back above 80% on time." });
    const sr = E("submit", pr, "rohan", "rohan", "rohan", day(-1, 22), { goals: 6 }); E("approve", pr, "rohan", "rohan", "meera", day(-1, 26), { goals: 6, submit_id: sr });
    // Month 1 and 2 reports, each in the first days of the next month.
    E("report", pm, "meera", "meera", "meera", day(1, 3), { month: 1, goals: { "m-ai": { status: "in_progress", actual: 1, note: "SEO pulse report automated" }, "m-rev": { status: "in_progress", actual: 25000 }, "m-lead": { status: "in_progress", actual: 3 } },
      achieved: "First report automated. ABC Technologies content upsell won.", pending: "Two report automations, Kabir's upsell.", ai: "SEO pulse report now built by GARUD.", next: "Automate the GSC audit report." });
    E("report", pm, "meera", "meera", "meera", day(2, 4), { month: 2, goals: { "m-ai": { status: "in_progress", actual: 1, note: "Second report waiting on Search Console access for two clients" }, "m-rev": { status: "in_progress", actual: 75000 }, "m-lead": { status: "in_progress", actual: 6 }, "m-dev": { status: "blocked", note: "Briefs changed late" } },
      achieved: "Global Tech technical audit won; Guest posts for XYZ won.", pending: "Two report automations.", blockers: "Search Console access for two clients.", delays: "Client access approvals took three weeks.", team: "Kabir closed his first upsell. Dev is behind on guest post quality.", next: "Finish the audit report automation; weekly reviews with Dev." });
    E("report", pr, "rohan", "rohan", "rohan", day(1, 5), { month: 1, goals: { "r-rev": { status: "in_progress", actual: 70 }, "r-coach": { status: "in_progress", note: "Weekly check-ins started" } }, achieved: "Brief template in use.", next: "Pair Sana with Priya for two weeks." });
    E("report", pr, "rohan", "rohan", "rohan", day(2, 9), { month: 2, goals: { "r-rev": { status: "in_progress", actual: 74 }, "r-coach": { status: "in_progress" }, "r-san": { status: "in_progress", actual: 85 } },
      achieved: "ABC recovery plan done; ABC calendar agreed.", pending: "Revisions target, Sana's deadlines.", team: "Priya is ahead of plan. Sana's quality slipped in November.", blockers: "Two writers on leave in November.", next: "Daily stand-up for ABC blogs." });
    E("progress", pr, "rohan", "priya", "priya", day(2, 1), { month: 2, goals: { "r-pri": { status: "in_progress", actual: 22, note: "Ahead of plan" }, "r-pri2": { status: "done", note: "Certificate received", evidence: "https://example.com/certificate" } } });
    // A change waiting for Meera: Isha joined late in the quarter.
    E("change", pr, "rohan", "rohan", "rohan", day(2, 10), { key: "r-isha", goal: { target: 3, title: "Onboarding: hand in 3 blogs" }, reason: "Isha joined in the last month of the quarter, so five blogs is not possible." });
    // Questions GARUD asked after month 2, and the answers so far.
    const q1 = E("question", pr, "rohan", "sana", "rohan", day(2, 9, 11), { goal: "r-san", goalTitle: "First-time QC pass of 90%", type: "mismatch", month: 2, text: "The report says 85% for “First-time QC pass of 90%”, but GARUD's records show a lower pass rate. Which is right, and what is the evidence?", why: "From GARUD Shield runs this quarter." });
    E("question", pr, "rohan", "rohan", "rohan", day(2, 9, 11), { goal: "r-rev", goalTitle: "Cut revisions to one round per file", type: "behind", month: 2, text: "What progress has been made on “Cut revisions to one round per file”, what is slowing it down, and what is the revised completion timeline?", why: "74% by month 2 against a target of 85%." });
    E("answer", pr, "rohan", "sana", "sana", day(2, 10, 15), { question_id: q1, text: "The 85% was for the files I handed in on time. Two late files from November had several revisions; I am redoing them this week." });
    E("question", pm, "meera", "dev", "meera", day(2, 4, 12), { goal: "m-dev", goalTitle: "First-time QC pass of 70% on guest posts", type: "late", month: 2, text: "“First-time QC pass of 70% on guest posts” was due mid-quarter and is not complete. What happened, and what is the new completion date?", why: "Deadline passed; pass rate well below 70%." });
    E("question", pm, "meera", "meera", "meera", day(2, 4, 12), { goal: "m-ai", goalTitle: "Automate 3 monthly client reports", type: "behind", month: 2, text: "Only 1 of 3 report automations is done by month 2. What is blocking the other two, and what is the revised date?", why: "1 of 3 by month 2; about 2 were expected." });
    E("evaluation", pm, "meera", "dev", "meera", day(2, 4, 12), { month: 2, score: 44, summary: "Dev Malhotra, month 2: guest post quality is well below the 70% first-time pass goal, and the deadline has passed. His self-assessment says briefs changed late; one file was left out of his score for that reason.", strengths: ["Closed the ABC backlink gap list"], gaps: ["First-time QC pass on guest posts"], rules: true });
    E("evaluation", pr, "rohan", "priya", "rohan", day(2, 9, 12), { month: 2, score: 90, summary: "Priya Nair, month 2: ahead of plan on blogs and finished the schema course; her first-time QC pass stays high.", strengths: ["Blogs ahead of plan", "Schema course done"], gaps: [], rules: true });
    E("evaluation", pm, "meera", "rohan", "meera", day(2, 4, 13), { month: 2, score: 72, summary: "Rohan Mehta, month 2: ABC's recovery plan is resolved but ABC is not yet Healthy; revisions are improving (74% against 85%).", strengths: ["ABC recovery plan resolved"], gaps: ["ABC health still below 85", "Revisions target"], rules: true });
    return out;
  }
  root.OpsDemo = { seed, peopleSeed, peopleHistory, leadSeed };
})(typeof window !== "undefined" ? window : globalThis);
