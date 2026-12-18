// GARUD: read a quarterly plan or a team list from an Excel or CSV sheet. Pure functions only.
// The screens (lead.js, people.js) and test/import.test.mjs use this file. Nothing here saves anything:
// it turns the sheet's rows into goals or people and lists every row it could not use, so the person
// checks a preview before anything is added. Records that already exist are skipped, never changed.
(function (root) {
  "use strict";
  const MAX_ROWS = 200;
  const key = (s) => String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9]+/g, "");
  const text = (v) => (v == null ? "" : v instanceof Date ? isoDay(v) : String(v)).replace(/\s+/g, " ").trim();
  const norm = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
  const pad = (n) => String(n).padStart(2, "0");
  function isoDay(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  const valid = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null; };
  // A date written any of the usual ways. Day first, as in India: 05/03/2027 is 5 March.
  function toDay(v) {
    if (v == null || v === "") return null;
    if (v instanceof Date && !isNaN(v)) return isoDay(v);
    if (typeof v === "number" && v > 20000 && v < 80000) { const t = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5); return t.toISOString().slice(0, 10); }   // an Excel date number
    const s = String(v).trim(); let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return valid(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/))) return valid(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
    if ((m = s.match(/^(\d{1,2})[\s-]+([a-z]{3,9})[\s,-]+(\d{4})$/i)) && MONTHS[m[2].toLowerCase().slice(0, 3)]) return valid(+m[3], MONTHS[m[2].toLowerCase().slice(0, 3)], +m[1]);
    if ((m = s.match(/^([a-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/i)) && MONTHS[m[1].toLowerCase().slice(0, 3)]) return valid(+m[3], MONTHS[m[1].toLowerCase().slice(0, 3)], +m[2]);
    return null;
  }
  // "₹1,00,000", "70%", "30 blogs" → the number in it.
  function toNum(v) {
    if (v == null || v === "") return null;
    if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : NaN;
    const s = String(v).replace(/,/g, "").match(/-?\d+(\.\d+)?/);
    if (!s) return NaN; const n = Number(s[0]); return n >= 0 ? n : NaN;
  }
  // The header row: the first row, within the first ten, that names at least two known columns.
  function table(aoa, columns) {
    const rows = (aoa || []).map((r) => (Array.isArray(r) ? r : []));
    for (let h = 0; h < Math.min(10, rows.length); h++) {
      const map = {}; rows[h].forEach((cell, i) => { const k = key(cell); if (!k) return;
        for (const [name, aliases] of Object.entries(columns)) if (map[name] == null && aliases.some((a) => (a[0] === "*" ? k.includes(a.slice(1)) : k === a || (a.length > 4 && k.startsWith(a))))) { map[name] = i; break; } });
      if (Object.keys(map).length >= 2) {
        // The table ends at the first empty row after it starts: a sheet often has a second table below (success metrics, checkpoints).
        const body = []; for (let i = h + 1; i < rows.length; i++) { const r = rows[i]; if (!r.some((c) => text(c))) { if (body.length) break; continue; } body.push({ n: i + 1, r }); }
        return { map, header: h, body };
      }
    }
    return null;
  }
  const cell = (t, r, name) => (t.map[name] == null ? undefined : r[t.map[name]]);
  // Match a written value to one of a list of codes, by the code or the start of its label.
  function pick(v, list, words) {
    const k = key(v); if (!k) return null;
    for (const [code, label] of Object.entries(list)) if (k === key(code) || k === key(label)) return code;
    const starts = Object.entries(list).filter(([, label]) => k.length >= 3 && key(label).startsWith(k)); if (starts.length === 1) return starts[0][0];
    for (const [code, ws] of Object.entries(words || {})) if (ws.some((w) => k.includes(w))) return code;
    return undefined;
  }
  // A person by email, name or another name they go by.
  function findPerson(v, people) {
    const s = text(v); if (!s) return null; const low = s.toLowerCase();
    if (low.includes("@")) return people.find((p) => String(p.email || "").toLowerCase() === low) || undefined;
    const n = norm(s), hits = people.filter((p) => [p.name].concat(p.aliases || []).some((x) => norm(x) === n));
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) return "many";
    const first = people.filter((p) => norm(p.name).split(" ")[0] === n);
    return first.length === 1 ? first[0] : first.length > 1 ? "many" : undefined;
  }

  const MONTH_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
  // Dates written inside a sentence ("Clear 100% by 31 August", "MVP by 30 Nov; live by Dec"), kept only when they fall in the quarter.
  function datesIn(str, startDay, endDay) {
    // A date after "from", "since" or "starting" is when work starts, not a deadline: blank those out first.
    const s = String(str || "").replace(new RegExp(`\\b(?:from|since|starting(?:\\s+from)?|beginning|w\\.?e\\.?f\\.?)\\s+(?:the\\s+)?(?:\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH_RE}|${MONTH_RE}(?:\\s+\\d{1,2})?|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4})`, "gi"), " ");
    const y0 = +startDay.slice(0, 4), out = [], put = (m, d) => { const v = valid(y0, m, d); if (v && v >= startDay && v <= endDay) out.push(v); };
    const endOfMonth = (m) => new Date(Date.UTC(y0, m, 0)).getUTCDate();
    let m; const a = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_RE}\\b`, "gi"), b = new RegExp(`\\b${MONTH_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*,?\\s*\\d{3})`, "gi"), c = new RegExp(`\\b(?:by|through|thru|till|until|in|during)\\s+(?:the\\s+)?(?:end\\s+of\\s+)?${MONTH_RE}\\b(?!\\s+\\d)`, "gi");
    while ((m = a.exec(s))) put(MONTHS[m[2].toLowerCase().slice(0, 3)], +m[1]);
    while ((m = b.exec(s))) put(MONTHS[m[1].toLowerCase().slice(0, 3)], +m[2]);
    while ((m = c.exec(s))) { const mo = MONTHS[m[1].toLowerCase().slice(0, 3)]; put(mo, endOfMonth(mo)); }
    for (const x of s.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g)) { const v = toDay(x[0]); if (v && v >= startDay && v <= endDay) out.push(v); }
    return out.sort();
  }
  // A sheet named for its quarter: JFM, AMJ, JAS, OND (or Q1 to Q4).
  function quarterCode(name) {
    const s = String(name || "").toUpperCase(), m = s.match(/\b(JFM|AMJ|JAS|OND)\b/) || s.match(/\bQ([1-4])\b/);
    return m ? (m[1].length === 1 ? "Q" + m[1] : "Q" + ({ JFM: 1, AMJ: 2, JAS: 3, OND: 4 })[m[1]]) : "";
  }
  const PRIORITY = (v) => { const k = key(v).replace(/o/g, "0"); return /^p[0-3]$/.test(k) ? k.toUpperCase() : text(v).slice(0, 20); };

  /* ---------- the quarterly plan ---------- */
  const GOAL_COLUMNS = {
    title: ["goal", "goals", "goaltitle", "title", "objective", "goalobjective", "task", "focusarea", "focus", "actionable"],
    level: ["level", "goallevel", "planlevel"],
    category: ["type", "category", "goaltype", "kind"],
    owner: ["owner", "owners", "goalowner", "assignedto", "responsible", "personresponsible", "person", "employee", "name", "owneremail"],
    kpi: ["kpi", "measurablekpi", "measure", "metricname", "successmeasure", "*measurement"],
    baseline: ["*currentstatus", "baseline", "currentbaseline", "startingpoint"],
    priority: ["priority", "prio"],
    note: ["notes", "note", "remarks", "comments", "comment"],
    target: ["target", "targetvalue", "goaltarget"],
    unit: ["unit", "units", "targetunit"],
    deadline: ["deadline", "duedate", "due", "enddate", "date", "by"],
    metric: ["checkagainst", "checkit", "garudcheck", "source", "verifiedby", "garuddata"],
    client: ["client", "clientname", "account"],
    outcome: ["outcome", "expectedoutcome", "result", "impact", "*committedtarget", "*committed"],
  };
  const LEVEL_WORDS = { org: ["org", "organi", "department", "dept", "company"], team: ["team", "group"], individual: ["individual", "person", "self", "employee", "personal"] };
  const CAT_WORDS = { client: ["client", "deliverable"], initiative: ["initiative"], process: ["process", "improvement"], ai: ["ai", "automation", "automate"], strategy: ["strateg"], revenue: ["revenue", "sales", "upsell"],
    learning: ["learning", "training", "course", "development", "skill"], leader: ["leader", "coaching", "1on1"], individual: ["responsib", "individual"], objective: ["objective", "target"] };
  const METRIC_WORDS = { first_pass: ["firstpass", "qcpass", "shield"], on_time: ["ontime", "late", "board"], files: ["files", "handedin", "count", "blogs"], upsell: ["upsell", "revenue"], health: ["health"] };
  // opts: { LC, quarter, me, team (people the importer may give goals to), all (may write organisation goals), clients, existing (goals already in the plan) }
  function goalsFromSheet(aoa, opts) {
    const LC = opts.LC, t = table(aoa, GOAL_COLUMNS), problems = [], goals = [];
    if (!t) return { goals, problems: [{ row: 1, text: "No header row found. Use the template: the first row names the columns (Goal, Owner, Level, KPI, Target, Deadline…)." }], skipped: 0 };
    if (t.map.title == null) problems.push({ row: t.header + 1, text: "There is no Goal column." });
    if (t.map.owner == null) problems.push({ row: t.header + 1, text: "There is no Owner column." });
    if (problems.length) return { goals, problems, skipped: 0 };
    const end = LC.endOf(opts.quarter), start = LC.startOf(opts.quarter), seen = new Set((opts.existing || []).map((g) => norm(g.title) + "|" + g.owner_id));
    let skipped = 0, lastArea = "";
    t.body.slice(0, MAX_ROWS).forEach(({ n, r }) => {
      const bad = (s) => problems.push({ row: n, text: s });
      const title = text(cell(t, r, "title")).slice(0, 160); if (!title) return bad("No goal written.");
      // "Ajaypal + Atik": the first name that is in the team owns the goal; the others are listed with it.
      const ownerRaw = text(cell(t, r, "owner")), names = ownerRaw.split(/\s*(?:\+|,|&|\/|\band\b)\s*/i).map((x) => x.trim()).filter(Boolean);
      let who = names.length > 1 ? null : findPerson(ownerRaw, opts.team), alsoWith = "";
      if (names.length > 1) { for (const nm of names) { const f = findPerson(nm, opts.team); if (f && f !== "many") { who = f; break; } }
        if (!who) who = names.some((nm) => findPerson(nm, opts.team) === "many") ? "many" : undefined;
        else alsoWith = names.filter((nm) => findPerson(nm, opts.team) !== who).join(", "); }
      if (who === null) return bad(`“${title}”: no owner.`);
      if (who === "many") return bad(`“${title}”: “${text(cell(t, r, "owner"))}” matches more than one person. Use their email.`);
      if (!who) return bad(`“${title}”: “${text(cell(t, r, "owner"))}” is not you or someone in your team.`);
      let level = pick(cell(t, r, "level"), LC.LEVELS, LEVEL_WORDS);
      if (level === undefined) return bad(`“${title}”: level “${text(cell(t, r, "level"))}” is not Organisation, Team or Individual.`);
      if (!level) level = who.id === opts.me.id ? "team" : "individual";
      if (level === "org" && !opts.all) return bad(`“${title}”: only HR or leadership can add organisation goals.`);
      const areaRaw = text(cell(t, r, "category")) || lastArea; lastArea = areaRaw;   // a merged Category cell is empty below its first row
      let category = pick(areaRaw, LC.CATEGORIES, CAT_WORDS);
      if (!category) category = level === "individual" ? "individual" : "objective";
      let metric = pick(cell(t, r, "metric"), LC.METRICS, METRIC_WORDS); if (!metric) metric = "none";
      const target = toNum(cell(t, r, "target"));
      if (Number.isNaN(target)) return bad(`“${title}”: target “${text(cell(t, r, "target"))}” is not a number.`);
      const kpi = text(cell(t, r, "kpi")).slice(0, 400);
      if (target == null && !kpi) return bad(`“${title}”: add a target number or a measurable KPI.`);
      const raw = cell(t, r, "deadline"); let deadline = toDay(raw);
      if (raw != null && text(raw) && !deadline) return bad(`“${title}”: deadline “${text(raw)}” is not a date. Write it as 31/03/2027.`);
      if (!deadline) { const found = datesIn(kpi + " " + text(cell(t, r, "outcome")), start, end); deadline = found.length ? found.at(-1) : end; }
      if (deadline < start || deadline > end) return bad(`“${title}”: deadline ${deadline} is outside ${LC.quarterName(opts.quarter)}.`);
      const clientRaw = text(cell(t, r, "client")), client = clientRaw ? (opts.clients || []).find((c) => norm(c) === norm(clientRaw)) || clientRaw : "";
      const unitRaw = text(cell(t, r, "unit")), unitIn = String(text(cell(t, r, "target"))).replace(/[\d.,\s-]+/g, " ").trim();
      const dup = norm(title) + "|" + who.id;
      if (seen.has(dup)) { skipped++; return; } seen.add(dup);
      goals.push({ row: n, level, category, title, owner_id: who.id, owner: who.name, kpi, target, unit: (unitRaw || unitIn).slice(0, 30), deadline, metric, client: client.slice(0, 120), outcome: text(cell(t, r, "outcome")).slice(0, 600),
        area: key(areaRaw) === key(LC.CATEGORIES[category]) ? "" : areaRaw.slice(0, 80), with: alsoWith.slice(0, 200), priority: PRIORITY(cell(t, r, "priority")), baseline: text(cell(t, r, "baseline")).slice(0, 400), note: text(cell(t, r, "note")).slice(0, 400) });
    });
    if (t.body.length > MAX_ROWS) problems.push({ row: t.header + 1 + MAX_ROWS + 1, text: `Only the first ${MAX_ROWS} rows are read.` });
    return { goals, problems, skipped };
  }
  function goalTemplate(opts) {
    const LC = opts.LC, end = opts.quarter ? LC.endOf(opts.quarter).split("-").reverse().join("/") : "";
    const team = opts.team || [], me = opts.me || {}, other = team.find((p) => p.id !== me.id) || me;
    return {
      goals: [["Goal", "Owner", "Level", "Type", "KPI", "Target", "Unit", "Deadline", "Check against", "Client", "Expected outcome"],
        ["Grow monthly retainers", me.name || "", "Team", "Revenue growth", "New monthly revenue won", 100000, "₹ a month", end, "Upsell", "", "Two clients take a second service"],
        ["Hand in 30 blogs", other.name || "", "Individual", "Individual responsibility", "Blogs handed in", 30, "blogs", end, "Files", "", ""]],
      help: [["Column", "What to write"], ["Goal", "Required. One goal per row."], ["Owner", "Required. A name or work email: you or someone in your team."],
        ["Level", Object.values(LC.LEVELS).join(", ") + ". Blank: Team for your own goals, Individual for others."], ["Type", Object.values(LC.CATEGORIES).join(", ")],
        ["KPI / Target", "A measurable KPI, a target number, or both. Target is a plain number (70, 30, 100000)."], ["Unit", "%, blogs, ₹ a month…"],
        ["Deadline", "A date in the quarter, like 31/03/2027. Blank: the last day of the quarter."], ["Check against", "Optional. " + Object.values(LC.METRICS).join(", ")],
        ["Client", "Optional. The client's name as in GARUD."], [], ["Your team", team.map((p) => `${p.name} <${p.email}>`).join(", ")]],
    };
  }

  /* ---------- the team list ---------- */
  const TEAM_COLUMNS = {
    name: ["name", "fullname", "employee", "employeename"],
    email: ["email", "workemail", "emailid", "mail"],
    department: ["department", "dept", "team"],
    designation: ["designation", "title", "jobtitle", "position"],
    track: ["role", "roleforscoring", "track", "scoring"],
    manager: ["reportsto", "manager", "reportingmanager", "managername", "manageremail"],
    access: ["access", "accesslevel", "permission"],
    joined: ["joinedon", "joined", "joiningdate", "dateofjoining", "doj", "startdate"],
  };
  const TRACK_WORDS = { am: ["account", "am"], lead: ["lead", "manager", "head"], execution: ["execution", "writer", "executive", "member", "seo", "content"] };
  const ACCESS = { employee: "Employee", manager: "Manager", leadership: "Leadership" };
  // opts: { people (everyone already in GARUD), TRACKS }. Returns new people only, in an order where each manager comes first.
  function teamFromSheet(aoa, opts) {
    const t = table(aoa, TEAM_COLUMNS), problems = [], rows = [];
    if (!t) return { people: [], problems: [{ row: 1, text: "No header row found. Use the template: the first row names the columns (Name, Email, Department…)." }], skipped: 0 };
    if (t.map.name == null || t.map.email == null) return { people: [], problems: [{ row: t.header + 1, text: "The sheet needs a Name and an Email column." }], skipped: 0 };
    const have = new Set((opts.people || []).map((p) => String(p.email || "").toLowerCase())), inFile = new Set(); let skipped = 0;
    t.body.slice(0, MAX_ROWS).forEach(({ n, r }) => {
      const bad = (s) => problems.push({ row: n, text: s });
      const name = text(cell(t, r, "name")).slice(0, 120), email = text(cell(t, r, "email")).toLowerCase();
      if (!name) return bad("No name.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad(`${name}: “${email}” is not an email.`);
      if (have.has(email)) { skipped++; return; }
      if (inFile.has(email)) return bad(`${name}: ${email} is in the file twice.`); inFile.add(email);
      let track = pick(cell(t, r, "track"), opts.TRACKS, TRACK_WORDS); if (!track) track = "execution";
      const accRaw = text(cell(t, r, "access"));
      if (/^hr\b|human/i.test(accRaw)) return bad(`${name}: HR access is given by hand in People, not from a file.`);
      let access = pick(accRaw, ACCESS, { manager: ["manag", "lead"], leadership: ["leadership", "director", "founder"], employee: ["employee", "staff"] });
      if (access === undefined) return bad(`${name}: access “${accRaw}” is not Employee, Manager or Leadership.`);
      if (!access) access = "employee";
      const jr = cell(t, r, "joined"), joined = toDay(jr);
      if (jr != null && text(jr) && !joined) return bad(`${name}: joining date “${text(jr)}” is not a date.`);
      rows.push({ row: n, name, email, department: text(cell(t, r, "department")).slice(0, 80), designation: text(cell(t, r, "designation")).slice(0, 80), track, access, joined_on: joined, managerText: text(cell(t, r, "manager")) });
    });
    if (t.body.length > MAX_ROWS) problems.push({ row: t.header + 1 + MAX_ROWS + 1, text: `Only the first ${MAX_ROWS} rows are read.` });
    // Managers: someone already in GARUD, or someone earlier or later in this file.
    const everyone = (opts.people || []).filter((p) => p.active !== false).concat(rows.map((x) => ({ id: "new:" + x.email, name: x.name, email: x.email, aliases: [] })));
    const ok = [];
    rows.forEach((x) => {
      if (!x.managerText) { ok.push(Object.assign(x, { manager: null })); return; }
      const m = findPerson(x.managerText, everyone);
      if (m === "many") { problems.push({ row: x.row, text: `${x.name}: manager “${x.managerText}” matches more than one person. Use their email.` }); return; }
      if (!m) { problems.push({ row: x.row, text: `${x.name}: manager “${x.managerText}” is not in GARUD or in this file.` }); return; }
      if (m.email === x.email) { problems.push({ row: x.row, text: `${x.name} cannot report to themselves.` }); return; }
      ok.push(Object.assign(x, { manager: m.id, managerName: m.name }));
    });
    // Order so each new manager is added before the people who report to them; a loop, or a manager whose row had a problem, stops a row.
    const out = [], placed = new Set(); let left = ok.slice(), moved = true;
    while (left.length && moved) { moved = false;
      left = left.filter((x) => { if (!x.manager || !String(x.manager).startsWith("new:") || placed.has(x.manager)) { out.push(x); placed.add("new:" + x.email); moved = true; return false; } return true; }); }
    left.forEach((x) => problems.push({ row: x.row, text: `${x.name}: their manager's row was not added (a problem in that row, or a loop in who reports to whom).` }));
    problems.sort((a, b) => a.row - b.row);
    return { people: out, problems, skipped };
  }
  function teamTemplate(opts) {
    const T = opts.TRACKS;
    return {
      team: [["Name", "Email", "Department", "Designation", "Role", "Reports to", "Access", "Joined on"],
        ["Meera Nair", "meera@yourcompany.com", "SEO", "SEO Head", T.lead, "", "Leadership", "01/04/2024"],
        ["Rohan Mehta", "rohan@yourcompany.com", "Accounts", "Team Lead", T.lead, "Meera Nair", "Manager", "15/06/2024"],
        ["Priya Nair", "priya@yourcompany.com", "Content", "Content Writer", T.execution, "Rohan Mehta", "Employee", "10/01/2025"]],
      help: [["Column", "What to write"], ["Name, Email", "Required. The work email they sign in to GARUD with."], ["Role", Object.values(T).join(", ") + ". Blank: " + T.execution + "."],
        ["Reports to", "A name or email: someone already in GARUD, or a row in this file."], ["Access", "Employee, Manager or Leadership. Blank: Employee. HR access is given by hand."],
        ["Joined on", "Optional. A date like 15/06/2024."], [], ["People already in GARUD are skipped, not changed. Edit them in People."]],
    };
  }

  root.SheetImport = { toDay, toNum, table, datesIn, quarterCode, findPerson, goalsFromSheet, goalTemplate, teamFromSheet, teamTemplate, MAX_ROWS };
})(typeof window !== "undefined" ? window : globalThis);
