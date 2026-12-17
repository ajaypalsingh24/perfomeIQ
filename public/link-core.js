// GARUD Shield: the backlinks QC. Pure rules on a backlink sheet (and on facts read from the live pages),
// so the same sheet always gives the same findings. app.js finds the table, reads the pages and shows the results.
// Codes K1 to K9 match the backlinks checklist:
//   K1 anchor text over-use        K2 duplicate backlinks        K3 link placement
//   K4 too many external links     K5 target URL                 K6 broken or removed link
//   K7 date                        K8 anchor and target match    K9 cell colour against status
(function (root) {
  "use strict";

  /* ---------- reading the table ---------- */
  const COLS = {
    page: /referring|source (url|page|link)|backlink (url|link)|live (url|link)|link url|posted (url|link|on url)|placement (url|link)|url of (the )?(site|page|post)|website (url|link)|published (url|link)|article (url|link)|^backlinks?$|^(url|link|links)$|^live$/i,
    target: /target|destination|landing|client (url|page)|linked (to|page)|page linked|money page|^to (url|page)|url linked|pointing/i,
    anchor: /anchor/i,
    place: /placement|link type|type of link|link position|position|location|where|link place|source type|platform/i,
    date: /date|created|posted on|live on|built on|^on$|^when$/i,
    status: /status|^live\??$|^state$|link status/i,
  };
  const NOT_PAGE = /target|destination|landing|anchor|client|screenshot|ss\b|proof|domain authority|\bda\b|\bdr\b/i;
  // The header row: the first of the top rows that names a referring page and an anchor or a target.
  function findTable(aoa) {
    const rows = aoa || [];
    for (let h = 0; h < Math.min(10, rows.length); h++) {
      const head = (rows[h] || []).map((c) => String(c == null ? "" : c).trim());
      const pick = (re, not) => head.findIndex((x) => x && re.test(x) && !(not && not.test(x)));
      const c = { page: pick(COLS.page, NOT_PAGE), target: pick(COLS.target), anchor: pick(COLS.anchor), place: pick(COLS.place, /url|link$/i), date: pick(COLS.date), status: pick(COLS.status) };
      if (c.page >= 0 && (c.anchor >= 0 || c.target >= 0)) return { hi: h, head, c };
    }
    return null;
  }
  const isBacklinkSheet = (aoa) => Boolean(findTable(aoa));

  /* ---------- small helpers ---------- */
  const cell = (r, i) => (i < 0 || !r ? "" : String(r[i] == null ? "" : r[i]).replace(/\s+/g, " ").trim());
  const urlIn = (v) => (String(v || "").match(/https?:\/\/[^\s"'<>]+/i) || [""])[0].replace(/[),.;]+$/, "");
  function normUrl(u) {
    try { const x = new URL(u); return (x.hostname.replace(/^www\./, "") + x.pathname.replace(/\/+$/, "")).toLowerCase(); } catch { return String(u || "").toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[?#].*$/, "").replace(/\/+$/, ""); }
  }
  function domainOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; }
  }
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const rowList = (ns) => (ns.length === 1 ? `row ${ns[0]}` : `rows ${ns.slice(0, 8).join(", ")}${ns.length > 8 ? ` and ${ns.length - 8} more` : ""}`);
  const pct = (a, b) => Math.round((a / Math.max(1, b)) * 100);

  // The rows that hold a backlink, each with its sheet row number (1-based, as the person sees it).
  function rowsOf(aoa, t, firstRow) {
    const start = firstRow == null ? t.hi + 2 : firstRow;
    return (aoa || []).slice(t.hi + 1).map((r, i) => ({ r, n: start + i })).filter((x) => urlIn(cell(x.r, t.c.page)) || cell(x.r, t.c.anchor));
  }

  /* ---------- K1 anchor text ---------- */
  const GENERIC = /^(click here|here|read more|this|website|visit|visit (the )?(site|website)|learn more|source|link|more|this site|this article|view|see more|check (it|this) out)$/i;
  function anchorKind(a, brand, target) {
    const v = a.toLowerCase().replace(/\s+/g, " ").trim();
    if (!v) return "empty";
    if (/^https?:\/\/|^www\.|\.[a-z]{2,}(\/|$)/.test(v)) return "url";
    if (GENERIC.test(v)) return "generic";
    const b = String(brand || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (b.length >= 3 && v.replace(/[^a-z0-9]/g, "").includes(b)) return "brand";
    const d = domainOf(target).split(".")[0]; if (d && d.length >= 3 && v.replace(/[^a-z0-9]/g, "").includes(d)) return "brand";
    return "keyword";
  }
  // One keyword anchor on more than a fifth of the links (at least 3 of them) reads as over-optimised to Google.
  const ANCHOR_SHARE = 0.2, ANCHOR_MIN = 3, KEYWORD_SHARE = 0.6;
  function anchorChecks(rows, t, brand) {
    const F = [], seen = {}, kinds = { keyword: 0, brand: 0, url: 0, generic: 0, empty: 0 };
    rows.forEach((x) => { const a = cell(x.r, t.c.anchor), k = anchorKind(a, brand, urlIn(cell(x.r, t.c.target))); kinds[k]++;
      if (k === "keyword") { const key = a.toLowerCase().replace(/\s+/g, " "); (seen[key] = seen[key] || []).push(x.n); } });
    const n = rows.length;
    Object.entries(seen).filter(([, ns]) => ns.length >= ANCHOR_MIN && ns.length / n > ANCHOR_SHARE).sort((a, b) => b[1].length - a[1].length).forEach(([a, ns]) =>
      F.push({ check: "K1", sev: "Major", where: `${rowList(ns)} · ${t.head[t.c.anchor]}`, rows: ns,
        problem: `The same keyword anchor “${a}” is used on ${ns.length} of ${n} backlinks (${pct(ns.length, n)}%). Google can read this as over-optimised.`,
        fix: "Mix the anchors: brand name, the bare URL and natural phrases. Keep any one keyword anchor under about a fifth of the links." }));
    if (n >= 8 && kinds.keyword / n > KEYWORD_SHARE) F.push({ check: "K1", sev: "Major", where: t.head[t.c.anchor], rows: [],
      problem: `${pct(kinds.keyword, n)}% of anchors are exact keywords and only ${pct(kinds.brand + kinds.url, n)}% are the brand or the URL. A natural link profile is mostly branded.`,
      fix: "Use the brand name or the URL as the anchor on more of the new links." });
    const empty = rows.filter((x) => !cell(x.r, t.c.anchor) && urlIn(cell(x.r, t.c.page))).map((x) => x.n);
    if (empty.length) F.push({ check: "K1", sev: "Minor", where: `${rowList(empty)} · ${t.head[t.c.anchor]}`, rows: empty, problem: `${plural(empty.length, "backlink has", "backlinks have")} no anchor text written in the sheet.`, fix: "Fill in the anchor used on each link." });
    return F;
  }

  /* ---------- K2 duplicates ---------- */
  const SAME_SITE_MAX = 2;
  function duplicateChecks(rows, t) {
    const F = [], pages = {}, sites = {};
    rows.forEach((x) => { const u = urlIn(cell(x.r, t.c.page)); if (!u) return; (pages[normUrl(u)] = pages[normUrl(u)] || []).push(x.n); const d = domainOf(u); if (d) (sites[d] = sites[d] || []).push(x.n); });
    Object.entries(pages).filter(([, ns]) => ns.length > 1).forEach(([p, ns]) => F.push({ check: "K2", sev: "Major", where: `${rowList(ns)} · ${t.head[t.c.page]}`, rows: ns,
      problem: `The same backlink page is listed ${ns.length} times: ${p.slice(0, 90)}.`, fix: "Keep one row for it. Count each live link once." }));
    Object.entries(sites).filter(([d, ns]) => ns.length > SAME_SITE_MAX && !Object.keys(pages).every((p) => !p.startsWith(d))).forEach(([d, ns]) => {
      const distinct = new Set(ns.map((n) => normUrl(urlIn(cell(rows.find((x) => x.n === n).r, t.c.page))))).size; if (distinct <= 1) return;
      F.push({ check: "K2", sev: "Minor", where: `${rowList(ns)} · ${t.head[t.c.page]}`, rows: ns,
        problem: `${ns.length} backlinks come from the same website, ${d}. After the first, links from one site add little.`, fix: "Spread new links across different websites." }); });
    return F;
  }

  /* ---------- K3 placement (sheet side) ---------- */
  const PLACES = [["comment", /comment|reply|forum post|discussion/i], ["profile", /profile|user page|member|account/i], ["footer", /footer|site.?wide|sidebar|widget|blogroll/i], ["author bio", /author|bio\b|byline/i], ["directory", /directory|listing|citation|bookmark/i], ["article", /article|guest post|blog post|editorial|in.?content|contextual|content|post|news|pr\b|press/i]];
  const placeOf = (v) => (PLACES.find(([, re]) => re.test(v)) || ["", null])[0];
  const WEAK = new Set(["comment", "profile", "footer", "directory"]);
  function placementChecks(rows, t) {
    const F = [];
    if (t.c.place < 0) return F;
    const blank = rows.filter((x) => !cell(x.r, t.c.place)).map((x) => x.n);
    if (blank.length) F.push({ check: "K3", sev: "Minor", where: `${rowList(blank)} · ${t.head[t.c.place]}`, rows: blank, problem: `${plural(blank.length, "backlink does", "backlinks do")} not say where the link is placed.`, fix: "Write the placement: article, author bio, comment, profile, footer or directory." });
    const weak = rows.filter((x) => WEAK.has(placeOf(cell(x.r, t.c.place))));
    if (weak.length && weak.length / rows.length >= 0.3) F.push({ check: "K3", sev: "Major", where: `${rowList(weak.map((x) => x.n))} · ${t.head[t.c.place]}`, rows: weak.map((x) => x.n),
      problem: `${weak.length} of ${rows.length} backlinks (${pct(weak.length, rows.length)}%) are comment, profile, footer or directory links. These pass little value and can look spammy.`,
      fix: "Move the effort to links inside articles on relevant sites." });
    return F;
  }

  /* ---------- K5 target (sheet side) ---------- */
  function targetChecks(rows, t, site) {
    const F = []; if (t.c.target < 0) return F;
    const blank = rows.filter((x) => urlIn(cell(x.r, t.c.page)) && !urlIn(cell(x.r, t.c.target))).map((x) => x.n);
    if (blank.length) F.push({ check: "K5", sev: "Major", where: `${rowList(blank)} · ${t.head[t.c.target]}`, rows: blank, problem: `${plural(blank.length, "backlink has", "backlinks have")} no target URL: the sheet does not say which client page it should point to.`, fix: "Add the client page each link points to." });
    const home = domainOf(site);
    if (home) { const off = rows.filter((x) => { const u = urlIn(cell(x.r, t.c.target)); return u && domainOf(u) && domainOf(u) !== home && !domainOf(u).endsWith("." + home); }).map((x) => x.n);
      if (off.length) F.push({ check: "K5", sev: "Critical", where: `${rowList(off)} · ${t.head[t.c.target]}`, rows: off, problem: `${plural(off.length, "target URL is", "target URLs are")} not on the client's website (${home}).`, fix: "Point each link to the right client page." }); }
    return F;
  }

  /* ---------- K7 date ---------- */
  const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec";
  function dateFormat(v) {
    const s = v.trim();
    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(s)) return "YYYY-MM-DD";
    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) return "DD/MM/YYYY";
    if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(s)) return "DD-MM-YYYY";
    if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(s)) return "DD.MM.YYYY";
    if (/^\d{1,2}\/\d{1,2}\/\d{2}$/.test(s)) return "DD/MM/YY";
    if (new RegExp(`^\\d{1,2}(st|nd|rd|th)? (${MONTHS})[a-z]* \\d{4}$`, "i").test(s)) return "D Month YYYY";
    if (new RegExp(`^(${MONTHS})[a-z]* \\d{1,2}(st|nd|rd|th)?,? \\d{4}$`, "i").test(s)) return "Month D, YYYY";
    if (new RegExp(`^\\d{1,2}-(${MONTHS})[a-z]*-\\d{2,4}$`, "i").test(s)) return "D-Mon-YY";
    return "";
  }
  function dateValue(v, fmt) {
    const s = v.trim(); let y, m, d;
    if (fmt === "YYYY-MM-DD") [y, m, d] = s.split("-").map(Number);
    else if (/^DD[/.-]MM[/.-]YYYY$/.test(fmt) || fmt === "DD/MM/YY") { [d, m, y] = s.split(/[/.-]/).map(Number); if (y < 100) y += 2000; }
    else { const t = Date.parse(s.replace(/(\d)(st|nd|rd|th)/i, "$1").replace(/-/g, " ")); if (isNaN(t)) return null; const x = new Date(t); y = x.getFullYear(); m = x.getMonth() + 1; d = x.getDate(); }
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y > 1990)) return null;
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  function dateChecks(rows, t, today) {
    const F = [];
    if (t.c.date < 0) { F.push({ check: "K7", sev: "Major", where: "Column headings", rows: [], problem: "The sheet has no date column, so nobody can tell when each backlink was built.", fix: "Add a date column and fill the day each link went live." }); return F; }
    const col = t.head[t.c.date], blank = [], bad = [], future = [], fmts = {};
    rows.forEach((x) => { const v = cell(x.r, t.c.date); if (!v) { blank.push(x.n); return; } const f = dateFormat(v); if (!f) { bad.push([x.n, v]); return; } (fmts[f] = fmts[f] || []).push(x.n);
      const iso = dateValue(v, f); if (!iso) bad.push([x.n, v]); else if (today && iso > today) future.push([x.n, v]); });
    if (blank.length) F.push({ check: "K7", sev: "Major", where: `${rowList(blank)} · ${col}`, rows: blank, problem: `${plural(blank.length, "backlink has", "backlinks have")} no date.`, fix: "Add the day each link went live." });
    if (bad.length) F.push({ check: "K7", sev: "Major", where: `${rowList(bad.map((b) => b[0]))} · ${col}`, rows: bad.map((b) => b[0]), problem: `${plural(bad.length, "date is", "dates are")} not a real date, such as “${bad[0][1].slice(0, 30)}”.`, fix: "Write each date in the format the rest of the sheet uses." });
    if (future.length) F.push({ check: "K7", sev: "Major", where: `${rowList(future.map((b) => b[0]))} · ${col}`, rows: future.map((b) => b[0]), problem: `${plural(future.length, "date is", "dates are")} in the future, such as “${future[0][1]}”. A built link cannot have a future date.`, fix: "Correct the date, or check the day and month are not swapped." });
    const kinds = Object.entries(fmts).sort((a, b) => b[1].length - a[1].length);
    if (kinds.length > 1) { const odd = kinds.slice(1).flatMap(([, ns]) => ns);
      F.push({ check: "K7", sev: "Minor", where: `${rowList(odd)} · ${col}`, rows: odd, problem: `Dates are written in ${kinds.length} formats: ${kinds.map(([f, ns]) => `${f} (${ns.length})`).join(", ")}.`, fix: `Use one format, ${kinds[0][0]}, in every row.` }); }
    return F;
  }

  /* ---------- K8 anchor and target ---------- */
  const STOP = new Set("the a an and or of for to in on with by at from best top our your how what why is are services service page pages home index html php www com in co org".split(" "));
  const words = (v) => new Set(String(v || "").toLowerCase().replace(/https?:\/\/[^/]+/, "").split(/[^a-z0-9]+/).map((w) => w.replace(/(ies)$/, "y").replace(/s$/, "")).filter((w) => w.length > 2 && !STOP.has(w)));
  function relevanceChecks(rows, t, brand) {
    const F = []; if (t.c.anchor < 0 || t.c.target < 0) return F;
    const off = [];
    rows.forEach((x) => { const a = cell(x.r, t.c.anchor), u = urlIn(cell(x.r, t.c.target)); if (!a || !u || anchorKind(a, brand, u) !== "keyword") return;
      let path = ""; try { path = new URL(u).pathname.replace(/\/+$/, ""); } catch { return; } if (!path || path === "") return; // a keyword anchor to the home page is fine
      const A = words(a), P = words(path); if (!A.size || !P.size) return; if ([...A].some((w) => P.has(w) || [...P].some((p) => p.startsWith(w.slice(0, 5)) || w.startsWith(p.slice(0, 5))))) return;
      off.push({ n: x.n, a, path }); });
    if (off.length) F.push({ check: "K8", sev: "Minor", where: `${rowList(off.map((o) => o.n))} · ${t.head[t.c.anchor]}`, rows: off.map((o) => o.n),
      problem: `${plural(off.length, "anchor does", "anchors do")} not match the page ${off.length === 1 ? "it links" : "they link"} to, such as “${off[0].a.slice(0, 50)}” pointing to ${off[0].path.slice(0, 60)}.`,
      fix: "Use an anchor that describes the target page, or point the link to the page the anchor is about." });
    return F;
  }

  /* ---------- K9 colour against status ---------- */
  // fill: the colour key of a cell (an RGB hex or a theme reference), or "" for no colour.
  const COLOUR_NAMES = [["green", [0, 176, 80]], ["green", [0, 255, 0]], ["green", [183, 225, 205]], ["green", [217, 234, 211]], ["red", [255, 0, 0]], ["red", [244, 199, 195]], ["red", [234, 153, 153]], ["yellow", [255, 255, 0]], ["yellow", [252, 232, 178]], ["yellow", [255, 242, 204]], ["orange", [255, 192, 0]], ["orange", [249, 203, 156]], ["orange", [246, 178, 107]], ["blue", [0, 112, 192]], ["blue", [201, 218, 248]], ["blue", [207, 226, 243]], ["grey", [217, 217, 217]], ["grey", [191, 191, 191]], ["white", [255, 255, 255]]];
  function colourName(key) {
    const m = /^([0-9a-f]{6})$/i.exec(String(key || "").replace(/^ff(?=[0-9a-f]{6}$)/i, "")); if (!m) return key ? "coloured" : "no colour";
    const rgb = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
    return COLOUR_NAMES.reduce((best, [n, c]) => { const d = c.reduce((s, v, i) => s + (v - rgb[i]) ** 2, 0); return d < best[1] ? [n, d] : best; }, ["", Infinity])[0];
  }
  const STATUS_TONE = [["green", /^(live|done|approved|indexed|active|completed?|published|working|success|ok)$/i], ["red", /^(removed|dead|broken|rejected|lost|deleted|not live|failed|declined|404|de-?indexed)$/i], ["yellow", /^(pending|in progress|waiting|submitted|awaiting|under review|follow.?up|scheduled|requested|on hold)$/i]];
  const toneOf = (s) => (STATUS_TONE.find(([, re]) => re.test(s)) || [""])[0];
  // colourOf(row) → the fill key of that row's status cell. The sheet's own habit decides what is right:
  // the colour most rows with the same status carry. With no habit to go on, live green and removed red.
  function colourChecks(rows, t, colourOf) {
    const F = []; if (t.c.status < 0 || !colourOf) return F;
    const by = {}, shown = {}; let any = false;
    rows.forEach((x) => { const raw = cell(x.r, t.c.status), s = raw.toLowerCase(); if (!s) return; shown[s] = shown[s] || raw; const k = colourOf(x) || ""; if (k) any = true; ((by[s] = by[s] || {})[k] = by[s][k] || []).push(x.n); });
    if (!any) return F;
    const odd = [], CLEAR = ["green", "red", "yellow", "orange"];
    const fits = (tone, name) => tone === name || (tone === "yellow" && name === "orange");
    Object.entries(by).forEach(([s, ks]) => { const list = Object.entries(ks).sort((a, b) => b[1].length - a[1].length), total = list.reduce((a, [, ns]) => a + ns.length, 0);
      const [main, mainRows] = list[0], habit = mainRows.length >= 2 && mainRows.length / total >= 0.6, tone = toneOf(s);
      list.forEach(([k, ns], i) => { const name = colourName(k);
        if (habit) { if (i > 0 && name !== colourName(main)) odd.push({ s, ns, name, main: colourName(main), byHabit: true }); }
        else if (tone && k && CLEAR.includes(name) && !fits(tone, name)) odd.push({ s, ns, name, main: "", byHabit: false }); }); });
    odd.forEach((o) => { o.s = shown[o.s] || o.s; }); odd.forEach((o) => F.push({ check: "K9", sev: "Major", where: `${rowList(o.ns)} · ${t.head[t.c.status]}`, rows: o.ns,
      problem: o.byHabit ? `${plural(o.ns.length, "row says", "rows say")} “${o.s}” but ${o.ns.length === 1 ? "is" : "are"} ${o.name === "no colour" ? "not coloured" : `coloured ${o.name}`}; the other “${o.s}” rows are ${o.main}. The status was likely changed without changing the colour.`
        : `${plural(o.ns.length, "row says", "rows say")} “${o.s}” but the cell is ${o.name}, a colour that usually means ${o.name === "green" ? "live" : o.name === "red" ? "removed or rejected" : "pending"}.`,
      fix: "Make the colour match the status, or correct the status." }));
    return F;
  }

  /* ---------- live pages: K3, K4, K5, K6 ---------- */
  // facts: one per row from the server's "backlinks" step:
  //   { n, page, target, ok, status, note, noindex, matches: [{href, text, rel, zone}], clientLinks: [{href, text, rel, zone}], externalDomains }
  const EXTERNAL_MAX = 50;
  function liveChecks(facts, t, brand) {
    const F = [], col = (k) => (t.c[k] >= 0 ? t.head[t.c[k]] : "");
    const say = (check, sev, ns, colName, problem, fix) => F.push({ check, sev, where: `${rowList(ns)}${colName ? ` · ${colName}` : ""}`, rows: ns, problem, fix });
    const gone = facts.filter((f) => !f.ok && (f.status === 404 || f.status === 410 || f.status >= 500));
    gone.forEach((f) => say("K6", "Critical", [f.n], col("page"), `The backlink page does not open (HTTP ${f.status}): ${String(f.page).slice(0, 90)}.`, "Mark the link as removed, and ask the site owner to restore it or replace it."));
    const open = facts.filter((f) => f.ok);
    open.filter((f) => !f.matches.length && !f.clientLinks.length).forEach((f) => say("K6", "Critical", [f.n], col("page"), `The page opens, but there is no link to the client's site on it any more: ${String(f.page).slice(0, 90)}.`, "Mark the link as removed, and ask the site owner to put it back."));
    open.filter((f) => f.target && !f.matches.length && f.clientLinks.length).forEach((f) => say("K5", "Major", [f.n], col("target"), `The link on the page points to ${String(f.clientLinks[0].href).slice(0, 90)}, not to the target in the sheet (${String(f.target).slice(0, 90)}).`, "Ask the site owner to point the link to the right page, or correct the target in the sheet."));
    open.filter((f) => f.noindex).forEach((f) => say("K6", "Major", [f.n], col("page"), "The backlink page is set to noindex, so Google may not count the link.", "Prefer pages that are open to Google; ask the owner to remove noindex if it is a mistake."));
    open.filter((f) => f.externalDomains > EXTERNAL_MAX).forEach((f) => say("K4", "Major", [f.n], col("page"), `The backlink page links out to ${f.externalDomains} different websites. A page that links to that many sites passes little value and can look like a link farm.`, "Prefer pages that link out to a few relevant sites."));
    const link = (f) => f.matches[0] || f.clientLinks[0];
    open.filter((f) => link(f)).forEach((f) => { const l = link(f), z = l.zone || "content", said = placeOf(cell(f.row || [], t.c.place));
      if (t.c.place >= 0 && said && z !== "content" && said === "article") say("K3", "Major", [f.n], col("place"), `The sheet says the link is in an article, but on the page it sits in the ${z}.`, "Correct the placement in the sheet, or ask for the link to be moved into the article.");
      else if (t.c.place < 0 && WEAK.has(z)) say("K3", "Minor", [f.n], "", `The link sits in the ${z} of the page, not inside the article.`, "Links inside the article body carry the most value.");
      const a = cell(f.row || [], t.c.anchor);
      if (a && l.text && words(a).size && ![...words(a)].some((w) => words(l.text).has(w))) say("K8", "Minor", [f.n], col("anchor"), `The anchor on the page is “${String(l.text).slice(0, 60)}”; the sheet says “${a.slice(0, 60)}”.`, "Correct the anchor in the sheet so the report matches the live link.");
      if (/\b(nofollow|sponsored|ugc)\b/i.test(l.rel || "")) say("K3", "Minor", [f.n], col("page"), `The link is marked rel="${l.rel}", so it passes little or no ranking value.`, "Record it as a nofollow link in the sheet, or ask for a followed link where that is fair."); });
    // Many of one kind is one finding with a row list.
    const by = {}; F.forEach((f) => { const k = f.check + "|" + f.sev + "|" + f.problem.replace(/[“"].*$|\(HTTP \d+\).*|: https?:\/\/.*/, "").slice(0, 40); (by[k] = by[k] || []).push(f); });
    return Object.values(by).flatMap((g) => g.length <= 4 ? g : [Object.assign({}, g[0], { where: `${rowList(g.flatMap((f) => f.rows))}${g[0].where.split(" · ")[1] ? ` · ${g[0].where.split(" · ")[1]}` : ""}`, rows: g.flatMap((f) => f.rows), problem: `${g.length} backlinks: ${g[0].problem.replace(/^The /, "the ")}` })]);
  }

  /* ---------- all sheet rules at once ---------- */
  // x: { aoa, firstRow?, brand, site, today, colourOf? } → { table, rows, findings }
  function sheetChecks(x) {
    const t = findTable(x.aoa); if (!t) return { table: null, rows: [], findings: [] };
    const rows = rowsOf(x.aoa, t, x.firstRow);
    if (!rows.length) return { table: t, rows, findings: [] };
    const findings = [].concat(anchorChecks(rows, t, x.brand), duplicateChecks(rows, t), placementChecks(rows, t), targetChecks(rows, t, x.site),
      dateChecks(rows, t, x.today), relevanceChecks(rows, t, x.brand), colourChecks(rows, t, x.colourOf));
    return { table: t, rows, findings };
  }

  // The checklist itself, shown in GARUD Shield and sent to the AI for what needs judgement.
  const CHECKS = [
    ["K1", "Anchor text is not over-used", "Major", "No single keyword anchor is used on too many backlinks. A natural profile mixes the brand name, the bare URL and natural phrases."],
    ["K2", "No backlink is listed twice", "Major", "The same page is not listed twice, and one website does not supply many of the links."],
    ["K3", "Each link's placement is recorded and sensible", "Major", "The sheet says where the link sits: article, author bio, comment, profile, footer or directory. Most links should be inside articles."],
    ["K4", "The linking page does not link to too many unrelated sites", "Major", "A page that links out to many unrelated websites, or reads like a link list, passes little value."],
    ["K5", "The link points to the right client page", "Critical", "The target URL is filled, is on the client's website, and is the page the link on the live page actually points to."],
    ["K6", "Every backlink is still live", "Critical", "The page opens and still carries the link. Removed, broken or noindex pages are marked as such."],
    ["K7", "Every backlink has a correct date", "Major", "Each row has the date the link went live, in one format, and no date is in the future."],
    ["K8", "Anchor text matches the target page", "Minor", "The anchor describes the page it links to, and matches the anchor on the live page."],
    ["K9", "Cell colour matches the status", "Major", "A row's colour agrees with its status. A status changed without changing the colour is flagged."],
  ];
  // What only judgement can decide is left to the AI; the rest is counted by code and must not be repeated by it.
  const RULE_ONLY = new Set(["K1", "K2", "K6", "K7", "K9"]);

  root.LinkCore = { COLS, findTable, isBacklinkSheet, rowsOf, anchorKind, anchorChecks, duplicateChecks, placementChecks, placeOf, targetChecks, dateFormat, dateValue, dateChecks, relevanceChecks, colourName, colourChecks, liveChecks, sheetChecks, normUrl, domainOf, urlIn, CHECKS, RULE_ONLY, EXTERNAL_MAX };
})(typeof window !== "undefined" ? window : globalThis);
