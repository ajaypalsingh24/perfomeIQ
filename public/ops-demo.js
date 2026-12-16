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
      { name: "Global Tech", am: "Meera Nair", site: "https://www.globaltech.example", lines: [["SEO retainer", 80000, "monthly"], ["Content", 20000, "signoff"]],
        items: [["Blogs", 4, 4, "Priya Nair", "Content"], ["Technical audit", 1, 1, "Rohan Mehta", "SEO retainer"], ["Backlinks", 15, 1, "Kabir Rao", "SEO retainer"], ["On-page report", 1, 1, "Meera Nair", "SEO retainer"], ["Search Console report", 1, 1, "Meera Nair", "SEO retainer"]],
        states: { "Blogs": ["s", "ready", "signoff", "p"], "Technical audit": ["s"], "Backlinks": ["ready"], "On-page report": ["qc"], "Search Console report": ["s"] },
        invoices: { "SEO retainer": { stage: "ready", ready_at: ago(15) } },
        targets: [["clicks", 13000], ["ctr", 0.03], ["position", 15]], d28: { clicks: 11800, impressions: 490000, ctr: 0.024, position: 11.2 }, d7: [2450, 3400, 3300],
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
        brand: { site: c.site, scope: c.items.map((i) => `${i[0]} ${i[1]}`).join("\n"), qc2: c.am, qc3: "Ajaypal Singh Rathore" } };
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
          op(client, "plan", P, { key: `${name}#${i}`, group: name, name: fileName, owner, due, line, status: s === "s" ? "sent" : "planned", run_id: rid, sent_at: s === "s" ? at(day - 1) : "" }); } });
      Object.entries(c.invoices).forEach(([line, inv]) => { const l = c.lines.find((x) => x[0] === line); op(client, "invoice", P, Object.assign({ line, amount: l[1] }, inv)); });
      op(client, "kpi", null, { targets: c.targets.map(([kpi, target]) => ({ kpi, target })) });
      const [now7, prev7, yoy7] = c.d7, ratio = (x) => ({ clicks: x, impressions: Math.round(x * 38), ctr: 0.026, position: c.d28.position });
      op(client, "snap", P, { week: ago(3), site: c.site, d7: ratio(now7), prev7: ratio(prev7), yoy7: ratio(yoy7), d28: c.d28, pulled_by: "Sample",
        pages: (c.pages || []).map(([page, before, nowv]) => ({ page, before, now: nowv })) });
      op(client, "event", null, { text: `Scope v${c.draft ? 3 : 1} approved`, by: c.am, at: prevMonth(2), type: "scope" });
      // History for the client page and the repeat-problem count: three old checks for XYZ fail the same way.
      [3, 2, 1].forEach((k) => { const r = run(client, `Blogs QC, ${new Date(prevMonth(k)).toLocaleString("en", { month: "long" })}`, prevMonth(k), "ready", c.am);
        r.fails = Object.assign({}, c.repeat ? { [c.repeat]: 2 } : {}, META.ready); });
    });
    db.process_status = [];
    return db;
  }
  root.OpsDemo = { seed };
})(typeof window !== "undefined" ? window : globalThis);
