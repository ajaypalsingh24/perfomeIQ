// Local server for GARUD. No dependencies: needs Node 18 or newer.
//   npm start            -> http://localhost:3000
//   npm run start:demo   -> same, and adds fictional demo data on first run
// Serves the web app, keeps data in data/db.json, handles sign-up and sign-in,
// and runs the same gate logic the Supabase edge functions use.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { callClaude, makeCheck, runGateBatch } from "../supabase/functions/_shared/gate.js";
import { fetchSheet } from "../supabase/functions/_shared/sheet.js";
import { qc, embeddedFacts } from "../supabase/functions/_shared/qc.js";
import { renderPage } from "../lib/render.js";
import { makeShare, shareResponse, shareSecret } from "../supabase/functions/_shared/share.js";
import { notify } from "../supabase/functions/_shared/notify.js";
import { sendReport } from "../supabase/functions/_shared/mail.js";
import { designCheck } from "../supabase/functions/_shared/design.js";
import "../public/people-core.js";
import "../public/lead-core.js";
const PC = globalThis.PeopleCore, LC = globalThis.LeadCore;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WEB = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

// --- .env (optional) ---
try {
  for (const line of fs.readFileSync(path.join(ROOT, ".env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch { /* no .env file */ }
const PORT = Number(process.env.PORT) || 3000;
// Hosts such as Render need the server to listen on every interface. On your own computer it stays private.
const HOST = process.env.HOST || (process.env.RENDER || process.env.RAILWAY_ENVIRONMENT ? "0.0.0.0" : "127.0.0.1");
const DOMAIN = (process.env.ALLOWED_EMAIL_DOMAIN || "").toLowerCase().replace(/^@/, "");
const ask = (system, user, maxTokens) => callClaude({ key: process.env.ANTHROPIC_API_KEY || "", model: process.env.ANTHROPIC_MODEL || "" }, system, user, maxTokens);

// --- data ---
const CORE_CHECKS = [
  ["C1", "Flag matches the live page", "Fail if the live page or the sheet evidence contradicts the flag.", "ai"],
  ["C2", "No live URL with traffic is taken down", "Fail if the recommendation drafts, noindexes, deletes or unpublishes a URL that has sessions.", "rule"],
  ["C3", "Recommendation is in proportion to the issue", "Fail if a smaller fix would solve the flagged issue.", "ai"],
  ["C4", "Evidence is available", "Fail if the live page could not be read and the row has no evidence of its own.", "rule"],
  ["C5", "Recommendation is stated", "Fail if the row has no recommendation.", "rule"],
  ["C6", "Stronger URL is kept when two pages overlap", "When a row flags duplicate or cannibalising pages, fail if the recommendation removes or noindexes the page that ranks higher.", "ai"],
  ["C7", "URL in the deliverable is live", "Fail if the URL does not return a 200 page.", "rule"],
  ["C8", "Recommendation is not already done", "Fail if the live page or the evidence shows that what the recommendation asks for is already in place.", "ai"],
  ["C9", "Recommendation is specific to this page", "Fail if the recommendation is generic and could be pasted onto any page without change.", "ai"],
  ["C10", "No duplicate rows", "Fail if another row has the same URL and the same flag.", "rule"],
  ["C11", "URL is the final address", "Fail if the URL redirects to a different address.", "rule"],
];
const DEMO_RUNS = [
  ["Northwind Finance", "Technical audit", "2026-07-18", 14, 8, { C4: 4, C1: 2 }], ["Hillcrest Stays", "Blog QC sheet, July", "2026-07-24", 20, 9, { C1: 6, C2: 3, C3: 2 }],
  ["Kite Motors", "Model pages audit", "2026-07-30", 12, 9, { C3: 2, C1: 1 }], ["Saffron Foods", "Recipe hub QC", "2026-08-12", 10, 5, { C1: 3, C5: 2 }],
  ["Northwind Finance", "Calculator pages QC", "2026-08-22", 12, 8, { C4: 3, C1: 1 }], ["Kite Motors", "Blog QC sheet, August", "2026-08-27", 14, 11, { C3: 2, C5: 1 }],
  ["Hillcrest Stays", "Blog QC sheet, August", "2026-08-28", 20, 11, { C1: 5, C2: 2, C3: 2 }], ["Northwind Finance", "Blog QC sheet, September", "2026-09-12", 12, 8, { C4: 3, C1: 1 }],
  ["Saffron Foods", "Category page audit", "2026-09-16", 12, 8, { C1: 2, C5: 2 }], ["Kite Motors", "Dealer pages audit", "2026-09-24", 12, 10, { C1: 1, C3: 1 }],
  ["Hillcrest Stays", "Blog QC sheet, September", "2026-09-26", 18, 12, { C1: 4, C3: 2 }], ["Kite Motors", "Blog QC sheet, October", "2026-10-09", 14, 13, { C3: 1 }],
  ["Hillcrest Stays", "Category page audit", "2026-10-14", 22, 15, { C1: 4, C2: 1, C6: 2 }], ["Northwind Finance", "Loan pages QC", "2026-10-17", 15, 12, { C4: 2, C5: 1 }],
  ["Saffron Foods", "Blog QC sheet, October", "2026-10-21", 12, 9, { C1: 2, C5: 1 }], ["Hillcrest Stays", "Blog QC sheet, October", "2026-10-30", 16, 10, { C1: 3, C2: 2, C6: 1 }],
  ["Kite Motors", "Blog QC sheet, November", "2026-11-18", 12, 12, {}], ["Northwind Finance", "Blog QC sheet, November", "2026-11-20", 10, 6, { C4: 4 }],
  ["Hillcrest Stays", "Destination pages audit", "2026-11-21", 18, 13, { C1: 3, C2: 1, C3: 1 }], ["Saffron Foods", "Blog QC sheet, November", "2026-11-25", 14, 12, { C5: 1, C2: 1 }],
];
const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
function freshDb(demo) {
  const db = { users: [], sessions: {}, clients: [], checks: [], runs: [], process_status: [] };
  db.checks = CORE_CHECKS.map(([code, name, how, type]) => ({ id: uid(), code, name, how, type, origin: "Core", active: true, created_at: now() }));
  if (demo) {
    for (const [client, name, run_date, row_count, pass_count, fails] of DEMO_RUNS) {
      let c = db.clients.find((x) => x.name === client);
      if (!c) db.clients.push(c = { id: uid(), name: client, created_at: now() });
      db.runs.push({ id: uid(), client_id: c.id, name, run_date, row_count, pass_count, fails, cleared: true, mode: "ai", results: null, by_name: "Demo data", created_at: now() });
    }
  }
  return db;
}
let db;
try { db = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); }
catch { db = freshDb(process.argv.includes("--demo")); }
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DB_FILE + ".tmp", JSON.stringify(db));
    fs.renameSync(DB_FILE + ".tmp", DB_FILE);
  }, 50);
}
save();

// --- auth ---
const hash = (password, salt) => crypto.scryptSync(password, salt, 64).toString("hex");
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role });
function userFrom(req) {
  const m = (req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
  const s = m && db.sessions[m[1]];
  if (!s || s.expires < Date.now()) return null;
  return db.users.find((u) => u.id === s.user_id) || null;
}
function startSession(user) {
  const token = crypto.randomBytes(32).toString("hex");
  db.sessions[token] = { user_id: user.id, expires: Date.now() + 14 * 24 * 3600 * 1000 };
  save();
  return { token, user: publicUser(user) };
}
const attempts = new Map(); // ip -> [timestamps]
function tooMany(ip) {
  const t = Date.now(), list = (attempts.get(ip) || []).filter((x) => t - x < 60000);
  list.push(t); attempts.set(ip, list);
  return list.length > 12;
}

// --- tables ---
const TABLES = {
  clients: ["name", "profile", "sources", "onboarded_on", "finance_told_on", "finance_told_by", "account_manager", "finance_email", "payment_terms", "currency", "seeded", "brand"],
  checks: ["code", "name", "how", "type", "origin", "active"],
  runs: ["client_id", "name", "run_date", "row_count", "pass_count", "fails", "cleared", "mode", "results", "by_name"],
  bills: ["client_id", "period", "steps", "note"],
  engagements: ["client_id", "name", "service_type", "billing_cycle", "active", "seeded"],
  deliverables: ["engagement_id", "description", "completed_on", "approval_status", "approved_by", "approved_on", "seeded"],
  invoices: ["client_id", "engagement_id", "deliverable_ids", "number", "amount", "currency", "issue_date", "due_date",
             "stage", "side", "current_owner", "last_action_at", "followups_sent", "note", "seeded"],
  activity: ["invoice_id", "actor", "action", "note", "at", "seeded"],
  ops: ["client_id", "kind", "period", "data", "updated_by", "updated_at"],
};
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

// --- http ---
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".csv": "text/csv; charset=utf-8", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > 2_000_000) { reject(new Error("Body too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}); } catch { reject(new Error("Body must be JSON")); } });
    req.on("error", reject);
  });
}

// Client links are signed. Without SHARE_SECRET in .env, the local version keeps its own random one in data/db.json.
function localShareSecret() {
  const s = shareSecret(process.env); if (process.env.SHARE_SECRET) return s;
  if (!db.share_secret) { db.share_secret = crypto.randomBytes(32).toString("hex"); save(); }
  return "l:" + db.share_secret;
}

async function api(req, res, url) {
  const parts = url.pathname.split("/").filter(Boolean); // ["api", ...]
  const ip = req.socket.remoteAddress || "";
  if (parts[1] === "health") return send(res, 200, { ok: true, ai: Boolean(process.env.ANTHROPIC_API_KEY) });
  if (parts[1] === "config") return send(res, 200, { BACKEND: "local" });

  if (parts[1] === "auth") {
    if (parts[2] === "me" && req.method === "GET") { const u = userFrom(req); return u ? send(res, 200, { user: publicUser(u) }) : send(res, 401, { error: "Not signed in." }); }
    if (req.method !== "POST") return send(res, 405, { error: "POST only" });
    if (parts[2] === "signout") { const m = (req.headers.authorization || "").match(/^Bearer\s+(.+)$/i); if (m) { delete db.sessions[m[1]]; save(); } return send(res, 200, { ok: true }); }
    if (tooMany(ip)) return send(res, 429, { error: "Too many attempts. Wait a minute and try again." });
    const b = await readBody(req);
    const email = String(b.email || "").trim().toLowerCase(), password = String(b.password || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: "Enter a valid email address." });
    if (parts[2] === "signup") {
      const name = String(b.name || "").trim().slice(0, 80), role = String(b.role || "").trim().slice(0, 80);
      if (!name) return send(res, 400, { error: "Enter your name." });
      if (password.length < 8) return send(res, 400, { error: "Use a password of at least 8 characters." });
      if (DOMAIN && !email.endsWith("@" + DOMAIN)) return send(res, 403, { error: `Sign-up is limited to ${DOMAIN} email addresses.` });
      if (db.users.some((u) => u.email === email)) return send(res, 409, { error: "An account with this email already exists. Sign in instead." });
      const salt = crypto.randomBytes(16).toString("hex");
      const user = { id: uid(), email, name, role, salt, hash: hash(password, salt), created_at: now() };
      db.users.push(user);
      return send(res, 200, startSession(user));
    }
    if (parts[2] === "signin") {
      const user = db.users.find((u) => u.email === email);
      const ok = user && crypto.timingSafeEqual(Buffer.from(hash(password, user.salt), "hex"), Buffer.from(user.hash, "hex"));
      return ok ? send(res, 200, startSession(user)) : send(res, 401, { error: "Email or password is not correct." });
    }
    return send(res, 404, { error: "Unknown auth route" });
  }

  const user = userFrom(req);
  // Google's reply carries no sign-in, so this one route is open. It reads and writes nothing:
  // it hands the one-time code to the app page, which is signed in and finishes the exchange.
  if (parts[0] === "api" && parts[1] === "google-callback") {
    const q = new URL(req.url, "http://x").searchParams;
    const out = q.get("error") ? new URLSearchParams({ error: q.get("error") })
      : new URLSearchParams({ code: q.get("code") || "", state: q.get("state") || "" });
    res.writeHead(302, { Location: `/app#google?${out}`, "Cache-Control": "no-store" });
    return res.end();
  }

  if (parts[1] === "share" && req.method === "GET") {
    const out = await shareResponse(url.searchParams.get("t") || "", localShareSecret());
    res.writeHead(out.status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" });
    return res.end(out.html);
  }

  if (!user) return send(res, 401, { error: "Sign in first." });

  if (parts[1] === "fn" && req.method === "POST") {
    const b = await readBody(req);
    const out = parts[2] === "run-gate" ? await runGateBatch(b, ask, { embedded: embeddedFacts, render: renderPage }) : parts[2] === "make-check" ? await makeCheck(b, ask) : parts[2] === "fetch-sheet" ? await fetchSheet(b) : parts[2] === "qc" ? await qc(b, ask, { render: renderPage }) : parts[2] === "make-share" ? await makeShare(b, localShareSecret()) : parts[2] === "notify" ? await notify(b) : parts[2] === "send-report" ? await sendReport(b, process.env) : parts[2] === "design-check" ? await designCheck(b, ask) : { status: 404, body: { error: "Unknown function" } };
    return send(res, out.status, out.body);
  }

  if (parts[1] === "db") {
    const table = parts[2];
    if (table === "process_status") {
      if (req.method === "GET") return send(res, 200, db.process_status);
      if (req.method === "PUT") {
        const b = await readBody(req);
        if (!["Open", "Fix agreed", "Fixed"].includes(b.status) || !b.client_id || !b.check_code) return send(res, 400, { error: "Bad status row" });
        let row = db.process_status.find((p) => p.client_id === b.client_id && p.check_code === b.check_code);
        if (!row) db.process_status.push(row = { client_id: b.client_id, check_code: String(b.check_code) });
        row.status = b.status; row.updated_at = now(); save();
        return send(res, 200, row);
      }
      return send(res, 405, { error: "Method not allowed" });
    }
    if (table === "google_tokens") {
      db.google_tokens = db.google_tokens || [];
      const mine = () => db.google_tokens.filter((r) => r.user_id === user.id);
      if (req.method === "GET") return send(res, 200, mine());
      if (req.method === "PUT") { const b = await readBody(req);
        if (!b.refresh_token) return send(res, 400, { error: "No token" });
        let row = db.google_tokens.find((r) => r.user_id === user.id);
        if (!row) db.google_tokens.push(row = { user_id: user.id });
        row.refresh_token = String(b.refresh_token); row.email = String(b.email || ""); row.updated_at = now(); save();
        return send(res, 200, row); }
      if (req.method === "POST" && parts[3] === "remove") {
        db.google_tokens = db.google_tokens.filter((r) => r.user_id !== user.id); save();
        return send(res, 200, { ok: true }); }
      return send(res, 405, { error: "Method not allowed" });
    }
    // People and performance records: the same access rules as supabase/migrations/2026-12-17-people.sql.
    if (table === "people" || table === "perf_entries" || table === "perf_settings" || table === "lead_entries") {
      db.people = db.people || []; db.perf_entries = db.perf_entries || []; db.perf_settings = db.perf_settings || [];
      const today = now().slice(0, 10);
      const me = db.people.find((p) => p.email === String(user.email || "").toLowerCase() && PC.current(p, today) && (!p.user_id || p.user_id === user.id)) || null, ac = PC.access(me, db.people, today);
      if (me && !me.user_id) { me.user_id = user.id; save(); }   // the first sign-in claims the record, as garud_claim() does
      if (table === "lead_entries") {
        db.lead_entries = db.lead_entries || []; const la = LC.access(me, db.people, today);
        if (req.method === "GET") return send(res, 200, db.lead_entries.filter((e) => la.sees(e, db.lead_entries)));
        if (req.method === "POST" && !parts[3]) { const b = pick(await readBody(req), ["kind", "quarter", "plan_id", "leader_id", "person_id", "data"]);
          if (!/^\d{4}-Q[1-4]$/.test(String(b.quarter || "")) || !db.people.some((p) => p.id === b.person_id)) return send(res, 400, { error: "Unknown quarter or person." });
          const id = uid(); let row;
          try { row = la.stamp(Object.assign({ id, plan_id: b.kind === "plan" ? id : b.plan_id, data: b.data && typeof b.data === "object" ? b.data : {} }, b, { id, plan_id: b.kind === "plan" ? id : b.plan_id }), db.lead_entries); }
          catch (e) { return send(res, 400, { error: e.message }); }
          if (!la.canAdd(row)) return send(res, 403, { error: "You cannot add this record." });
          Object.assign(row, { author_id: me.id, author_name: me.name, created_at: now() }); db.lead_entries.push(row); save(); return send(res, 200, row); }
        return send(res, 405, { error: "Leadership records are permanent." });
      }
      if (table === "perf_settings") {
        if (req.method === "GET") return send(res, 200, db.perf_settings);
        if (req.method === "PUT") { if (!ac.canEditSettings) return send(res, 403, { error: "Only HR can change performance settings." });
          const b = await readBody(req); let row = db.perf_settings.find((r) => r.id === "org"); if (!row) db.perf_settings.push(row = { id: "org" });
          row.data = b.data && typeof b.data === "object" ? b.data : {}; row.updated_by = me.name; row.updated_at = now(); save(); return send(res, 200, row); }
        return send(res, 405, { error: "Method not allowed" });
      }
      if (table === "people") {
        // An employee gets their manager's name only, never the rest of the manager's record.
        if (req.method === "GET") { const out = db.people.filter((p) => ac.seesPerson(p)); const m = me && me.manager_id && !out.some((p) => p.id === me.manager_id) && db.people.find((p) => p.id === me.manager_id);
          return send(res, 200, m ? out.concat([{ id: m.id, name: m.name, stub: true }]) : out); }
        const FIELDS = ["name", "email", "aliases", "department", "designation", "track", "manager_id", "access", "joined_on", "left_on", "leave", "active"];
        const clean = (b, row) => { const o = pick(b, FIELDS);
          if (o.email !== undefined) o.email = String(o.email).trim().toLowerCase();
          if (o.name !== undefined) o.name = String(o.name).trim().slice(0, 120);
          const x = Object.assign({}, row || {}, o);
          if (!x.name) throw new Error("Enter the person's name.");
          if (!/^[^\s@]+@[^\s@]+$/.test(x.email || "")) throw new Error("Enter a valid email address.");
          if (db.people.some((p) => p.email === x.email && (!row || p.id !== row.id))) throw new Error("Someone with this email is already in the list.");
          if (x.track && !["execution", "am", "lead"].includes(x.track)) throw new Error("Unknown track.");
          if (x.access && !["employee", "manager", "leadership", "hr"].includes(x.access)) throw new Error("Unknown access level.");
          if (x.manager_id && (x.manager_id === (row && row.id) || !db.people.some((p) => p.id === x.manager_id))) throw new Error("Pick a manager from the list.");
          if (row && x.manager_id) { let cur = x.manager_id, n = 0; while (cur && n++ < 200) { if (cur === row.id) throw new Error("That would make a loop in who reports to whom."); cur = (db.people.find((p) => p.id === cur) || {}).manager_id; } }
          return o; };
        const bootstrap = !db.people.length; // the first person in an empty list may add themselves as HR
        if (req.method === "POST" && !parts[3]) { const b = await readBody(req);
          if (!ac.canEditPeople && !(bootstrap && String(b.email || "").toLowerCase() === String(user.email).toLowerCase())) return send(res, 403, { error: "Only HR can add people." });
          try { const o = clean(b); const row = Object.assign({ id: uid(), aliases: [], department: "", designation: "", track: "execution", manager_id: null, access: "employee", joined_on: null, left_on: null, leave: [], active: true }, o, { updated_by: me ? me.name : user.name, created_at: now(), updated_at: now() });
            db.people.push(row); (db.people_log = db.people_log || []).push({ person_id: row.id, changed_by: row.updated_by, at: now(), before: null, after: Object.assign({}, row) }); save(); return send(res, 200, row); } catch (e) { return send(res, 400, { error: e.message }); } }
        if (req.method === "PATCH" && parts[3]) { if (!ac.canEditPeople) return send(res, 403, { error: "Only HR can change people." });
          const row = db.people.find((p) => p.id === parts[3]); if (!row) return send(res, 404, { error: "Not found" });
          try { const before = Object.assign({}, row); Object.assign(row, clean(await readBody(req), row), { updated_by: me.name, updated_at: now() });
            (db.people_log = db.people_log || []).push({ person_id: row.id, changed_by: me.name, at: now(), before, after: Object.assign({}, row) }); save(); return send(res, 200, row); } catch (e) { return send(res, 400, { error: e.message }); } }
        return send(res, 405, { error: "People are never deleted. Mark them as left instead." });
      }
      if (req.method === "GET") return send(res, 200, db.perf_entries.filter((e) => ac.seesEntry(e)));
      if (req.method === "POST" && !parts[3]) { const b = pick(await readBody(req), ["person_id", "kind", "period", "data", "employee_can_see"]);
        if (!PC.KINDS[b.kind] || !db.people.some((p) => p.id === b.person_id)) return send(res, 400, { error: "Unknown person or record type." });
        if (!ac.canAdd(b)) return send(res, 403, { error: "You cannot add this record for this person." });
        const st = ac.stamp({ kind: b.kind, data: b.data && typeof b.data === "object" ? b.data : {}, employee_can_see: b.employee_can_see !== false });
        const row = { id: uid(), person_id: b.person_id, kind: b.kind, period: String(b.period || ""), data: st.data, employee_can_see: st.employee_can_see, author_id: me.id, author_name: me.name, created_at: now() };
        db.perf_entries.push(row); save(); return send(res, 200, row); }
      return send(res, 405, { error: "Performance records are permanent. Add a correction instead." });
    }
    if (!TABLES[table]) return send(res, 404, { error: "Unknown table" });
    if (!Array.isArray(db[table])) db[table] = [];
    if (req.method === "GET" && table === "runs" && parts[3]) {
      const row = db.runs.find((r) => r.id === parts[3]);
      return row ? send(res, 200, row) : send(res, 404, { error: "Not found" });
    }
    if (req.method === "GET") {
      const rows = table === "runs" ? db.runs.map(({ results, ...r }) => r) : db[table]; // results are large; not needed for lists
      return send(res, 200, rows);
    }
    if (req.method === "POST" && !parts[3]) {
      const b = pick(await readBody(req), TABLES[table]);
      if (table === "clients") { b.name = String(b.name || "").trim(); if (!b.name) return send(res, 400, { error: "Client name is required." }); const ex = db.clients.find((c) => c.name === b.name); if (ex) return send(res, 200, ex); }
      if (table === "checks" && db.checks.some((c) => c.code === b.code)) return send(res, 409, { error: "A check with this code already exists." });
      if (table === "runs" && !db.clients.some((c) => c.id === b.client_id)) return send(res, 400, { error: "Unknown client." });
      const row = { id: uid(), ...b, created_by: user.id, created_at: now() };
      db[table].push(row); save();
      return send(res, 200, row);
    }
    if (req.method === "POST" && parts[3] === "remove") {
      const where = await readBody(req), keys = Object.keys(where || {});
      if (!keys.length) return send(res, 400, { error: "Say which rows to remove." });
      const before = db[table].length;
      db[table] = db[table].filter((r) => !keys.every((k) => String(r[k]) === String(where[k]))); save();
      return send(res, 200, { removed: before - db[table].length });
    }
    if (req.method === "PATCH" && parts[3]) {
      const row = db[table].find((r) => r.id === parts[3]);
      if (!row) return send(res, 404, { error: "Not found" });
      Object.assign(row, pick(await readBody(req), TABLES[table])); save();
      return send(res, 200, row);
    }
    return send(res, 405, { error: "Method not allowed" });
  }
  return send(res, 404, { error: "Unknown route" });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (url.pathname.startsWith("/s/")) { url.searchParams.set("t", url.pathname.slice(3)); url.pathname = "/api/share"; }
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith("/")) rel += "index.html";
    if (!path.extname(rel)) rel += ".html";   // clean URLs, as on Vercel: /app, /product
    const file = path.normalize(path.join(WEB, rel));
    if (!file.startsWith(WEB + path.sep)) { res.writeHead(403); return res.end("Forbidden"); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
      res.end(buf);
    });
  } catch (e) {
    if (!res.headersSent) send(res, 500, { error: (e && e.message) || "Server error" });
  }
}).listen(PORT, HOST, () => {
  console.log(`GARUD is running at http://localhost:${PORT}`);
  console.log(process.env.ANTHROPIC_API_KEY ? "AI checks: on" : "AI checks: off (set ANTHROPIC_API_KEY in .env to turn them on). Rule checks and live page reading still work.");
});
