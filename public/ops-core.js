// PerformIQ 2.0 rules. Pure functions only: no screen, no database. The screens in ops.js and the tests in
// test/ops.test.mjs both use this file, so a rule is written once and tested once.
//
// The chain: an approved scope builds each month's plan; a QC run moves a file through the plan; signed-off
// files make a billing line ready; anything late, blocked, unbilled or falling costs client-health points,
// and every one of those lands on Today.
(function (root) {
  "use strict";

  const DAY = 864e5;
  const iso = (d) => new Date(d).toISOString().slice(0, 10);
  const days = (from, to) => Math.round((Date.parse(String(to).slice(0, 10)) - Date.parse(String(from).slice(0, 10))) / DAY);
  const addDays = (d, n) => iso(Date.parse(String(d).slice(0, 10)) + n * DAY);
  const lastDay = (period) => { const [y, m] = period.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
  const nextPeriod = (period) => { const [y, m] = period.split("-").map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`; };

  // Health: fixed points, each one provable. Changing a number here changes the blueprint's promise.
  const POINTS = { overdue: 12, blocked: 15, unbilled: 10, kpi: 5, drop: 15, repeat: 5 };
  const UNBILLED_GRACE = 2;       // a ready line may wait this many days before it costs points
  const DUE_SOON = 2;             // the maker is reminded this many days before the deadline
  const DROP = { wow: -0.2, yoy: -0.1, page: -0.3, minClicks: 100 };   // under 100 clicks a week, a fall of 30 is noise
  const band = (s) => (s >= 85 ? "Healthy" : s >= 60 ? "Watch" : "At risk");

  // "Blogs 10", "Backlinks - 20", "Reddit posts: 5" all mean the same thing.
  function parseScope(text) {
    return String(text || "").split(/[\n;]+/).map((l) => {
      const m = String(l).match(/^\s*(.+?)[\s:\u2014\u2013-]*(\d{1,4})\s*$/); if (!m) return null;
      const name = m[1].trim().replace(/[\s:\u2014\u2013-]+$/, "");
      return name.length >= 2 && Number(m[2]) > 0 ? { name, count: Number(m[2]) } : null;
    }).filter(Boolean).slice(0, 15);
  }
  // How many files a promise arrives in. Ten blogs are ten files; twenty backlinks are one report.
  const PER_FILE = /blog|article|post|guest|page|landing|press|newsletter|case stud|video|infographic|thread/i;
  const defaultFiles = (name, count) => (PER_FILE.test(name) && count <= 12 ? count : 1);

  // One plan line per expected file, deadlines spread through the month so the work does not all land on the 25th.
  // A plan built after the month has started spreads its deadlines from three days out, so nothing is born overdue.
  function buildPlan(scope, period, am, today) {
    const out = [], end = Math.min(25, lastDay(period));
    const started = today && String(today).slice(0, 7) === period ? Number(String(today).slice(8, 10)) + 3 : 0;
    (scope.items || []).forEach((it) => {
      const files = Math.max(1, Math.min(31, Number(it.files) || defaultFiles(it.name, it.count)));
      const due = Math.min(lastDay(period), Math.max(1, Number(it.due) || end, started));
      const first = Math.min(due, Math.max(5, started));
      for (let i = 1; i <= files; i++) {
        const day = files === 1 ? due : Math.max(1, Math.round(due - (due - first) * (files - i) / (files - 1)));
        out.push({ key: `${it.name}#${i}`, group: it.name, name: files === 1 ? (it.count > 1 ? `${it.name} (${it.count})` : it.name) : `${it.name} ${i} of ${files}`,
          owner: it.owner || am || "", due: `${period}-${String(day).padStart(2, "0")}`, line: it.line || "", status: "planned", run_id: null });
      }
    });
    return out;
  }

  // Where a QC run stands, from the counts saved with it. c = critical problems open, s = sign-offs.
  function runStage(run) {
    if (!run) return null;
    const m = run.meta;
    if (!m) return run.cleared ? "ready" : "fix";
    if (m.c > 0) return "blocked";
    if (run.cleared || m.s >= 3) return "ready";
    if (m.m > 0 || m.v > 0) return "fix";
    if (m.s > 0) return "signoff";
    return "qc";
  }
  // planned | due_soon | overdue | qc | fix | blocked | signoff | ready | sent
  function itemStatus(item, run, today) {
    if (item.status === "sent") return "sent";
    const st = runStage(run);
    if (st) return st;
    const left = days(today, item.due);
    return left < 0 ? "overdue" : left <= DUE_SOON ? "due_soon" : "planned";
  }
  const COLUMNS = [
    ["todo", "Not submitted", ["planned", "due_soon", "overdue"]], ["qc", "In QC", ["qc"]], ["fix", "Needs fix", ["fix", "blocked"]],
    ["signoff", "In sign-off", ["signoff"]], ["ready", "Signed off", ["ready"]], ["sent", "Sent", ["sent"]]];
  const columnOf = (status) => (COLUMNS.find((c) => c[2].includes(status)) || COLUMNS[0])[0];
  const DONE = new Set(["ready", "sent"]);

  // A file name and a run name match when the run carries the plan line's main words: "Blogs 3 of 10" and
  // "Blog QC - Dec #3", "Backlinks (20)" and "Backlink report December".
  const words = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !/^(of|and|the|for|qc|sheet|file|report|month|dec|nov|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|december|november|january|february|march|april|june|july|august|september|october)$/.test(w)).map((w) => w.replace(/s$/, ""));
  function matchItem(items, runName) {
    const rw = new Set(words(runName)), nums = (String(runName).match(/\d+/g) || []).map(Number);
    let best = null, score = 0;
    items.filter((i) => !i.run_id && i.status !== "sent").forEach((i) => {
      const gw = words(i.group); if (!gw.length || !gw.every((w) => rw.has(w))) return;
      const n = Number((i.key.split("#")[1]) || 1), s = gw.length + (nums.includes(n) ? 2 : 0) - n * 0.01;
      if (s > score) { score = s; best = i; }
    });
    return best;
  }

  // Billing. A line is ready on the 1st for a monthly retainer, or when every file tied to it is signed off.
  // since: the day the line could first be billed (a scope approved mid-month starts its retainer that day).
  function lineState(line, items, invoice, period, today, since0) {
    const mine = items.filter((i) => i.line === line.name), done = mine.filter((i) => DONE.has(i.status)).length;
    const stage = invoice ? invoice.stage : null;
    if (stage === "raised" || stage === "paid" || stage === "draft" || stage === "approved") return { state: stage, amount: Number(line.amount) || 0, files: mine.length, done, readyDays: invoice.ready_at ? days(invoice.ready_at, today) : 0 };
    const ready = line.rule === "signoff" ? mine.length > 0 && done === mine.length : today >= `${period}-01`;
    if (!ready) return { state: "not_due", amount: Number(line.amount) || 0, files: mine.length, done, readyDays: 0 };
    const start = since0 && since0 > `${period}-01` ? since0 : `${period}-01`;
    const since = (invoice && invoice.ready_at) || (line.rule === "signoff" ? today : start);
    return { state: "ready", amount: Number(line.amount) || 0, files: mine.length, done, readyDays: Math.max(0, days(since, today)) };
  }
  // Who hears about a ready line that nobody raised: finance first, the AM after 3 days, the finance head after 7.
  const chaseLadder = (d) => (d >= 7 ? "Finance head" : d >= 3 ? "Account manager" : "Finance");

  // Search Console week on week. A drop is an alert only when it is also down on last year, so a seasonal dip
  // is not raised as a problem; with no year-ago figure, the week-on-week drop alone decides.
  function dropCheck(snap) {
    if (!snap || !snap.d7 || !snap.prev7 || !(snap.prev7.clicks > 0)) return null;
    const wow = snap.d7.clicks / snap.prev7.clicks - 1;
    const yoy = snap.yoy7 && snap.yoy7.clicks > 0 ? snap.d7.clicks / snap.yoy7.clicks - 1 : null;
    const pages = (snap.pages || []).map((p) => Object.assign({}, p, { delta: p.now - p.before })).sort((a, b) => a.delta - b.delta);
    const lost = snap.prev7.clicks - snap.d7.clicks;
    const top = pages.filter((p) => p.delta < 0).slice(0, 4), topLost = -top.reduce((s, p) => s + p.delta, 0);
    const bigPage = pages.slice().sort((a, b) => b.before - a.before).slice(0, 10).find((p) => p.before >= 20 && p.now / p.before - 1 <= DROP.page);
    const siteDrop = snap.prev7.clicks >= DROP.minClicks && wow <= DROP.wow && (yoy == null || yoy <= DROP.yoy);
    // The whole site down on the week but not on last year is the season; its pages fall with it.
    if (!siteDrop && (!bigPage || wow <= DROP.wow)) return null;
    return { wow, yoy, before: snap.prev7.clicks, now: snap.d7.clicks, pages: top, share: lost > 0 ? Math.min(1, topLost / lost) : 0,
      page: siteDrop ? null : bigPage, kind: siteDrop ? "site" : "page" };
  }
  // KPIs on target. A target is "clicks" (overall), or "branded.clicks" / "nonBranded.ctr" for one half of search.
  // vals holds {overall, branded, nonBranded} figures: the last full month when a MoM pull exists, else the last 28 days.
  // Position is better when lower.
  const SCOPES = ["overall", "branded", "nonBranded"], KPIS = ["clicks", "impressions", "ctr", "position"];
  const splitKey = (k) => { const [a, b] = String(k).split("."); return b ? { scope: a, kpi: b } : { scope: "overall", kpi: a }; };
  function kpiCheck(targets, vals) {
    const v = vals && vals.d28 ? { overall: vals.d28, branded: vals.d28b, nonBranded: vals.d28n } : vals || {};
    return (targets || []).map((t) => { const { scope, kpi } = splitKey(t.kpi), x = (v[scope] || {})[kpi];
      if (x == null) return { key: t.kpi, scope, kpi, target: Number(t.target), value: null, ok: null };
      const ok = kpi === "position" ? x <= t.target : x >= t.target; return { key: t.kpi, scope, kpi, target: Number(t.target), value: x, ok }; });
  }

  // Health: 100, minus fixed points for six things the tool can prove. Every reason carries its points.
  function health(x) {
    const r = [], add = (key, n, text) => { if (n > 0) r.push({ key, pts: -POINTS[key] * n, text }); };
    const st = x.items.map((i) => i.status);
    const over = st.filter((s) => s === "overdue").length, blocked = st.filter((s) => s === "blocked").length;
    add("overdue", over, `${over} file${over === 1 ? "" : "s"} overdue`);
    add("blocked", blocked, `${blocked} file${blocked === 1 ? "" : "s"} blocked by a critical problem`);
    const late = (x.lines || []).filter((l) => l.state === "ready" && l.readyDays > UNBILLED_GRACE);
    if (late.length) r.push({ key: "unbilled", pts: -POINTS.unbilled, text: late.map((l) => `${l.name} ready ${l.readyDays} days, not raised`).join("; ") });
    const below = (x.kpis || []).filter((k) => k.ok === false).length;
    add("kpi", below, `${below} KPI${below === 1 ? "" : "s"} below target`);
    if (x.drop) r.push({ key: "drop", pts: -POINTS.drop, text: x.drop.kind === "site" ? `Clicks down ${Math.round(-x.drop.wow * 100)}% week on week` : `A top page lost ${Math.round((1 - x.drop.page.now / x.drop.page.before) * 100)}% of its clicks` });
    add("repeat", x.repeats || 0, `${x.repeats} repeat problem${x.repeats === 1 ? "" : "s"}`);
    const score = Math.max(0, 100 + r.reduce((s, z) => s + z.pts, 0));
    return { score, band: band(score), reasons: r };
  }

  // Two scope versions, line by line: what is added, removed or changed, and the fee.
  function scopeDiff(a, b) {
    const by = (s) => Object.fromEntries((s.items || []).map((i) => [i.name.toLowerCase(), i]));
    const A = by(a || {}), B = by(b || {}), out = [];
    Object.keys(Object.assign({}, A, B)).forEach((k) => { const x = A[k], y = B[k];
      if (!x) out.push({ name: y.name, from: 0, to: y.count }); else if (!y) out.push({ name: x.name, from: x.count, to: 0 });
      else if (x.count !== y.count) out.push({ name: y.name, from: x.count, to: y.count }); });
    const fee = (s) => (s && s.lines ? s.lines.reduce((t, l) => t + (Number(l.amount) || 0), 0) : 0);
    return { changes: out, feeFrom: fee(a), feeTo: fee(b) };
  }

  // The Today queue: one row per thing that needs a person, worst first, each with who owns it and where it came from.
  const RANK = { critical: 0, high: 1, medium: 2, low: 3 };
  function actions(c, today) {
    const out = [], push = (o) => out.push(Object.assign({ client: c.name }, o));
    c.items.forEach((i) => {
      if (i.status === "overdue") push({ level: days(i.due, today) >= 3 ? "critical" : "high", kind: "overdue", text: `${i.name} is ${days(i.due, today)} day${days(i.due, today) === 1 ? "" : "s"} overdue`, owner: i.owner, roles: ["am", "seo", "lead"], to: "board", src: "Month plan" });
      if (i.status === "blocked") push({ level: "critical", kind: "blocked", text: `${i.name} is blocked by a critical problem`, owner: i.owner, roles: ["seo", "lead"], to: "board", src: "QC run" });
      if (i.status === "fix") push({ level: "medium", kind: "fix", text: `${i.name} needs a fix before sign-off`, owner: i.owner, roles: ["seo"], to: "board", src: "QC run" });
      if (i.status === "due_soon") push({ level: "low", kind: "due", text: `${i.name} is due ${fmtDay(i.due)}`, owner: i.owner, roles: ["seo"], to: "board", src: "Month plan" });
      if (i.status === "signoff") push({ level: "low", kind: "sign", text: `${i.name} is waiting for sign-off`, owner: i.owner, roles: ["lead", "am"], to: "board", src: "QC run" });
    });
    (c.lines || []).forEach((l) => { if (l.state === "ready") push({ level: l.readyDays > 7 ? "critical" : l.readyDays > UNBILLED_GRACE ? "high" : "medium", kind: "bill",
      text: `${l.name} (${money(l.amount, c.currency)}) is ready to bill${l.readyDays ? `, ${l.readyDays} days` : ""}`, owner: chaseLadder(l.readyDays), roles: ["finance", "am"], to: "billing", src: "Billing line" });
      if (l.state === "draft") push({ level: "medium", kind: "approve", text: `Invoice for ${l.name} is drafted and waiting for finance`, owner: "Finance", roles: ["finance"], to: "billing", src: "Billing line" }); });
    if (c.drop) push({ level: "critical", kind: "drop", text: c.drop.kind === "site" ? `Clicks fell ${Math.round(-c.drop.wow * 100)}% week on week (${c.drop.before.toLocaleString("en-IN")} to ${c.drop.now.toLocaleString("en-IN")})` : `${c.drop.page.page} lost ${Math.round((1 - c.drop.page.now / c.drop.page.before) * 100)}% of its clicks`, owner: c.am || "SEO lead", roles: ["seo", "am", "lead"], to: "pulse", src: "Search Console" });
    if (c.pendingScope) push({ level: "medium", kind: "scope", text: `Scope v${c.pendingScope.version} is waiting for approval`, owner: c.am || "Account manager", roles: ["am", "lead"], to: "history", src: "Scope" });
    return out;
  }
  const sortActions = (a) => a.slice().sort((x, y) => RANK[x.level] - RANK[y.level] || String(x.client).localeCompare(String(y.client)));

  const money = (n, cur) => { const v = Math.round(Number(n) || 0); return (cur && cur !== "INR" ? cur + " " : "\u20b9") + v.toLocaleString("en-IN"); };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtDay = (d) => `${Number(String(d).slice(8, 10))} ${MON[Number(String(d).slice(5, 7)) - 1]}`;

  // The usual monthly SEO services, for the scope tick-list and for reading a scope-of-work file. Each name has the
  // ways people write it; the first one that matches a line names the service.
  const SERVICES = [
    ["Blogs", /\bblogs?\b|blog posts?|articles?\b/i], ["Content strategies", /content strateg|blog strateg|content brief|content outline/i],
    ["Content creation", /content creation|content writing|copywriting|web ?copy|page content/i], ["Backlinks", /back ?links?|link building|off.?page links?/i],
    ["Guest posts", /guest ?posts?|guest blog/i], ["Reddit threads", /reddit/i], ["Quora answers", /quora/i], ["Comments", /\bcomments?\b|blog comment/i],
    ["Technical audit", /technical (seo )?audit|site audit|tech(nical)? seo/i], ["On-page optimisation", /on.?page|page optimi[sz]/i], ["Meta tags", /meta (tags?|titles?|descriptions?)/i],
    ["Keyword research", /keyword (research|mapping)/i], ["Local SEO", /local seo|google (my )?business|gmb|gbp/i], ["Press releases", /press release|\bpr\b/i],
    ["Social bookmarking", /social bookmark/i], ["Infographics", /infographic/i], ["Videos", /\bvideos?\b|youtube/i], ["Schema markup", /schema|structured data/i],
    ["Monthly report", /monthly report|seo report|kpi report|performance report|reporting/i]];
  const serviceOf = (t) => { const s = String(t || ""); const hit = SERVICES.find(([, re]) => re.test(s)); return hit ? hit[0] : ""; };
  const amountOf = (t) => { const m = String(t || "").replace(/,/g, "").match(/(?:\u20b9|rs\.?|inr|\$|usd)?\s*(\d+(?:\.\d+)?)\s*(k|l|lakh|lac)?\b/i); if (!m) return null;
    let n = Number(m[1]); if (/^k$/i.test(m[2] || "")) n *= 1e3; if (/^(l|lakh|lac)$/i.test(m[2] || "")) n *= 1e5; return n > 0 ? n : null; };
  // A scope-of-work table: one row per service with a quantity, and maybe an owner and a fee. Every sheet is tried.
  function scopeFromTable(aoa) {
    const rows = (aoa || []).map((r) => (r || []).map((c) => String(c == null ? "" : c).trim()));
    let head = -1, col = {};
    for (let y = 0; y < Math.min(15, rows.length); y++) { const h = rows[y].map((c) => c.toLowerCase());
      const name = h.findIndex((c) => /deliverable|service|activit|task|scope|particular|item|description|work/.test(c));
      const qty = h.findIndex((c) => /qty|quantity|count|no\.? of|number|volume|per month|monthly|units?|\bnos?\b/.test(c) && !/fee|price|cost|amount|rate/.test(c) && !/^(s\.?\s?no\.?|sr\.?( no\.?)?|sl\.?( no\.?)?|#)$/.test(c));
      if (name >= 0 && qty >= 0) { head = y; col = { name, qty, owner: h.findIndex((c) => /owner|assign|responsib|resource/.test(c)), fee: h.findIndex((c) => /fee|price|cost|amount|rate|budget|inr|usd|\u20b9/.test(c)) }; break; } }
    const items = [], lines = [];
    if (head < 0) return scopeFromText(rows.map((r) => r.filter(Boolean).join(" ")).join("\n"));
    rows.slice(head + 1).forEach((r) => { const raw = r[col.name] || "", n = Number(String(r[col.qty] || "").replace(/[^\d.]/g, ""));
      if (!raw || /^(total|grand total|sub ?total)/i.test(raw) || !(n > 0)) return;
      const name = serviceOf(raw) || raw.replace(/\s+/g, " ").slice(0, 60), fee = col.fee >= 0 ? amountOf(r[col.fee]) : null;
      if (items.some((i) => i.name === name)) { items.find((i) => i.name === name).count += Math.round(n); return; }
      items.push({ name, count: Math.round(n), files: defaultFiles(name, Math.round(n)), owner: col.owner >= 0 ? r[col.owner] || "" : "", line: fee ? name : "" });
      if (fee) lines.push({ name, amount: fee, rule: /blog|guest|reddit|press|content creation|video|infographic/i.test(name) ? "signoff" : "monthly" }); });
    const total = rows.slice(head + 1).find((r) => /^(total|grand total)/i.test(r[col.name] || "") && col.fee >= 0 && amountOf(r[col.fee]));
    if (!lines.length && total) lines.push({ name: "Retainer", amount: amountOf(total[col.fee]), rule: "monthly" });
    if (lines.length === 1 && lines[0].name === "Retainer") items.forEach((i) => { i.line = "Retainer"; });
    return { items, lines };
  }
  // A scope written as text (a Word or PDF SOW): "Blogs - 10 per month", "Backlinks: 20", and a fee like "Rs 70,000 per month".
  function scopeFromText(text) {
    const items = [], seen = new Set();
    String(text || "").split(/\n+/).forEach((l) => { const t = l.trim(); if (t.length < 3 || t.length > 200) return;
      const name = serviceOf(t); if (!name || seen.has(name)) return;
      const m = t.replace(/,/g, "").match(/(\d{1,4})\s*(?:nos?\.?|x|\/|per|a|each|every|monthly|posts?|links?|blogs?|threads?|articles?|\b)/i) || t.match(/(\d{1,4})/);
      const n = m ? Number(m[1]) : 0; if (!(n > 0) || n > 2000 || /20\d\d/.test(m[1])) return;
      seen.add(name); items.push({ name, count: n, files: defaultFiles(name, n), owner: "", line: "" }); });
    const feeLine = String(text || "").split(/\n+/).find((l) => /(fee|retainer|price|cost|amount|investment|budget)/i.test(l) && /(\u20b9|rs\.?|inr|\$|usd|\d{4,})/i.test(l));
    const fee = feeLine ? amountOf(feeLine.replace(/.*?(fee|retainer|price|cost|amount|investment|budget)/i, "")) : null;
    const lines = fee && fee >= 1000 ? [{ name: "Retainer", amount: fee, rule: "monthly" }] : [];
    if (lines.length) items.forEach((i) => { i.line = "Retainer"; });
    return { items, lines };
  }

  root.OpsCore = { SERVICES, serviceOf, scopeFromTable, scopeFromText, amountOf, POINTS, DROP, band, parseScope, defaultFiles, buildPlan, runStage, itemStatus, COLUMNS, columnOf, DONE, matchItem,
    lineState, chaseLadder, dropCheck, kpiCheck, SCOPES, KPIS, splitKey, health, scopeDiff, actions, sortActions, money, fmtDay, days, addDays, iso, lastDay, nextPeriod };
})(typeof window !== "undefined" ? window : globalThis);
