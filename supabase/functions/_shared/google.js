// Reading a person's own Search Console, with their permission.
//
// The team does not own most of the client properties they work on; an owner granted them access.
// Only an owner can add a service account to a property, so a service account would reach almost
// none of them. What does reach them is the person's own Google account, so the tool asks each
// person once and then reads as them. Nobody's token is ever shown to anyone else.
const AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";
const SCOPES = "https://www.googleapis.com/auth/webmasters.readonly openid email";

const str = (v, n) => String(v == null ? "" : v).slice(0, n);
const fail = (m) => ({ status: 400, body: { error: m } });

// Where Google sends the person back. Taken from the request, so the same code works on any deployment.
export const redirectUri = (origin) => `${String(origin || "").replace(/\/+$/, "")}/api/google-callback`;

// Step one: the address to send the person to. They see Google's own screen and choose their account.
// What this deployment is actually set up with. Neither value is a secret: both travel in the address
// bar on every sign-in, and they are the two that Google refuses a connection over. Shown so the
// person can compare them with Google Cloud instead of guessing.
export function googleConfig(body, cfg) {
  return { status: 200, body: { clientId: cfg.clientId || "", hasSecret: Boolean(cfg.clientSecret), redirectUri: redirectUri(body?.origin) } };
}

export function googleStart(body, cfg) {
  if (!cfg.clientId) return fail("Google is not set up: add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel, then redeploy.");
  if (!/\.apps\.googleusercontent\.com$/i.test(cfg.clientId) || /[\s=]/.test(cfg.clientId))
    return fail(`GOOGLE_CLIENT_ID in Vercel is not a Google client ID. It holds: ${cfg.clientId}. It must be the whole line from Google Cloud and nothing else, ending in .apps.googleusercontent.com. Paste it again and redeploy.`);
  if (!cfg.clientSecret) return fail("Google is half set up: GOOGLE_CLIENT_SECRET is missing in Vercel. Add it and redeploy.");
  const state = str(body?.state, 120);
  if (state.length < 16) return fail("Missing state.");
  const q = new URLSearchParams({
    client_id: cfg.clientId, redirect_uri: redirectUri(body?.origin), response_type: "code", scope: SCOPES,
    access_type: "offline", prompt: "consent", include_granted_scopes: "true", state,
  });
  return { status: 200, body: { url: `${AUTH}?${q}` } };
}

async function exchange(form, cfg) {
  const r = await fetch(TOKEN, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(Object.assign({ client_id: cfg.clientId, client_secret: cfg.clientSecret }, form)) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error_description || d.error || `Google refused the request (${r.status}).`);
  return d;
}

// The email on the account, read out of the id token Google returns. Only to show who is connected.
function emailOf(idToken) {
  try { const p = String(idToken).split(".")[1]; if (!p) return "";
    const j = JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/")));
    return str(j.email, 120); } catch { return ""; }
}

// Step two: turn the one-time code into a refresh token the tool can keep using.
export async function googleFinish(body, cfg) {
  if (!cfg.clientId || !cfg.clientSecret) return fail("Google is not set up in this deployment.");
  const code = str(body?.code, 2000);
  if (!code) return fail("Missing code.");
  try {
    const d = await exchange({ code, grant_type: "authorization_code", redirect_uri: redirectUri(body?.origin) }, cfg);
    if (!d.refresh_token) return fail("Google did not send a lasting permission. Disconnect the app at myaccount.google.com/permissions and connect again.");
    return { status: 200, body: { refresh_token: d.refresh_token, email: emailOf(d.id_token) } };
  } catch (e) { return fail(e.message); }
}

const access = (refresh, cfg) => exchange({ refresh_token: refresh, grant_type: "refresh_token" }, cfg).then((d) => d.access_token);

// Every property this person can open, so the tool only offers what they really have.
export async function googleSites(body, cfg) {
  const refresh = str(body?.refresh_token, 4000);
  if (!refresh) return fail("Not connected to Google.");
  try {
    const token = await access(refresh, cfg);
    const r = await fetch("https://www.googleapis.com/webmasters/v3/sites", { headers: { Authorization: `Bearer ${token}` } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return fail(d.error?.message || `Search Console refused the request (${r.status}).`);
    return { status: 200, body: { sites: (d.siteEntry || []).map((x) => ({ url: str(x.siteUrl, 200), level: str(x.permissionLevel, 40) })).slice(0, 200) } };
  } catch (e) { return fail(e.message); }
}

// The figures themselves, for one site and one span of days. Totals only: the tool is checking a
// report's numbers, not building one.
export async function googleStats(body, cfg) {
  const refresh = str(body?.refresh_token, 4000), site = str(body?.site, 300);
  const start = str(body?.start, 10), end = str(body?.end, 10);
  if (!refresh) return fail("Not connected to Google.");
  if (!site || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return fail("Give a site and two dates as YYYY-MM-DD.");
  const brand = Array.isArray(body?.brand) ? body.brand.map((w) => str(w, 60)).filter(Boolean).slice(0, 6) : [];
  const ask = async (token, filters) => {
    const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`,
      { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(Object.assign({ startDate: start, endDate: end, type: "web", dataState: "final" }, filters)) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error?.message || `Search Console refused the request (${r.status}).`);
    const row = (d.rows || [])[0] || {};
    return { clicks: Number(row.clicks) || 0, impressions: Number(row.impressions) || 0,
      ctr: row.ctr == null ? null : Number(row.ctr), position: row.position == null ? null : Number(row.position) };
  };
  try {
    const token = await access(refresh, cfg);
    const out = { site, start, end, overall: await ask(token, {}) };
    // Branded and non-branded, the way the team splits them, so the two halves can be checked against the whole.
    if (brand.length) {
      // Search Console takes only "and" groups, so the brand terms go in one case-insensitive pattern.
      const re = "(?i)(" + brand.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")";
      const g = (op) => ({ dimensionFilterGroups: [{ filters: [{ dimension: "query", operator: op, expression: re }] }] });
      out.branded = await ask(token, g("includingRegex"));
      out.nonBranded = await ask(token, g("excludingRegex"));
    }
    return { status: 200, body: out };
  } catch (e) { return fail(e.message); }
}

// Clicks by page for two periods, for the SEO pulse: which pages carry a drop. Top 50 pages of each period.
export async function googlePages(body, cfg) {
  const refresh = str(body?.refresh_token, 4000), site = str(body?.site, 300);
  const spans = Array.isArray(body?.spans) ? body.spans.slice(0, 2) : [];
  if (!refresh) return fail("Not connected to Google.");
  if (!site || spans.length !== 2 || !spans.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x?.start) && /^\d{4}-\d{2}-\d{2}$/.test(x?.end))) return fail("Give a site and two periods as YYYY-MM-DD.");
  try {
    const token = await access(refresh, cfg), out = [];
    for (const sp of spans) {
      const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`,
        { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ startDate: sp.start, endDate: sp.end, type: "web", dimensions: ["page"], rowLimit: 50 }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error?.message || `Search Console refused the request (${r.status}).`);
      out.push(Object.fromEntries((d.rows || []).map((x) => [x.keys[0], Number(x.clicks) || 0])));
    }
    const [now, before] = out, keys = [...new Set([...Object.keys(now), ...Object.keys(before)])];
    const pages = keys.map((u) => ({ page: u.replace(/^https?:\/\/[^/]+/, "") || "/", now: now[u] || 0, before: before[u] || 0 }))
      .sort((a, b) => (a.now - a.before) - (b.now - b.before)).slice(0, 25);
    return { status: 200, body: { site, pages } };
  } catch (e) { return fail(e.message); }
}

// Month on month, for the MoM analysis: totals (overall, branded, non-branded), pages, queries, and pages and
// queries with branded searches taken out, for two months. Fourteen Search Console calls in all.
export async function googleMom(body, cfg) {
  const refresh = str(body?.refresh_token, 4000), site = str(body?.site, 300);
  const months = Array.isArray(body?.months) ? body.months.slice(0, 2) : [];
  const terms = Array.isArray(body?.brand) ? body.brand.map((w) => str(w, 60)).filter(Boolean).slice(0, 12) : [];
  if (!refresh) return fail("Not connected to Google.");
  if (!site || months.length !== 2 || !months.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x?.start) && /^\d{4}-\d{2}-\d{2}$/.test(x?.end))) return fail("Give a site and two months as YYYY-MM-DD.");
  const re = terms.length ? "(?i)(" + terms.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")" : "";
  const filter = (op) => (re ? { dimensionFilterGroups: [{ filters: [{ dimension: "query", operator: op, expression: re }] }] } : {});
  try {
    const token = await access(refresh, cfg);
    const q = async (sp, extra) => {
      const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`,
        { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify(Object.assign({ startDate: sp.start, endDate: sp.end, type: "web", dataState: "final" }, extra)) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error?.message || `Search Console refused the request (${r.status}).`);
      return d.rows || [];
    };
    const total = (rows) => { const x = rows[0] || {}; return { clicks: Number(x.clicks) || 0, impressions: Number(x.impressions) || 0, ctr: Number(x.ctr) || 0, position: Number(x.position) || 0 }; };
    const list = (rows) => rows.map((x) => ({ key: x.keys[0], clicks: Number(x.clicks) || 0, impressions: Number(x.impressions) || 0, ctr: Number(x.ctr) || 0, position: Number(x.position) || 0 }));
    const one = async (sp) => {
      const [o, b, n, pg, qu, nbp, nbq] = await Promise.all([q(sp, {}), re ? q(sp, filter("includingRegex")) : Promise.resolve([]), re ? q(sp, filter("excludingRegex")) : q(sp, {}),
        q(sp, { dimensions: ["page"], rowLimit: 1000 }), q(sp, { dimensions: ["query"], rowLimit: 1000 }),
        q(sp, Object.assign({ dimensions: ["page"], rowLimit: 1000 }, filter("excludingRegex"))), q(sp, Object.assign({ dimensions: ["query"], rowLimit: 1000 }, filter("excludingRegex")))]);
      return { overall: total(o), branded: total(b), nonBranded: total(n), pages: list(pg), queries: list(qu), nbPages: list(nbp), nbQueries: list(nbq) };
    };
    const [a, b] = [await one(months[0]), await one(months[1])];
    return { status: 200, body: { site, months, totals: { overall: [a.overall, b.overall], branded: [a.branded, b.branded], nonBranded: [a.nonBranded, b.nonBranded] },
      pages: [a.pages, b.pages], queries: [a.queries, b.queries], nbPages: [a.nbPages, b.nbPages], nbQueries: [a.nbQueries, b.nbQueries] } };
  } catch (e) { return fail(e.message); }
}

// The full audit pull. Periods are given by the browser (cur and prev: two 90-day spans; months: the last three full
// months; trend: 16 months by day). About seventeen Search Console calls, in parallel, plus the sitemaps list.
export async function googleAudit(body, cfg) {
  const refresh = str(body?.refresh_token, 4000), site = str(body?.site, 300), p = body?.periods || {};
  const day = (x) => x && /^\d{4}-\d{2}-\d{2}$/.test(x.start) && /^\d{4}-\d{2}-\d{2}$/.test(x.end);
  const months = Array.isArray(p.months) ? p.months.slice(0, 3) : [];
  if (!refresh) return fail("Not connected to Google.");
  if (!site || !day(p.cur) || !day(p.prev) || !day(p.trend) || months.length !== 3 || !months.every(day)) return fail("Give a site and the audit periods as YYYY-MM-DD.");
  const terms = Array.isArray(body?.brand) ? body.brand.map((w) => str(w, 60)).filter(Boolean).slice(0, 12) : [];
  const re = terms.length ? "(?i)(" + terms.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")" : "";
  const only = (op) => (re ? { dimensionFilterGroups: [{ filters: [{ dimension: "query", operator: op, expression: re }] }] } : {});
  try {
    const token = await access(refresh, cfg), base = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}`;
    const q = async (sp, extra) => {
      const r = await fetch(`${base}/searchAnalytics/query`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(Object.assign({ startDate: sp.start, endDate: sp.end, type: "web" }, extra)) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error?.message || `Search Console refused the request (${r.status}).`);
      return (d.rows || []).map((x) => ({ keys: x.keys || [], clicks: Number(x.clicks) || 0, impressions: Number(x.impressions) || 0, ctr: Number(x.ctr) || 0, position: Number(x.position) || 0 }));
    };
    const sitemaps = async () => { const r = await fetch(`${base}/sitemaps`, { headers: { Authorization: `Bearer ${token}` } }); const d = await r.json().catch(() => ({}));
      return r.ok ? (d.sitemap || []).map((s) => ({ path: s.path, lastSubmitted: s.lastSubmitted || "", lastDownloaded: s.lastDownloaded || "", isPending: Boolean(s.isPending), isIndex: Boolean(s.isSitemapsIndex),
        warnings: Number(s.warnings) || 0, errors: Number(s.errors) || 0, submitted: (s.contents || []).reduce((t, c) => t + (Number(c.submitted) || 0), 0) })) : null; };
    const [trend, brandTrend, devCur, devPrev, country, appearance, pagesCur, pagesPrev, queriesCur, queriesPrev, queryPage, m1, m2, m3, maps] = await Promise.all([
      q(p.trend, { dimensions: ["date"], rowLimit: 600 }), re ? q(p.trend, Object.assign({ dimensions: ["date"], rowLimit: 600 }, only("includingRegex"))) : Promise.resolve([]),
      q(p.cur, { dimensions: ["device"] }), q(p.prev, { dimensions: ["device"] }), q(p.cur, { dimensions: ["country"], rowLimit: 15 }), q(p.cur, { dimensions: ["searchAppearance"], rowLimit: 20 }).catch(() => []),
      q(p.cur, { dimensions: ["page"], rowLimit: 5000 }), q(p.prev, { dimensions: ["page"], rowLimit: 5000 }),
      q(p.cur, { dimensions: ["query"], rowLimit: 5000 }), q(p.prev, { dimensions: ["query"], rowLimit: 5000 }),
      q(p.cur, { dimensions: ["query", "page"], rowLimit: 15000 }),
      q(months[0], { dimensions: ["page"], rowLimit: 2000 }), q(months[1], { dimensions: ["page"], rowLimit: 2000 }), q(months[2], { dimensions: ["page"], rowLimit: 2000 }),
      sitemaps().catch(() => null)]);
    return { status: 200, body: { site, periods: p, terms, trend, brandTrend, devCur, devPrev, country, appearance, pagesCur, pagesPrev, queriesCur, queriesPrev, queryPage, months: [m1, m2, m3], sitemaps: maps } };
  } catch (e) { return fail(e.message); }
}

// URL Inspection for up to 10 pages: index verdict, coverage, canonical, last crawl, rich results.
export async function googleInspect(body, cfg) {
  const refresh = str(body?.refresh_token, 4000), site = str(body?.site, 300);
  const urls = (Array.isArray(body?.urls) ? body.urls : []).map((u) => str(u, 600)).filter((u) => /^https?:\/\//.test(u)).slice(0, 10);
  if (!refresh) return fail("Not connected to Google.");
  if (!site || !urls.length) return fail("Give a site and the pages to inspect.");
  try {
    const token = await access(refresh, cfg);
    const one = async (u) => {
      const r = await fetch("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ inspectionUrl: u, siteUrl: site, languageCode: "en" }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return { url: u, error: d.error?.message || `Refused (${r.status})` };
      const x = d.inspectionResult || {}, ix = x.indexStatusResult || {}, rr = x.richResultsResult || {};
      return { url: u, verdict: ix.verdict || "", coverage: ix.coverageState || "", robots: ix.robotsTxtState || "", indexing: ix.indexingState || "", fetch: ix.pageFetchState || "",
        googleCanonical: ix.googleCanonical || "", userCanonical: ix.userCanonical || "", lastCrawl: ix.lastCrawlTime || "", crawledAs: ix.crawledAs || "",
        rich: rr.verdict || "", richIssues: (rr.detectedItems || []).flatMap((it) => (it.items || []).flatMap((i) => (i.issues || []).map((s) => `${it.richResultType}: ${s.issueMessage}`))).slice(0, 6) };
    };
    const out = []; for (let i = 0; i < urls.length; i += 5) out.push(...await Promise.all(urls.slice(i, i + 5).map(one)));
    return { status: 200, body: { results: out } };
  } catch (e) { return fail(e.message); }
}
