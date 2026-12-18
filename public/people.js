// GARUD People: Employee Performance & Contribution Intelligence, the screens. The rules are in people-core.js.
// Loaded after ops-intel.js. Reads GARUD's own records (files, QC runs, recovery plans, upsells, billing) and three
// tables of its own: people, perf_entries and perf_settings (supabase/migrations/2026-12-17-people.sql).
// Nothing here acts on a person by itself: a low score opens a review for people to hold, and every AI summary
// is a draft until a manager and HR approve it.
(function () {
  "use strict";
  const PC = window.PeopleCore, O = window.OpsCore, X = () => window.PerformIQOps, G = () => window.GarudIntel;
  if (!PC) return;
  const MISSING_SQL = "The People tables are not in this workspace yet. In Supabase → SQL Editor → New query, paste supabase/migrations/2026-12-17-people.sql, run it once, then reload.";

  /* ---------- navigation ---------- */
  const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  IC.people = SVG('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3 3 0 010 6M18 14.5c1.9.8 3 2.8 3 5.5"/>');
  const at = (k) => NAV.findIndex((n) => n[0] === k);
  if (at("people") < 0) { const i = at("#setup"); NAV.splice(i < 0 ? NAV.length : i, 0, ["#team", "Team"], ["people"]); }
  TITLES.people = "People performance";

  /* ---------- data ---------- */
  S.pp = S.pp || { kind: "quarter", label: "", tab: "dash", dept: "all", desig: "all", mgr: "all", client: "all", who: "all", track: "all" };
  const _loadAll = window.loadAll;
  window.loadAll = async function () {
    await _loadAll();
    try {
      const [p, e, st] = await Promise.all([api.list("people"), api.list("perf_entries"), api.list("perf_settings").catch(() => [])]);
      S.people = p || []; S.perf = e || []; S.perfSettings = ((st || []).find((x) => x.id === "org") || {}).data || null; S.peopleMissing = false;
      // Claim the employee record for this account (first sign-in only), and get the manager's name, which is all an employee may see of them.
      if (api.kind === "supabase" && me()) { try { await api.rpc("garud_claim"); S.managerName = await api.rpc("garud_manager_name"); } catch (err2) { /* older migration */ } }
      S.peopleStubs = S.people.filter((x) => x.stub); S.people = S.people.filter((x) => !x.stub);
      if (api.kind === "demo" && !S.viewAs) S.viewAs = (S.people.find((x) => x.access === "hr") || {}).email || "";
    } catch (err) { S.people = []; S.perf = []; S.perfSettings = null; S.peopleMissing = /people|perf_|relation|schema|Unknown table|not find|does not exist/i.test(err.message || ""); S.peopleError = err.message || ""; }
  };
  const lower = (s) => String(s || "").trim().toLowerCase();
  function me() {
    const email = api.kind === "demo" && S.viewAs ? S.viewAs : lower(S.user && S.user.email);
    return (S.people || []).find((p) => p.email === email && PC.current(p, today())) || null;
  }
  const AC = () => PC.access(me(), S.people || [], today());
  const label = () => S.pp.label || PC.periodOf(S.pp.kind, today());
  const sevOf = (code) => (code === "Q8" ? "Minor" : SEV[code] || "Major");
  // Everything GARUD knows that the score is built from, in one shape. Demo history is added only in the preview.
  function ctxOf() {
    const rows = S.opsRows || [], cname = (id) => S.clients.find((c) => S.clientIds[c] === id), runById = (id) => S.runs.find((r) => r.id === id) || null;
    let items = rows.filter((r) => r.kind === "plan").map((r) => { const c = cname(r.client_id); if (!c) return null; const run = runById(r.data.run_id);
      return Object.assign({}, r.data, { id: r.id, client: c, status: O.itemStatus(r.data, run, today()) }); }).filter(Boolean);
    let runs = S.runs.map((r) => ({ id: r.id, client: r.client, name: r.name, date: r.date, fails: r.fails, cleared: r.cleared, by: r.by }));
    const models = X() ? X().models() : [];
    const clients = models.filter((m) => m.setUp).map((m) => ({ name: m.name, am: m.am, band: m.health.band, score: m.health.score }));
    let recoveries = G() ? S.clients.flatMap((c) => G().recoveries(c).map((p) => Object.assign({ client: c }, p))) : [];
    let opps = G() ? G().allOpps().filter((o) => o.id) : [];
    let invoices = rows.filter((r) => r.kind === "invoice").map((r) => Object.assign({ client: cname(r.client_id), period: r.period }, r.data)).filter((v) => v.client);
    if (api.kind === "demo" && window.OpsDemo && OpsDemo.peopleHistory) { const h = OpsDemo.peopleHistory(today());
      items = items.concat(h.items); runs = runs.concat(h.runs); opps = opps.concat(h.opps); recoveries = recoveries.concat(h.recoveries); invoices = invoices.concat(h.invoices); }
    // Only what this person may see goes into the score, so everyone who can see a score sees the same number.
    const ac = AC();
    return { today: today(), people: (S.people || []).filter((p) => ac.seesPerson(p)), items, runs, sev: sevOf, checkName: (c) => ckName(c), clients, recoveries, opps, invoices,
      entries: (S.perf || []).filter((e) => ac.seesEntry(e)), settings: S.perfSettings,
      leadFinals: (S.lead || []).filter((e) => e.kind === "final").map((e) => ({ person_id: e.person_id, quarter: e.quarter, data: e.data, created_at: e.created_at })) };
  }

  /* ---------- small parts ---------- */
  const BAND_TONE = (b) => (/Outstanding|Good/.test(b) ? "good" : /Needs/.test(b) ? "warn" : /Under|Critical/.test(b) ? "crit" : "neutral");
  const RING = (b) => ({ good: "pass", warn: "fix", crit: "false_flag" })[BAND_TONE(b)] || "manual";
  const pill = (b) => `<span class="pill ${BAND_TONE(b)}">${esc(b)}</span>`;
  const tile = (l, n, sub, tone) => `<div class="card tile"${tone ? ` data-tone="${tone}"` : ""}><span class="l">${esc(l)}</span><div class="row"><span class="n">${n}</span></div><span class="small muted">${sub}</span></div>`;
  const delta = (a, b) => (a == null || b == null || a === b ? "" : `<span class="delta ${a > b ? "up" : "down"}">${a > b ? "▲" : "▼"} ${Math.abs(a - b)}</span>`);
  const sample = () => (api.kind === "demo" ? `<span class="pill neutral" title="Fictional people and numbers">Sample data</span>` : "");
  const nameOf = (id) => ((S.people || []).concat(S.peopleStubs || []).find((p) => p.id === id) || {}).name || (me() && id && id === me().manager_id ? S.managerName || "" : "");
  const when = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`; };
  const lines = (t) => String(t || "").split(/\n+/).map((x) => x.replace(/^[-•*\d.)\s]+/, "").trim()).filter(Boolean).slice(0, 12);
  const sel = (id, v, opts, labelText, extra) => `<label class="small">${labelText}<select id="${id}" ${extra || ""}>${opts.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  const guard = async (fn) => { try { await fn(); } catch (e) { toast(S.peopleMissing || /people|perf_|relation/i.test(e.message) ? MISSING_SQL : "Could not save: " + e.message); } render(); };
  function chart(series, labels, h) {
    const W = 560, H = h || 170, L = 30, R = 28, T = 12, B = 26, n = labels.length, x = (i) => L + (n < 2 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1)), y = (v) => T + (1 - v / 100) * (H - T - B);
    const grid = [0, 50, 75, 90, 100].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"${v === 50 ? ' stroke-dasharray="4 4"' : ""}/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="ax">${v}</text>`).join("");
    const lab = labels.map((t, i) => `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="ax">${esc(t)}</text>`).join("");
    const lns = series.map((s) => { const pts = s.vals.map((v, i) => (v == null ? null : [x(i), y(v)])).filter(Boolean);
      return pts.length ? `<polyline points="${pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ")}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.4" fill="${s.color}"><title>${esc(s.name)}: ${s.vals.filter((v) => v != null)[i]}</title></circle>`).join("")}` : ""; }).join("");
    const key = series.length > 1 ? `<div class="pkey">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("")}</div>` : "";
    return `<svg class="pchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map((s) => s.name + ": " + s.vals.map((v) => (v == null ? "no data" : v)).join(", ")).join("; "))}">${grid}${lab}${lns}</svg>${key}`;
  }
  const COLORS = ["#cc0000", "#2f7de1", "#1f9d6b", "#c98a00", "#8a5cf6", "#d94c8a"];

  /* ---------- who is shown ---------- */
  function visiblePeople() {
    const ac = AC(), m = ac.me; if (!m) return [];
    return (S.people || []).filter((p) => p.active !== false && (ac.all || p.id === m.id || ac.manages(p.id)));
  }
  function filtered(results, ctx) {
    const f = S.pp;
    return results.filter((r) => { const p = r.person;
      if (f.dept !== "all" && (p.department || "") !== f.dept) return false;
      if (f.desig !== "all" && (p.designation || "") !== f.desig) return false;
      if (f.track !== "all" && p.track !== f.track) return false;
      if (f.mgr !== "all" && p.manager_id !== f.mgr) return false;
      if (f.who !== "all" && p.id !== f.who) return false;
      if (f.client !== "all") { const w = PC.rangeOf(r.label);
        const on = ctx.items.some((it) => it.client === f.client && PC.isNamed(p, it.owner) && it.due >= w.from && it.due <= w.to) || ctx.clients.some((c) => c.name === f.client && PC.isNamed(p, c.am));
        if (!on) return false; }
      return true; });
  }
  function periodOptions() {
    const k = S.pp.kind, now = today(), out = [];
    if (k === "month") { let l = PC.periodOf("month", now); for (let i = 0; i < 12; i++) { out.push([l, PC.periodName(l)]); l = PC.prevPeriod(l); } }
    else if (k === "quarter") { let l = PC.periodOf("quarter", now); for (let i = 0; i < 6; i++) { out.push([l, PC.periodName(l)]); l = PC.prevPeriod(l); } }
    else { let l = PC.periodOf("year", now); for (let i = 0; i < 3; i++) { out.push([l, l]); l = PC.prevPeriod(l); } }
    return out;
  }
  function periodBar() {
    return `<div class="row pbar">${sel("ppKind", S.pp.kind, [["month", "Month"], ["quarter", "Quarter"], ["year", "Year"]], "Review period")}${sel("ppLabel", label(), periodOptions(), "Showing")}
      ${api.kind === "demo" ? sel("ppViewAs", (me() || {}).email || "", (S.people || []).filter((p) => p.active !== false).map((p) => [p.email, `${p.name} (${({ hr: "HR", leadership: "Leadership", manager: "Manager", employee: "Employee" })[p.access] || p.access})`]), "Preview as") : ""} ${sample()}</div>`;
  }

  /* ---------- the screen ---------- */
  V.people = () => {
    if (S.peopleMissing) return `<div class="card"><h2>Set up People performance</h2><p>${esc(MISSING_SQL)}</p><p class="small muted">The script only adds four new tables (people, perf_entries, perf_settings, people_log). Nothing that exists today is changed.</p></div>`;
    const m = me(), ac = AC();
    if (!m) return setupCard();
    const id = (location.hash.split("?")[1] || "").trim();
    if (id) { const p = (S.people || []).find((x) => x.id === id); if (p && (p.id === m.id || ac.all || ac.manages(p.id))) return personView(p); }
    const team = visiblePeople();
    if (!ac.all && team.length <= 1) return personView(m);
    const tabs = [["dash", "Dashboard"], ["reviews", "Reviews and feedback"]].concat(ac.isHr ? [["team", "Employees"], ["settings", "Scoring settings"]] : []);
    const tab = tabs.some((t) => t[0] === S.pp.tab) ? S.pp.tab : "dash";
    return `<div class="ptabs" role="tablist">${tabs.map(([k, t]) => `<button type="button" role="tab" aria-selected="${k === tab}" class="${k === tab ? "on" : ""}" data-act="ppTab" data-id="${k}">${t}</button>`).join("")}
      <a href="#people?${esc(m.id)}" class="small" style="margin-left:auto">My performance</a></div>
      ${tab === "dash" ? dashboard(team) : tab === "reviews" ? reviewsTab(team) : tab === "team" ? teamTab() : settingsTab()}`;
  };
  function setupCard() {
    const email = lower(S.user && S.user.email), empty = !(S.people || []).length;
    if (empty && api.kind !== "supabase") return `<div class="card"><h2>Start People performance</h2><p>No one is in the employee list yet. Add yourself as the first HR admin, then add the team.</p>
      <button type="button" class="primary" data-act="ppBoot">Add me (${esc(email)}) as HR</button></div>`;
    if (empty) return `<div class="card"><h2>Make yourself the first HR admin</h2><p>The tables are ready but no one is in the employee list. For safety, the first HR admin is added in Supabase, not from this screen. In Supabase → SQL Editor, run:</p>
      <pre class="mono small sqlbox">insert into public.people (name, email, access, track) values ('${esc(String(S.user.name || "").replace(/'/g, "''"))}', '${esc(email)}', 'hr', 'lead');</pre><p class="small muted">Then reload. After that, HR adds everyone else here.</p></div>`;
    return `<div class="card"><h2>You are not in the employee list yet</h2><p>Ask HR to add <b>${esc(email)}</b> to People performance. Once they do, you will see your own scores and feedback here.</p></div>`;
  }

  /* ---------- dashboard ---------- */
  function dashboard(team) {
    const ctx = ctxOf(), L = label(), s = PC.settingsOf(S.perfSettings);
    const all = PC.scoreAll(team, L, ctx), res = filtered(all, ctx), scored = res.filter((r) => r.score != null);
    const avg = scored.length ? Math.round(scored.reduce((a, r) => a + r.score, 0) / scored.length) : null;
    const pend = PC.pending(res, S.perf || [], today()), mgrPend = pend.filter((x) => x.kind === "manager"), hrPend = pend.filter((x) => x.kind === "hr");
    const top = scored.filter((r) => r.score >= 90 || r.band === s.bands[0][1]).sort((a, b) => b.score - a.score);
    const low = scored.filter((r) => r.score < 60).sort((a, b) => a.score - b.score), dec = res.filter((r) => r.declining);
    // Trend: the team average for the last periods, and its quality and delivery.
    const per = PC.lastPeriods(L, S.pp.kind === "year" ? 3 : S.pp.kind === "quarter" ? 4 : 6);
    const trendRes = per.map((l) => filtered(PC.scoreAll(team, l, ctx), ctx));
    const avgOf = (rs, k) => { const v = rs.map((r) => (k ? (r.dims.find((d) => d.key === k) || {}).score : r.score)).filter((x) => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
    const depts = [...new Set(res.map((r) => r.person.department || "No department"))].map((d) => { const rs = scored.filter((r) => (r.person.department || "No department") === d); return { d, n: res.filter((r) => (r.person.department || "No department") === d).length, avg: rs.length ? Math.round(rs.reduce((a, r) => a + r.score, 0) / rs.length) : null }; }).sort((a, b) => (b.avg || 0) - (a.avg || 0));
    const opts = (vals, all2) => [["all", all2]].concat([...new Set(vals.filter(Boolean))].sort().map((v) => [v, v]));
    return `${periodBar()}
    <div class="row pfilters">${sel("ppDept", S.pp.dept, opts(team.map((p) => p.department), "All departments"), "Department")}${sel("ppDesig", S.pp.desig, opts(team.map((p) => p.designation), "All designations"), "Designation")}
      ${sel("ppTrack", S.pp.track, [["all", "All roles"]].concat(Object.entries(PC.TRACKS)), "Role")}
      ${sel("ppMgr", S.pp.mgr, [["all", "All managers"]].concat([...new Set(team.map((p) => p.manager_id).filter(Boolean))].map((id) => [id, nameOf(id) || "Manager"])), "Reporting manager")}
      ${sel("ppClient", S.pp.client, [["all", "All projects"]].concat(S.clients.map((c) => [c, c])), "Project")}${sel("ppWho", S.pp.who, [["all", "Everyone"]].concat(team.map((p) => [p.id, p.name])), "Employee")}</div>
    <div class="grid g4 p6">${tile("Average score", avg == null ? "—" : avg, `${PC.periodName(L)} · ${plural(res.length, "employee", "employees")}`)}${tile("Top contributors", top.length, `${esc(s.bands[0][1])}, ${s.bands[0][0]} and up`, top.length ? "good" : "")}
      ${tile("Need improvement", low.length, "below 60", low.length ? "warn" : "")}${tile("Declining", dec.length, `down ${s.declineBy}+ points`, dec.length ? "warn" : "")}
      ${tile("Pending manager feedback", mgrPend.length, "feedback or drafts")}${tile("Pending HR reviews", hrPend.length, "reviews, plans, approvals", hrPend.some((x) => x.level === "crit") ? "crit" : "")}</div>
    <div class="alertbox info intelnote"><b>People decide, GARUD records</b><span class="small">Every score below links to the records it came from. A score under ${s.flagBelow} opens a review for HR and the manager; it never triggers any action on its own. Managers and HR can correct a score, and every correction is kept with who made it and why.</span></div>
    <div class="grid g2">
      <div class="card"><div class="row"><h2>Trend</h2><span class="small muted">team average, ${esc(PC.periodName(per[0]))} to ${esc(PC.periodName(L))}</span></div>
        ${chart([{ name: "Overall", color: COLORS[0], vals: trendRes.map((rs) => avgOf(rs)) }, { name: "Quality", color: COLORS[1], vals: trendRes.map((rs) => avgOf(rs, "quality")) }, { name: "Delivery", color: COLORS[2], vals: trendRes.map((rs) => avgOf(rs, "delivery")) }, { name: "Business", color: COLORS[3], vals: trendRes.map((rs) => avgOf(rs, "business")) }], per.map(PC.periodName))}</div>
      <div class="card"><div class="row"><h2>By department</h2></div>${depts.map((d) => `<div class="deptrow"><span class="nm">${esc(d.d)} <span class="small muted">${d.n}</span></span><div class="bar"><i class="${d.avg == null ? "" : d.avg >= 75 ? "good" : d.avg >= 60 ? "warn" : "crit"}" style="width:${d.avg || 0}%"></i></div><b class="mono">${d.avg == null ? "—" : d.avg}</b></div>`).join("") || `<p class="small muted">No one to show.</p>`}</div></div>
    <div class="card"><div class="row"><h2>Employees</h2><button type="button" data-act="ppCsv">Export CSV</button></div>
      <div class="scroll"><table class="ptable"><thead><tr><th>Employee</th><th>Role</th><th>Score</th><th>Change</th>${PC.DIMS.map(([, n]) => `<th class="small">${esc(n.split(" ")[0])}</th>`).join("")}<th>Needs attention</th></tr></thead><tbody>
      ${res.slice().sort((a, b) => (b.score == null ? -1 : b.score) - (a.score == null ? -1 : a.score)).map((r) => `<tr><td><a href="#people?${esc(r.person.id)}"><b>${esc(r.person.name)}</b></a><br><span class="small muted">${esc([r.person.designation, r.person.department].filter(Boolean).join(", "))}</span></td>
        <td class="small">${esc(PC.TRACKS[r.track] || "")}</td><td><span class="mono big">${r.score == null ? "—" : r.score}</span> ${pill(r.band)}</td><td>${delta(r.score, r.prev)}</td>
        ${r.dims.map((d) => `<td class="mono small ${d.score == null ? "muted" : ""}" title="${esc(d.label)}${d.score == null ? ": needs manager input" : ""}">${d.score == null ? "·" : d.score}</td>`).join("")}
        <td class="small">${r.flags.map((f) => `<span class="pill ${f.level === "crit" ? "crit" : "warn"}" title="${esc(f.text)}">${esc({ review: "Review", recurring: "Recurring issue", deadlines: "Deadlines", declining: "Declining" }[f.key] || f.key)}</span>`).join(" ") || (r.score == null ? `<span class="muted">${esc(r.why)}</span>` : "")}</td></tr>`).join("") || `<tr><td colspan="11" class="muted">No one matches these filters.</td></tr>`}</tbody></table></div>
      <p class="small muted">A dot means the part has no data yet and needs the manager's rating. Scores use the weights in Scoring settings.</p></div>
    <div class="grid g3">${listCard("Top contributors", top.slice(0, 5), "No one at the top band yet.")}${listCard("Need improvement", low.slice(0, 5), "No one is below 60.")}${listCard("Declining", dec.slice(0, 5), "No one is down since last period.")}</div>
    <div class="card"><div class="row"><h2>Waiting on someone</h2></div>${pend.length ? `<ul class="plist">${pend.slice(0, 30).map((x) => `<li><span class="pill ${x.level === "crit" ? "crit" : x.level === "high" ? "warn" : "neutral"}">${x.kind === "hr" ? "HR" : "Manager"}</span> <a href="#people?${esc(x.person.id)}"><b>${esc(x.person.name)}</b></a>: ${esc(x.text)}</li>`).join("")}</ul>` : `<p class="small muted">Nothing is waiting.</p>`}</div>`;
  }
  const listCard = (t, rs, none) => `<div class="card"><h2>${t}</h2>${rs.length ? rs.map((r) => `<div class="intelrow">${scoreRing(r.score, RING(r.band), 40)}<span class="what"><span class="nm"><a href="#people?${esc(r.person.id)}"><b>${esc(r.person.name)}</b></a> ${pill(r.band)}</span><span class="small muted">${esc(r.flags[0] ? r.flags[0].text : (r.dims.filter((d) => d.score != null).sort((a, b) => b.score - a.score)[0] || {}).label ? "Strongest: " + r.dims.filter((d) => d.score != null).sort((a, b) => b.score - a.score)[0].label : "")}</span></span></div>`).join("") : `<p class="small muted">${none}</p>`}</div>`;

  /* ---------- one person ---------- */
  function personView(p) {
    const ac = AC(), ctx = ctxOf(), L = label(), memo = new Map();
    const r = PC.scoreAll([p], L, ctx)[0], self = ac.me && ac.me.id === p.id, canMgr = !self && (ac.manages(p.id) || ac.all), entries = (S.perf || []).filter((e) => e.person_id === p.id && ac.seesEntry(e));
    const per = PC.lastPeriods(L, S.pp.kind === "year" ? 3 : S.pp.kind === "quarter" ? 4 : 6), tr = per.map((l) => PC.score(p, l, ctx, memo));
    const lateFiles = canMgr ? PC.files(p, L, ctx).filter((f) => f.late) : [];
    const openPips = entries.filter((e) => e.kind === "pip" && !entries.some((o) => o.kind === "outcome" && o.data && o.data.pip_id === e.id));
    const btn = (kind, text, primary) => (ac.canAdd({ person_id: p.id, kind }) ? `<button type="button" ${primary ? 'class="primary"' : ""} data-act="ppForm" data-id="${kind}">${text}</button>` : "");
    return `${periodBar()}
    <div class="card pperson"><div class="row" style="justify-content:flex-start;gap:18px;align-items:center">${scoreRing(r.score, RING(r.band), 92)}
      <div class="stack" style="gap:4px;flex:1;min-width:240px"><h2 style="margin:0">${esc(p.name)} ${pill(r.band)} ${delta(r.score, r.prev)}</h2>
        <span class="small muted">${esc([p.designation, p.department, PC.TRACKS[p.track]].filter(Boolean).join(" · "))}${p.manager_id ? ` · reports to <b>${esc(nameOf(p.manager_id) || "manager")}</b>` : ""}</span>
        <span class="small">${r.score == null ? esc(r.why) : `Score ${r.score} of 100 for ${esc(PC.periodName(L))}${r.prev != null ? `, ${esc(PC.periodName(PC.prevPeriod(L)))} was ${r.prev}` : ""}. ${Math.round(r.coverage * 100)}% of the score has data.`}${r.weightsFrom ? ` Weights for ${esc(r.weightsFrom)}.` : ""}</span>
        <span class="small muted">Workload: ${plural(r.workload.files, "file", "files")} (weighted ${r.workload.weight})${r.workload.clients ? `, ${plural(r.workload.clients, "client", "clients")}` : ""}${r.workload.team ? `, ${plural(r.workload.team, "person", "people")} in the team` : ""}${r.available.of ? `, available ${r.available.days} of ${r.available.of} working days so far` : ""}.</span></div>
      <div class="stack noprint" style="gap:6px">${!ac.all && !ac.manages(p.id) ? "" : `<a href="#people" class="small">Back to the dashboard</a>`}<button type="button" data-act="ppPrint">Print or save as PDF</button></div></div>
      ${r.flags.length ? `<div class="pflags">${r.flags.map((f) => `<div class="alertbox ${f.level === "crit" ? "crit" : "warn"}"><span class="small">${esc(f.text)}</span></div>`).join("")}</div>` : ""}</div>
    <div class="card noprint pactions"><div class="row" style="justify-content:flex-start;gap:8px;flex-wrap:wrap">
      ${btn("feedback", "Add monthly feedback", true)}${btn("rating", "Rate this period")}${btn("review", "Write a review")}${canMgr ? aiBtn(p) : ""}${btn("initiative", self ? "Add an achievement" : "Record an achievement")}
      ${btn("adjust", "Correct the score")}${btn("pip", "Start an improvement plan")}${openPips.length ? btn("outcome", "Record the plan's outcome") : ""}${btn("hr_note", "Add an HR observation")}${self ? btn("self", "Write my self-assessment", true) : ""}${self ? btn("comment", "Add a comment") : ""}</div>
      ${S.pForm && S.pForm.person === p.id && !S.pForm.on ? formHtml(p, openPips) : ""}</div>
    <div class="card"><div class="row"><h2>How the score is made</h2><span class="small muted">each part is the average of its signals; open a signal to see its records</span></div>
      ${r.dims.map((d) => dimHtml(d)).join("")}</div>
    <div class="card"><div class="row"><h2>Trend</h2><span class="small muted">${esc(PC.periodName(per[0]))} to ${esc(PC.periodName(L))}</span></div>
      ${chart([{ name: "Overall", color: COLORS[0], vals: tr.map((x) => x && x.score) }].concat(["quality", "delivery", "business"].map((k, i) => ({ name: PC.DIM_NAME[k], color: COLORS[i + 1], vals: tr.map((x) => x && (x.dims.find((d) => d.key === k) || {}).score) }))), per.map(PC.periodName))}
      ${improvementNote(p, entries, ctx)}</div>
    ${window.GarudLead ? GarudLead.peopleCard(p) : ""}
    ${lateFiles.length ? `<div class="card noprint"><h2>Late files</h2><p class="small muted">If someone else held a file up (the client, a brief, another team), leave it out of the score. The reason is kept.</p>
      <ul class="plist">${lateFiles.map((f) => `<li><b>${esc(f.it.client)}: ${esc(f.it.name)}</b> <span class="small muted">due ${esc(PC.fmtDay(f.it.due))}${f.submitted ? `, handed in ${esc(PC.fmtDay(f.submitted))}` : ", not handed in"}</span> <button type="button" class="link" data-act="ppExclude" data-id="${esc(f.it.id)}" data-name="${esc(f.it.client + ": " + f.it.name)}">Held up by someone else</button></li>`).join("")}</ul></div>` : ""}
    <div class="card"><div class="row"><h2>Feedback and review history</h2><span class="small muted">records are permanent; a correction is a new record</span></div>${historyHtml(p, entries, ac)}</div>`;
  }
  const aiBtn = (p) => `<button type="button" data-act="ppAi" data-id="${esc(p.id)}" title="Drafts a summary from the records above for you to edit. Nothing is saved as a review until you approve it.">Draft a review with GARUD Intelligence</button>`;
  function dimHtml(d) {
    return `<details class="pdim" ${d.score != null && d.score < 60 ? "open" : ""}><summary><span class="nm"><b>${esc(d.label)}</b> <span class="small muted">weight ${d.weight}</span></span>
      <span class="bar"><i class="${d.score == null ? "" : d.score >= 75 ? "good" : d.score >= 60 ? "warn" : "crit"}" style="width:${d.score || 0}%"></i></span><b class="mono">${d.score == null ? "—" : d.score}</b></summary>
      ${d.needsInput ? `<p class="small muted">Not measured from GARUD's records yet. The manager's rating fills this part.</p>` : ""}
      <ul class="psig">${d.signals.map((x) => `<li><div class="row" style="justify-content:space-between;gap:10px"><span><b>${esc(x.label)}</b> ${x.src === "manager" ? `<span class="pill neutral">manager input</span>` : `<span class="pill neutral">from GARUD</span>`}</span><b class="mono">${x.score == null ? "—" : x.score}</b></div>
        <span class="small">${esc(x.detail)}</span>${x.ev.length ? `<ul class="evlist">${x.ev.map((e) => `<li><a href="#${esc(e.to)}">${esc(e.text)}</a></li>`).join("")}</ul>` : ""}</li>`).join("")}
      ${d.adj.map((a) => `<li class="adj"><b class="mono">${a.pts > 0 ? "+" : ""}${a.pts}</b> <span class="small">${esc(a.text)} <span class="muted">(${esc(a.by || "")}${a.at ? ", " + esc(when(a.at)) : ""})</span></span>${a.ev && a.ev.length ? `<ul class="evlist">${a.ev.map((e) => `<li><a href="#${esc(e.to)}">${esc(e.text)}</a></li>`).join("")}</ul>` : ""}</li>`).join("")}</ul></details>`;
  }
  // "Improvement after HR feedback": the score before and after the newest improvement plan or review.
  function improvementNote(p, entries, ctx) {
    const last = entries.filter((e) => e.kind === "pip" || (e.kind === "review" && PC.reviewState(e, S.perf || []) !== "awaiting_hr")).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    if (!last) return "";
    const m0 = PC.periodOf("month", last.created_at), before = PC.score(p, m0, ctx), after = PC.score(p, PC.periodOf("month", today()), ctx);
    if (m0 === PC.periodOf("month", today()) || !before || before.score == null || !after || after.score == null) return `<p class="small muted">Since the ${esc(PC.KINDS[last.kind].toLowerCase())} on ${esc(fmtD(String(last.created_at).slice(0, 10)))}: not enough time has passed to compare.</p>`;
    return `<p class="small">Since the ${esc(PC.KINDS[last.kind].toLowerCase())} on ${esc(fmtD(String(last.created_at).slice(0, 10)))}: ${before.score} in ${esc(PC.periodName(m0))} → ${after.score} this month ${delta(after.score, before.score)}</p>`;
  }
  function historyHtml(p, entries, ac) {
    const top = entries.filter((e) => e.kind !== "comment" || !(e.data && e.data.on)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    if (!top.length) return `<p class="small muted">Nothing written yet.</p>`;
    const all = S.perf || [];
    return `<ul class="phist">${top.map((e) => { const d = e.data || {}, st = PC.reviewState(e, all), replies = entries.filter((c) => c.kind === "comment" && c.data && c.data.on === e.id);
      const vis = e.kind === "hr_note" ? "Only HR sees this" : e.kind === "ai_draft" ? "Draft, not shown to the employee" : e.employee_can_see === false ? "Not shown to the employee" : "";
      return `<li class="ph-${esc(e.kind)}"><div class="row" style="justify-content:space-between;gap:8px"><span><b>${esc(PC.KINDS[e.kind] || e.kind)}</b>${d.type ? ` · ${esc(d.type)}` : ""}${e.period ? ` · ${esc(PC.periodName(e.period))}` : ""}
          ${st === "official" ? ` <span class="pill good">Official</span>` : st === "approved" ? ` <span class="pill good">Approved by HR</span>` : st === "awaiting_hr" ? ` <span class="pill warn">Waiting for HR</span>` : ""}${d.rules ? ` <span class="pill neutral">drafted by rules, not AI</span>` : e.kind === "ai_draft" ? ` <span class="pill neutral">GARUD Intelligence</span>` : ""}${vis ? ` <span class="pill neutral">${vis}</span>` : ""}</span>
        <span class="small muted">${esc(e.author_name || "")}, ${esc(when(e.created_at))}</span></div>${entryBody(e)}
        <div class="row noprint" style="justify-content:flex-start;gap:8px">${e.kind === "ai_draft" && ac.canAdd({ person_id: p.id, kind: "review" }) && !all.some((x) => x.kind === "review" && x.data && x.data.from_draft === e.id) ? `<button type="button" class="primary" data-act="ppUseDraft" data-id="${esc(e.id)}">Edit and approve as a review</button>` : ""}
          ${st === "awaiting_hr" && ac.isHr ? `<button type="button" class="primary" data-act="ppApprove" data-id="${esc(e.id)}">Approve as official</button>` : ""}
          ${ac.me && ac.me.id === p.id && e.kind !== "self" ? `<button type="button" class="link" data-act="ppReply" data-id="${esc(e.id)}">Reply</button>` : ""}</div>
        ${replies.length ? `<ul class="phist reply">${replies.map((c) => `<li><span class="small"><b>${esc(c.author_name)}</b>, ${esc(when(c.created_at))}: ${esc(c.data.text || "")}</span></li>`).join("")}</ul>` : ""}
        ${S.pForm && S.pForm.on === e.id ? formHtml(p, []) : ""}</li>`; }).join("")}</ul>`;
  }
  function entryBody(e) {
    const d = e.data || {}, li = (t, xs) => (xs && xs.length ? `<p class="small"><b>${t}</b></p><ul class="small">${xs.map((x) => `<li>${esc(typeof x === "string" ? x : x.text || "")}</li>`).join("")}</ul>` : "");
    if (e.kind === "rating") return `<p class="small">${PC.DIMS.filter(([k]) => d.ratings && d.ratings[k]).map(([k, n]) => `${esc(n)}: <b>${esc(String(Number(d.ratings[k]) || "?"))} of 5</b>`).join(" · ")}</p>${d.text ? `<p class="small">${esc(d.text)}</p>` : ""}`;
    if (e.kind === "adjust") return `<p class="small"><b>${Number(d.pts) > 0 ? "+" : ""}${Number(d.pts) || 0} on ${esc(PC.DIM_NAME[d.dim] || d.dim)}</b>: ${esc(d.reason || "")}</p>`;
    if (e.kind === "exclude") return `<p class="small"><b>${esc(d.item_name || "A file")}</b> left out of the score: ${esc(d.reason || "")}</p>`;
    if (e.kind === "outcome") { const pip = (S.perf || []).find((x) => x.id === d.pip_id); return `<p class="small"><b>${esc(d.result || "")}</b>${pip ? ` for the plan started ${esc(fmtD(String(pip.created_at).slice(0, 10)))}` : ""}. ${esc(d.text || "")}</p>`; }
    if (e.kind === "pip") return `${li("Areas to improve", d.areas)}${li("Targets", d.targets)}${d.review_date ? `<p class="small">Review on <b>${esc(fmtD(d.review_date))}</b></p>` : ""}${d.text ? `<p class="small">${esc(d.text)}</p>` : ""}`;
    return `${d.summary ? `<p class="small">${esc(d.summary)}</p>` : ""}${d.text ? `<p class="small" style="white-space:pre-wrap">${esc(d.text)}</p>` : ""}${li("Achievements", d.achievements)}${li("Major contributions", d.contributions)}${li("Strengths", d.strengths)}${li("Areas to improve", d.improvements)}${li("Challenges and blockers", d.blockers || (d.challenges ? [d.challenges] : null))}${li("Goals for next quarter", d.goals)}`;
  }

  /* ---------- forms ---------- */
  const REVIEW_TYPES = ["Quarterly review", "Annual appraisal", "Mid-year review", "Monthly check-in"];
  const RESULTS = ["Met the plan", "Partly met, plan extended", "Not met, HR to decide next steps", "Closed: no longer needed"];
  const FIELDS = {
    feedback: [["text", "What went well, and what to work on next", "area"]],
    initiative: [["text", "The achievement, initiative or learning", "area"]],
    adjust: [["dim", "Part of the score", "dim"], ["pts", "Points to add or remove (−30 to +30)", "num"], ["reason", "Why (kept with the score)", "area"]],
    review: [["type", "Type", "sel", REVIEW_TYPES], ["summary", "Overall summary", "area"], ["achievements", "Key achievements (one per line)", "lines"], ["contributions", "Major contributions (one per line)", "lines"],
      ["strengths", "Strengths (one per line)", "lines"], ["improvements", "Areas to improve (one per line)", "lines"], ["blockers", "Challenges and blockers (one per line)", "lines"], ["goals", "Goals for next quarter (one per line)", "lines"]],
    hr_note: [["text", "Observation (only HR can read this)", "area"]],
    pip: [["areas", "Areas to improve (one per line)", "lines"], ["targets", "Measurable targets (one per line, for example “First-time QC pass at 80% by 31 March”)", "lines"], ["review_date", "Review date", "date"], ["text", "Support the team will give", "area"]],
    outcome: [["pip_id", "Plan", "pip"], ["result", "Result", "sel", RESULTS], ["text", "Notes", "area"]],
    self: [["text", "How the period went, in your words", "area"], ["achievements", "What you are proud of (one per line)", "lines"], ["challenges", "What got in the way", "area"]],
    comment: [["text", "Your comment or explanation", "area"]],
    exclude: [["reason", "Who or what held it up", "area"]],
  };
  const REQUIRED = { feedback: "text", initiative: "text", adjust: "reason", review: "summary", hr_note: "text", pip: "targets", outcome: "result", self: "text", comment: "text", exclude: "reason" };
  function formHtml(p, pips) {
    const f = S.pForm, v = f.values, k = f.kind, inp = (name, type, opts) => {
      const val = v[name] == null ? "" : v[name];
      if (type === "area" || type === "lines") return `<textarea data-pf="${name}" rows="${type === "lines" ? 3 : 4}" maxlength="3000">${esc(val)}</textarea>`;
      if (type === "sel") return `<select data-pf="${name}">${opts.map((o) => `<option ${o === val ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
      if (type === "dim") return `<select data-pf="${name}">${PC.DIMS.map(([dk, dn]) => `<option value="${dk}" ${dk === val ? "selected" : ""}>${esc(dn)}</option>`).join("")}</select>`;
      if (type === "pip") return `<select data-pf="${name}">${pips.map((e) => `<option value="${esc(e.id)}" ${e.id === val ? "selected" : ""}>Plan started ${esc(fmtD(String(e.created_at).slice(0, 10)))}${e.data && e.data.review_date ? `, review ${esc(fmtD(e.data.review_date))}` : ""}</option>`).join("")}</select>`;
      return `<input data-pf="${name}" type="${type === "num" ? "number" : type}" value="${esc(val)}" ${type === "num" ? 'min="-30" max="30" step="1"' : ""}>`; };
    const body = k === "rating" ? `<div class="grid g3">${PC.DIMS.map(([dk, dn]) => `<label class="small">${esc(dn)}<select data-pf="r_${dk}"><option value="">Not rated</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${String(v["r_" + dk]) === String(n) ? "selected" : ""}>${n}: ${["", "Far below", "Below", "Meets", "Above", "Far above"][n]} expectations</option>`).join("")}</select></label>`).join("")}</div>
        <label class="small">Notes for the ratings<textarea data-pf="text" rows="3" maxlength="2000">${esc(v.text || "")}</textarea></label>`
      : (FIELDS[k] || []).map(([name, lab, type, opts]) => `<label class="small">${esc(lab)}${inp(name, type, opts)}</label>`).join("");
    // Only feedback can be kept from the employee. Anything that feeds the score is always shown, so the employee sees the same score.
    const canHide = k === "feedback";
    const who = k === "review" && AC().isHr ? "Saved as official, and shown to the employee." : k === "review" ? "Saved for HR to approve. The employee sees it once HR approves it." : k === "hr_note" ? "Only HR can read it." : "";
    return `<div class="recform pform"><h3>${esc(PC.KINDS[k] || k)} for ${esc(p.name)}${f.from_draft ? " (from the AI draft)" : ""}${k === "exclude" ? `: ${esc(f.item_name || "")}` : ""}</h3>${body}
      ${canHide ? `<label class="small row" style="justify-content:flex-start;gap:6px"><input type="checkbox" data-pf="hidden" ${v.hidden ? "checked" : ""}> Do not show this to ${esc(p.name.split(/\s+/)[0])}</label>` : ""}
      ${who ? `<p class="small muted">${who}</p>` : ""}${f.from_draft ? `<p class="small muted">Check every line against the records above before you save. Remove anything that is not right.</p>` : ""}
      <div class="row" style="justify-content:flex-start;gap:8px"><button type="button" class="primary" data-act="ppSave">Save</button><button type="button" data-act="ppCancel">Cancel</button></div></div>`;
  }
  async function saveForm() {
    const f = S.pForm, v = f.values, k = f.kind, p = (S.people || []).find((x) => x.id === f.person); if (!p) return;
    const need = REQUIRED[k];
    if (k === "rating" && !PC.DIMS.some(([dk]) => v["r_" + dk])) { toast("Rate at least one part."); return; }
    if (need && !String(v[need] || "").trim()) { toast("Fill in “" + ((FIELDS[k] || []).find((x) => x[0] === need) || [0, need])[1] + "” first."); return; }
    let data = {};
    if (k === "rating") { data = { ratings: {}, text: String(v.text || "").trim().slice(0, 2000) }; PC.DIMS.forEach(([dk]) => { if (v["r_" + dk]) data.ratings[dk] = Number(v["r_" + dk]); }); }
    else (FIELDS[k] || []).forEach(([name, , type]) => { const val = v[name]; if (val == null || val === "") return; data[name] = type === "lines" ? lines(val) : type === "num" ? Math.max(-30, Math.min(30, Math.round(Number(val) || 0))) : String(val).trim().slice(0, 3000); });
    if (k === "adjust" && !data.pts) { toast("Enter the points to add or remove."); return; }
    if (k === "adjust") data.dim = data.dim || "quality";
    if (k === "outcome" && !data.pip_id) { toast("Pick the plan."); return; }
    if (k === "review" && !data.type) data.type = REVIEW_TYPES[0];
    if (k === "outcome" && !data.result) data.result = RESULTS[0];
    if (k === "comment" && f.on) data.on = f.on;
    if (k === "exclude") Object.assign(data, { item_id: f.item_id, item_name: f.item_name });
    if (f.from_draft) data.from_draft = f.from_draft;
    const ac = AC(); if (k === "review" && ac.isHr) data.official_by_hr = true;
    const period = k === "feedback" ? PC.periodOf("month", today()) : k === "exclude" ? String(f.due || "").slice(0, 7) : label();
    const see = k === "hr_note" || k === "ai_draft" ? false : k === "review" ? ac.isHr : !v.hidden;
    await addEntry({ person_id: p.id, kind: k, period, data, employee_can_see: see });
    S.pForm = null; toast(`${PC.KINDS[k]} saved for ${p.name}.`);
  }
  async function addEntry(o) {
    const ac = AC(); if (!ac.canAdd(o)) throw new Error("You cannot add this record for this person.");
    // The server stamps the author itself; these fields only matter in the preview, which has no server.
    const row = await api.insert("perf_entries", Object.assign({ author_id: ac.me.id, author_name: ac.me.name, created_at: new Date().toISOString() }, o));
    // The server stamps the author; the demo has no server, so it is stamped here the same way.
    S.perf = (S.perf || []).concat([Object.assign({ author_id: ac.me.id, author_name: ac.me.name, created_at: new Date().toISOString() }, o, row || {})]);
    return row;
  }
  async function draftAi(p) {
    const ctx = ctxOf(), L = label(), r = PC.scoreAll([p], L, ctx)[0], ac = AC(), facts = PC.aiFacts(r, (S.perf || []).filter((e) => ac.seesEntry(e)));
    let d = null;
    if (S.aiOn && api.kind !== "demo") { try { d = await api.fn("qc", { step: "perf", facts }); } catch (e) { toast("GARUD Intelligence could not draft it (" + e.message + "). A draft from the records alone was made instead."); } }
    if (!d) d = PC.templateDraft(facts);
    await addEntry({ person_id: p.id, kind: "ai_draft", period: L, data: Object.assign({ score: r.score, band: r.band }, d), employee_can_see: false });
    toast("Draft saved. Open it below, edit it, and approve it as a review when it is right.");
  }

  /* ---------- reviews tab ---------- */
  function reviewsTab(team) {
    const ac = AC(), ids = new Set(team.map((p) => p.id)), es = (S.perf || []).filter((e) => ids.has(e.person_id) && ac.seesEntry(e) && ["feedback", "review", "self", "pip", "outcome", "ai_draft", "hr_note", "comment"].includes(e.kind))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const f = S.pp.rk || "all";
    const shown = es.filter((e) => f === "all" || e.kind === f).slice(0, 80);
    return `<div class="row pfilters">${sel("ppRk", f, [["all", "Everything"], ["feedback", "Monthly feedback"], ["review", "Reviews and appraisals"], ["self", "Self-assessments"], ["pip", "Improvement plans"], ["outcome", "Outcomes"], ["ai_draft", "AI drafts"], ["comment", "Employee comments"]].concat(ac.isHr ? [["hr_note", "HR observations"]] : []), "Show")}</div>
      <div class="card">${shown.length ? `<ul class="phist">${shown.map((e) => { const st = PC.reviewState(e, S.perf || []);
        return `<li><div class="row" style="justify-content:space-between;gap:8px"><span><a href="#people?${esc(e.person_id)}"><b>${esc(nameOf(e.person_id))}</b></a> · ${esc(PC.KINDS[e.kind])}${e.data && e.data.type ? ` · ${esc(e.data.type)}` : ""}${st === "awaiting_hr" ? ` <span class="pill warn">Waiting for HR</span>` : st ? ` <span class="pill good">${st === "official" ? "Official" : "Approved by HR"}</span>` : ""}</span><span class="small muted">${esc(e.author_name)}, ${esc(when(e.created_at))}</span></div>${entryBody(e)}</li>`; }).join("")}</ul>` : `<p class="small muted">Nothing written yet.</p>`}</div>`;
  }

  /* ---------- employees (HR) ---------- */
  function teamTab() {
    const ppl = (S.people || []).slice().sort((a, b) => (a.active === false) - (b.active === false) || a.name.localeCompare(b.name)), ctx = ctxOf();
    const known = (n) => ppl.some((p) => PC.isNamed(p, n)), seen = new Map(), note = (n, where) => { const k = PC.norm(n); if (!k || known(n)) return; const o = seen.get(k) || { name: String(n).trim(), n: 0, where: new Set() }; o.n++; o.where.add(where); seen.set(k, o); };
    ctx.items.forEach((i) => note(i.owner, "file owner")); ctx.clients.forEach((c) => note(c.am, "account manager")); ctx.recoveries.forEach((r) => (r.actions || []).forEach((a) => note(a.owner, "recovery action")));
    const unlinked = [...seen.values()].filter((o) => !/^(finance|finance head|account manager|seo lead|sample)$/i.test(o.name)).sort((a, b) => b.n - a.n);
    // One name for two people would credit the same work twice.
    const clash = []; const byName = new Map(); ppl.filter((p) => p.active !== false).forEach((p) => [p.name].concat(p.aliases || []).forEach((n) => { const k = PC.norm(n); if (!k) return; const was = byName.get(k); if (was && was.id !== p.id) clash.push(`“${n}” is used for both ${was.name} and ${p.name}`); else byName.set(k, p); }));
    const e = S.pEdit;
    return `${clash.length ? `<div class="alertbox warn"><b>Fix these names</b><span class="small">${clash.map(esc).join("<br>")}. Each name should belong to one person, or the same work is counted for both.</span></div>` : ""}
    <div class="card"><div class="row"><h2>Employees</h2><div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="primary" data-act="ppNew">Add an employee</button><label class="btn-like">Import the team from Excel<input type="file" id="ppImportFile" accept=".xlsx,.xls,.csv" hidden></label><button type="button" class="link" data-act="ppTemplate">Download the Excel template</button></div></div>
      ${S.pImport ? teamImportHtml() : ""}${e && !e.id ? editHtml(e) : ""}
      <div class="scroll"><table class="ptable"><thead><tr><th>Name</th><th>Email</th><th>Department, designation</th><th>Role</th><th>Reports to</th><th>Access</th><th>Dates</th><th></th></tr></thead><tbody>
      ${ppl.map((p) => `<tr class="${p.active === false ? "muted" : ""}"><td><a href="#people?${esc(p.id)}"><b>${esc(p.name)}</b></a>${(p.aliases || []).length ? `<br><span class="small muted">also: ${esc(p.aliases.join(", "))}</span>` : ""}</td><td class="small">${esc(p.email)}</td>
        <td class="small">${esc([p.department, p.designation].filter(Boolean).join(", ") || "—")}</td><td class="small">${esc(PC.TRACKS[p.track] || p.track)}</td><td class="small">${esc(nameOf(p.manager_id) || "—")}</td>
        <td class="small">${esc({ hr: "HR", leadership: "Leadership", manager: "Manager", employee: "Employee" }[p.access] || p.access)}</td>
        <td class="small">${p.joined_on ? "Joined " + esc(fmtD(p.joined_on)) : ""}${p.left_on ? `<br>Left ${esc(fmtD(p.left_on))}` : ""}${(p.leave || []).length ? `<br>${plural(p.leave.length, "leave", "leaves")}` : ""}</td>
        <td><button type="button" class="link" data-act="ppEdit" data-id="${esc(p.id)}">Edit</button></td></tr>${e && e.id === p.id ? `<tr><td colspan="8">${editHtml(e)}</td></tr>` : ""}`).join("")}</tbody></table></div>
      <p class="small muted">${api.kind === "supabase" ? "Keep “Confirm email” on in Supabase sign-in settings: a person is matched to their record by a confirmed email at their first sign-in, and to that account only from then on. " : ""}People are never deleted, so their history stays. Set a leaving date instead. Access: an employee sees only their own records; a manager also sees everyone who reports to them; leadership sees everyone; only HR changes this list and the settings.</p></div>
    <div class="card"><h2>Names in GARUD not linked to anyone</h2><p class="small muted">The score finds a person's work by the name written as the file owner or account manager. Link each name below to the right person, or the work it stands for is not counted.</p>
      ${unlinked.length ? `<ul class="plist">${unlinked.slice(0, 30).map((o) => `<li><b>${esc(o.name)}</b> <span class="small muted">${plural(o.n, "time", "times")}, as ${esc([...o.where].join(", "))}</span>
        <select data-act="ppAliasPick" data-name="${esc(o.name)}" aria-label="Link ${esc(o.name)} to"><option value="">Link to…</option>${ppl.filter((p) => p.active !== false).map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select></li>`).join("")}</ul>` : `<p class="small">Every name is linked.</p>`}</div>`;
  }
  function editHtml(e) {
    const f = (k, lab, type, attrs) => `<label class="small">${lab}<input data-pe="${k}" type="${type || "text"}" value="${esc(e[k] == null ? "" : e[k])}" ${attrs || ""}></label>`;
    const others = (S.people || []).filter((p) => p.id !== e.id && p.active !== false);
    return `<div class="recform pform"><h3>${e.id ? "Edit " + esc(e.name) : "New employee"}</h3><div class="grid g3">
      ${f("name", "Full name", "text", 'maxlength="120"')}${f("email", "Work email (the one they sign in with)", "email")}${f("department", "Department")}${f("designation", "Designation")}
      <label class="small">Role, for scoring<select data-pe="track">${Object.entries(PC.TRACKS).map(([k, t]) => `<option value="${k}" ${e.track === k ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
      <label class="small">Reports to<select data-pe="manager_id"><option value="">No one</option>${others.map((p) => `<option value="${esc(p.id)}" ${e.manager_id === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>
      <label class="small">Access<select data-pe="access">${[["employee", "Employee: own records"], ["manager", "Manager: own team"], ["leadership", "Leadership: everyone"], ["hr", "HR: everyone, can edit"]].map(([k, t]) => `<option value="${k}" ${e.access === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      ${f("joined_on", "Joined on", "date")}${f("left_on", "Left on", "date")}</div>
      <label class="small">Other ways their name is written in GARUD, comma separated<input data-pe="aliasText" value="${esc(e.aliasText == null ? (e.aliases || []).join(", ") : e.aliasText)}"></label>
      <label class="small">Leave, one per line: 2026-12-01 to 2026-12-05, reason<textarea data-pe="leaveText" rows="3">${esc(e.leaveText == null ? (e.leave || []).map((l) => `${l.from} to ${l.to || l.from}${l.note ? ", " + l.note : ""}`).join("\n") : e.leaveText)}</textarea></label>
      <div class="row" style="justify-content:flex-start;gap:8px"><button type="button" class="primary" data-act="ppSavePerson">Save</button><button type="button" data-act="ppCancelPerson">Cancel</button></div></div>`;
  }
  async function savePerson() {
    const e = S.pEdit; if (!e) return;
    const leave = String(e.leaveText == null ? (e.leave || []).map((l) => `${l.from} to ${l.to || l.from}${l.note ? ", " + l.note : ""}`).join("\n") : e.leaveText).split(/\n+/).map((l) => { const m = l.match(/(\d{4}-\d{2}-\d{2})(?:\s*(?:to|-|–)\s*(\d{4}-\d{2}-\d{2}))?\s*,?\s*(.*)/); return m ? { from: m[1], to: m[2] || m[1], note: m[3].trim().slice(0, 80) } : null; }).filter(Boolean);
    const bad = String(e.leaveText || "").split(/\n+/).filter((l) => l.trim() && !/\d{4}-\d{2}-\d{2}/.test(l));
    if (bad.length) { toast("Write each leave as 2026-12-01 to 2026-12-05."); return; }
    const o = { name: String(e.name || "").trim(), email: lower(e.email), department: String(e.department || "").trim(), designation: String(e.designation || "").trim(), track: e.track || "execution",
      manager_id: e.manager_id || null, access: e.access || "employee", joined_on: e.joined_on || null, left_on: e.left_on || null, leave,
      aliases: String(e.aliasText == null ? (e.aliases || []).join(",") : e.aliasText).split(",").map((x) => x.trim()).filter(Boolean).slice(0, 10), active: !e.left_on || e.left_on >= today(), updated_by: S.user.name };
    if (!o.name || !/^[^\s@]+@[^\s@]+$/.test(o.email)) { toast("Enter a name and a valid email."); return; }
    if ((S.people || []).some((p) => p.email === o.email && p.id !== e.id)) { toast("Someone with this email is already in the list."); return; }
    if (o.manager_id && wouldLoop(e.id, o.manager_id)) { toast("That would make a loop in who reports to whom."); return; }
    if (e.id) { const res = await api.update("people", e.id, o); if (Array.isArray(res) && !res.length) throw new Error("the change was not allowed."); const p = S.people.find((x) => x.id === e.id); Object.assign(p, o); }
    else { const row = await api.insert("people", o); S.people.push(Object.assign({ id: row && row.id }, o, row || {})); }
    S.pEdit = null; toast(`${o.name} saved.`);
  }
  /* ---------- the team from Excel (HR) ---------- */
  function teamTemplateXlsx() {
    if (!window.XLSX) { toast("Excel is still loading. Try again in a moment."); return; }
    const t = SheetImport.teamTemplate({ TRACKS: PC.TRACKS }), wb = XLSX.utils.book_new();
    const sh = (aoa, w) => { const ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = w.map((x) => ({ wch: x })); return ws; };
    XLSX.utils.book_append_sheet(wb, sh(t.team, [22, 30, 16, 20, 24, 22, 14, 12]), "Team");
    XLSX.utils.book_append_sheet(wb, sh(t.help, [16, 100]), "How to fill");
    XLSX.writeFile(wb, "GARUD team template.xlsx");
  }
  async function readTeamFile(file) {
    if (!window.XLSX) throw new Error("Excel is still loading.");
    if (file.size > 5e6) throw new Error("the file is over 5 MB.");
    const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array", cellDates: true }); let best = null;
    for (const n of wb.SheetNames) { const r = SheetImport.teamFromSheet(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" }), { people: S.people || [], TRACKS: PC.TRACKS });
      if (!best || r.people.length > best.people.length) best = Object.assign(r, { sheet: n }); if (r.people.length) break; }
    S.pImport = Object.assign(best || { people: [], problems: [{ row: 1, text: "The file has no sheets." }], skipped: 0 }, { file: file.name }); S.pEdit = null; render();
  }
  function teamImportHtml() {
    const im = S.pImport, n = im.people.length, ACC = { employee: "Employee", manager: "Manager", leadership: "Leadership" };
    return `<div class="recform pform"><h3>From ${esc(im.file)}${im.sheet ? ", sheet " + esc(im.sheet) : ""}</h3>
      <p class="small muted">Check the list. Nothing is added until you press the button. ${im.skipped ? `${im.skipped} ${im.skipped === 1 ? "person is" : "people are"} already in GARUD and ${im.skipped === 1 ? "was" : "were"} skipped, not changed.` : ""} Each person signs up with the email shown to see their own records.</p>
      ${n ? `<div class="scroll"><table class="ptable"><thead><tr><th>Row</th><th>Name</th><th>Email</th><th>Department, designation</th><th>Role</th><th>Reports to</th><th>Access</th></tr></thead><tbody>${im.people.map((x) => `<tr><td class="small muted">${x.row}</td><td><b>${esc(x.name)}</b></td><td class="small">${esc(x.email)}</td>
        <td class="small">${esc([x.department, x.designation].filter(Boolean).join(", ") || "—")}</td><td class="small">${esc(PC.TRACKS[x.track])}</td><td class="small">${esc(x.managerName || "—")}</td><td class="small">${esc(ACC[x.access])}</td></tr>`).join("")}</tbody></table></div>` : ""}
      ${im.problems.length ? `<div class="alertbox warn"><b>${im.problems.length} row${im.problems.length === 1 ? "" : "s"} not added</b><span class="small">${im.problems.slice(0, 30).map((p) => `Row ${p.row}: ${esc(p.text)}`).join("<br>")}${im.problems.length > 30 ? "<br>…" : ""}</span></div>` : ""}
      <div class="row" style="justify-content:flex-start;gap:8px">${n ? `<button type="button" class="primary" data-act="ppImportGo">Add ${n} ${n === 1 ? "person" : "people"}</button>` : ""}<button type="button" data-act="ppImportCancel">${n ? "Cancel" : "Close"}</button></div></div>`;
  }
  async function teamImportGo() {
    const im = S.pImport; if (!im || !im.people.length) return; const ids = {}; let done = 0;
    try { for (const x of im.people) {
      if ((S.people || []).some((p) => p.email === x.email)) continue;
      const manager_id = x.manager ? (String(x.manager).startsWith("new:") ? ids[x.manager] || null : x.manager) : null;
      const o = { name: x.name, email: x.email, department: x.department, designation: x.designation, track: x.track, manager_id, access: x.access, joined_on: x.joined_on || null, left_on: null, leave: [], aliases: [], active: true, updated_by: S.user.name };
      const row = await api.insert("people", o); const p = Object.assign({ id: row && row.id }, o, row || {}); S.people.push(p); ids["new:" + x.email] = p.id; done++; } }
    catch (e) { S.pImport = null; throw new Error(`${done} of ${im.people.length} were added, then: ${e.message}`); }
    S.pImport = null; toast(`${done} ${done === 1 ? "person" : "people"} added to the team.`);
  }
  function wouldLoop(id, mgr) { if (!id) return false; let cur = mgr, n = 0; while (cur && n++ < 50) { if (cur === id) return true; cur = ((S.people || []).find((p) => p.id === cur) || {}).manager_id; } return false; }

  /* ---------- settings (HR) ---------- */
  function settingsTab() {
    const s = PC.settingsOf(S.perfSettings), d = S.pSet || (S.pSet = JSON.parse(JSON.stringify({ weights: s.weights, bands: s.bands, flagBelow: s.flagBelow, minItems: s.minItems, upsellTarget: s.upsellTarget, declineBy: s.declineBy, overrides: s.overrides })));
    const num = (path, v, attrs) => `<input type="number" data-ps="${path}" value="${esc(v)}" ${attrs || 'min="0" max="100"'}>`;
    const sum = (w) => PC.DIMS.reduce((a, [k]) => a + (Number(w[k]) || 0), 0);
    return `<div class="card"><h2>Weights by role</h2><p class="small muted">How much each part counts, per role. They do not have to add up to 100: each is a share of the total.</p>
      <div class="scroll"><table class="ptable"><thead><tr><th>Role</th>${PC.DIMS.map(([, n]) => `<th class="small">${esc(n)}</th>`).join("")}<th>Total</th></tr></thead><tbody>
      ${Object.entries(PC.TRACKS).map(([t, n]) => `<tr><td><b>${esc(n)}</b></td>${PC.DIMS.map(([k]) => `<td>${num(`weights.${t}.${k}`, d.weights[t][k])}</td>`).join("")}<td class="mono">${sum(d.weights[t])}</td></tr>`).join("")}</tbody></table></div>
      <h3>Weights for one department or designation</h3>
      ${d.overrides.map((o, i) => `<div class="row povr"><label class="small">Department<input data-ps="overrides.${i}.department" value="${esc(o.department || "")}"></label><label class="small">Designation<input data-ps="overrides.${i}.designation" value="${esc(o.designation || "")}"></label>
        ${PC.DIMS.map(([k, n]) => `<label class="small">${esc(n.split(" ")[0])}${num(`overrides.${i}.weights.${k}`, (o.weights || {})[k] == null ? "" : o.weights[k])}</label>`).join("")}<button type="button" class="link" data-act="ppOvrDel" data-id="${i}">Remove</button></div>`).join("") || `<p class="small muted">None. Everyone uses the weights of their role.</p>`}
      <button type="button" class="link" data-act="ppOvrAdd">+ Add weights for a department or designation</button></div>
    <div class="card"><h2>Bands and rules</h2><div class="grid g3">${d.bands.map((b, i) => `<label class="small">Band ${i + 1}: from ${num(`bands.${i}.0`, b[0])}<input data-ps="bands.${i}.1" value="${esc(b[1])}"></label>`).join("")}</div>
      <div class="grid g3">${[["flagBelow", "Open a review below this score"], ["minItems", "Fewest files to score quality or deadlines"], ["declineBy", "Points down that count as declining"]].map(([k, l]) => `<label class="small">${l}${num(k, d[k])}</label>`).join("")}
        <label class="small">Upsell target: new monthly revenue an account manager wins per quarter (₹)${num("upsellTarget", d.upsellTarget, 'min="0" step="1000"')}</label></div>
      <div class="row" style="justify-content:flex-start;gap:8px"><button type="button" class="primary" data-act="ppSaveSettings">Save settings</button><button type="button" data-act="ppResetSettings">Back to the defaults</button></div>
      <p class="small muted">A change applies to every score at once, past periods included, so the trend stays comparable. Saved by HR, with the name kept.</p></div>`;
  }
  function setPath(o, path, v) { const ks = path.split("."); let cur = o; ks.slice(0, -1).forEach((k, i) => { if (cur[k] == null) cur[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; cur = cur[k]; }); cur[ks[ks.length - 1]] = v; }

  /* ---------- CSV ---------- */
  function csv() {
    const ctx = ctxOf(), L = label(), res = filtered(PC.scoreAll(visiblePeople(), L, ctx), ctx);
    // A cell that starts like a formula is written as text, so a spreadsheet never runs it.
    const q = (v) => { let s = String(v == null ? "" : v); if (/^[=+\-@\t\r]/.test(s) && typeof v !== "number") s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const head = ["Name", "Email", "Department", "Designation", "Role", "Reports to", "Period", "Score", "Band", "Previous", "Data coverage %"].concat(PC.DIMS.map(([, n]) => n)).concat(["Flags"]);
    const rows = res.map((r) => [r.person.name, r.person.email, r.person.department, r.person.designation, PC.TRACKS[r.track], nameOf(r.person.manager_id), PC.periodName(L), r.score, r.band, r.prev, Math.round(r.coverage * 100)].concat(r.dims.map((d) => d.score)).concat([r.flags.map((f) => f.text).join(" | ")]));
    const blob = new Blob(["\ufeff" + [head].concat(rows).map((r) => r.map(q).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `GARUD people performance ${L}.csv`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ---------- events ---------- */
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-act]"); if (!b || !/^pp/.test(b.dataset.act)) return;
    const a = b.dataset.act, id = b.dataset.id, pid = (location.hash.split("?")[1] || "").trim() || (me() || {}).id;
    if (a === "ppTab") { S.pp.tab = id; render(); return; }
    if (a === "ppBoot") return guard(async () => { const row = await api.insert("people", { name: S.user.name || S.user.email, email: lower(S.user.email), access: "hr", track: "lead", department: "", designation: "", aliases: [], leave: [], active: true, updated_by: S.user.name });
      S.people = [Object.assign({ access: "hr", track: "lead", email: lower(S.user.email), name: S.user.name, active: true }, row)]; toast("You are the HR admin. Add the team under Employees."); });
    if (a === "ppForm") { const firstPip = (S.perf || []).find((e) => e.person_id === pid && e.kind === "pip" && !(S.perf || []).some((o) => o.kind === "outcome" && o.data && o.data.pip_id === e.id));
      S.pForm = { kind: id, person: pid, values: id === "review" ? { type: REVIEW_TYPES[0] } : id === "adjust" ? { dim: "quality" } : id === "outcome" ? { pip_id: firstPip ? firstPip.id : "", result: RESULTS[0] } : {} }; render(); return; }
    if (a === "ppReply") { S.pForm = { kind: "comment", person: pid, on: id, values: {} }; render(); return; }
    if (a === "ppExclude") { const it = ctxOf().items.find((x) => x.id === id); S.pForm = { kind: "exclude", person: pid, item_id: id, item_name: b.dataset.name, due: it ? it.due : "", values: {} }; render(); return; }
    if (a === "ppCancel") { S.pForm = null; render(); return; }
    if (a === "ppSave") { b.disabled = true; return guard(saveForm); }
    if (a === "ppAi") { b.disabled = true; b.textContent = "Drafting…"; const p = (S.people || []).find((x) => x.id === id); return guard(() => draftAi(p)); }
    if (a === "ppUseDraft") { const e = (S.perf || []).find((x) => x.id === id); if (!e) return; const d = e.data || {}, j = (xs) => (xs || []).join("\n");
      S.pForm = { kind: "review", person: e.person_id, from_draft: e.id, values: { type: REVIEW_TYPES[0], summary: d.summary || "", achievements: j(d.achievements), contributions: j(d.contributions), strengths: j(d.strengths), improvements: j(d.improvements), blockers: j(d.blockers), goals: j(d.goals) } };
      render(); requestAnimationFrame(() => { const f = document.querySelector(".pform"); if (f && f.scrollIntoView) f.scrollIntoView({ block: "center" }); }); return; }
    if (a === "ppApprove") return guard(async () => { const e = (S.perf || []).find((x) => x.id === id); if (!e) return;
      await addEntry({ person_id: e.person_id, kind: "review", period: e.period, data: Object.assign({}, e.data, { approves: e.id, official_by_hr: true, from_draft: undefined }), employee_can_see: true });
      toast("Approved. The official copy is now in the history and shown to the employee."); });
    if (a === "ppPrint") { window.print(); return; }
    if (a === "ppCsv") { csv(); return; }
    if (a === "ppNew") { S.pEdit = { track: "execution", access: "employee" }; render(); return; }
    if (a === "ppTemplate") { teamTemplateXlsx(); return; }
    if (a === "ppImportCancel") { S.pImport = null; render(); return; }
    if (a === "ppImportGo") { if (S.pBusy) return; S.pBusy = true; b.disabled = true; guard(async () => { try { await teamImportGo(); } finally { S.pBusy = false; } }); return; }
    if (a === "ppEdit") { S.pEdit = JSON.parse(JSON.stringify((S.people || []).find((p) => p.id === id) || {})); render(); return; }
    if (a === "ppCancelPerson") { S.pEdit = null; render(); return; }
    if (a === "ppSavePerson") { b.disabled = true; return guard(savePerson); }
    if (a === "ppOvrAdd") { S.pSet.overrides.push({ department: "", designation: "", weights: {} }); render(); return; }
    if (a === "ppOvrDel") { S.pSet.overrides.splice(Number(id), 1); render(); return; }
    if (a === "ppResetSettings") { S.pSet = null; S.perfSettingsDraftReset = true; S.pSet = JSON.parse(JSON.stringify((({ weights, bands, flagBelow, minItems, upsellTarget, declineBy }) => ({ weights, bands, flagBelow, minItems, upsellTarget, declineBy, overrides: [] }))(PC.settingsOf(null)))); render(); toast("Defaults filled in. Save to use them."); return; }
    if (a === "ppSaveSettings") return guard(async () => { const d = JSON.parse(JSON.stringify(S.pSet));
      d.overrides = d.overrides.filter((o) => (o.department || o.designation)).map((o) => ({ department: String(o.department || "").trim(), designation: String(o.designation || "").trim(), weights: Object.fromEntries(Object.entries(o.weights || {}).filter(([, v]) => v !== "" && v != null).map(([k, v]) => [k, Math.max(0, Number(v) || 0)])) }));
      d.bands = d.bands.map(([n, l]) => [Math.max(0, Math.min(100, Number(n) || 0)), String(l || "").trim() || "Band"]).sort((x, y) => y[0] - x[0]);
      if (d.bands[d.bands.length - 1][0] !== 0) d.bands[d.bands.length - 1][0] = 0;
      Object.keys(d.weights).forEach((t) => PC.DIMS.forEach(([k]) => { d.weights[t][k] = Math.max(0, Number(d.weights[t][k]) || 0); }));
      if (Object.values(d.weights).some((w) => !PC.DIMS.some(([k]) => w[k] > 0))) { toast("Each role needs at least one part with a weight."); return; }
      ["flagBelow", "minItems", "declineBy", "upsellTarget"].forEach((k) => { d[k] = Math.max(0, Number(d[k]) || 0); }); d.minItems = Math.max(1, d.minItems);
      await api.upsert("perf_settings", { id: "org", data: d, updated_by: S.user.name, updated_at: new Date().toISOString() }); S.perfSettings = d; S.pSet = null; toast("Settings saved. Every score now uses them."); });
  });
  document.addEventListener("change", (ev) => {
    if (ev.target.id === "ppImportFile" && ev.target.files && ev.target.files[0]) { const fl = ev.target.files[0]; ev.target.value = ""; readTeamFile(fl).catch((e) => toast("Could not read the file: " + e.message)); return; }
    const t = ev.target, m = { ppKind: "kind", ppLabel: "label", ppDept: "dept", ppDesig: "desig", ppMgr: "mgr", ppClient: "client", ppWho: "who", ppTrack: "track", ppRk: "rk" }[t.id];
    if (m) { S.pp[m] = t.value; if (m === "kind") S.pp.label = ""; renderSoon(); return; }
    if (t.id === "ppViewAs") { S.viewAs = t.value; S.pp.tab = "dash"; S.pForm = null; if (/^#people\?/.test(location.hash)) location.hash = "#people"; renderSoon(); return; }
    if (t.dataset && t.dataset.act === "ppAliasPick" && t.value) { const p = (S.people || []).find((x) => x.id === t.value), name = t.dataset.name; if (!p) return;
      guard(async () => { const aliases = [...new Set((p.aliases || []).concat([name]))].slice(0, 10); const res = await api.update("people", p.id, { aliases, updated_by: S.user.name }); if (Array.isArray(res) && !res.length) throw new Error("the change was not allowed."); p.aliases = aliases; toast(`“${name}” is now counted as ${p.name}.`); }); return; }
    if (t.dataset && t.dataset.pf && S.pForm) { S.pForm.values[t.dataset.pf] = t.type === "checkbox" ? t.checked : t.value; return; }
    if (t.dataset && t.dataset.pe && S.pEdit) { S.pEdit[t.dataset.pe] = t.value; return; }
    if (t.dataset && t.dataset.ps && S.pSet) { setPath(S.pSet, t.dataset.ps, t.type === "number" ? (t.value === "" ? "" : Number(t.value)) : t.value); if (/^weights\./.test(t.dataset.ps)) renderSoon(); return; }
  });
  // Forms keep what is typed without redrawing.
  document.addEventListener("input", (ev) => { const t = ev.target;
    if (t.dataset && t.dataset.pf && S.pForm && t.type !== "checkbox") S.pForm.values[t.dataset.pf] = t.value;
    if (t.dataset && t.dataset.pe && S.pEdit) S.pEdit[t.dataset.pe] = t.value;
    if (t.dataset && t.dataset.ps && S.pSet && t.type !== "number") setPath(S.pSet, t.dataset.ps, t.value); });

  window.GarudPeople = { ctxOf, me, label, visiblePeople };
})();
