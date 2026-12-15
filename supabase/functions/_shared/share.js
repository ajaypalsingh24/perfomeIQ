// "Quality passed" links: a read-only page a client can open without signing in.
// Nothing is stored. The summary travels inside the link itself and is signed with a server-side
// secret (HMAC-SHA-256), so the page can only show a summary that this tool produced, unchanged.
// A link stops working after 90 days, or for every link at once if the secret changes.
// Plain JavaScript with Web Crypto, shared by the local Node server, Vercel and Supabase.

const DAYS = 90;
const enc = new TextEncoder();
const b64u = (bytes) => { let s = ""; bytes.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64u = (s) => { const t = atob(String(s).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(t, (c) => c.charCodeAt(0)); };
const str = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
const int = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 ? Math.min(n, 100000) : 0; };

// The secret: SHARE_SECRET when it is set, otherwise one derived from the Anthropic key, which is already
// a server-only value. Returns "" when neither exists, and links are then not offered.
export function shareSecret(env) {
  if (env.SHARE_SECRET) return "s:" + env.SHARE_SECRET;
  if (env.ANTHROPIC_API_KEY) return "a:" + env.ANTHROPIC_API_KEY;
  return "";
}

async function sign(secret, data) {
  const key = await crypto.subtle.importKey("raw", enc.encode("performiq-share-v1|" + secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data))));
}
const same = (a, b) => { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };

// Only these fields, cut to size, go into a link. Whatever else a caller sends is dropped.
export function cleanSummary(b) {
  const counts = b.counts || {};
  return {
    v: 1,
    client: str(b.client, 80), file: str(b.file, 120), kind: str(b.kind, 140), date: str(b.date, 10), by: str(b.by, 60),
    state: b.state === "approved" ? "approved" : "ready",
    score: b.score == null ? null : Math.max(0, Math.min(100, int(b.score))),
    fixed: int(b.fixed), minor: int(counts.Minor),
    checks: (Array.isArray(b.checks) ? b.checks : []).map((c) => str(c, 70)).filter(Boolean).slice(0, 24),
    signs: (Array.isArray(b.signs) ? b.signs : []).slice(0, 3).map((s) => ({ step: str(s && s.step, 40), by: str(s && s.by, 60), at: str(s && s.at, 10) })).filter((s) => s.step),
    agency: str(b.agency, 60),
    exp: Date.now() + DAYS * 86400000,
  };
}

// POST make-share. Signed in only. A link is made only for a file with nothing serious left open.
export async function makeShare(body, secret) {
  if (!secret) return { status: 400, body: { error: "Client links need a server secret. Set SHARE_SECRET (or ANTHROPIC_API_KEY) in the server's environment." } };
  const b = body || {};
  if (b.state !== "ready" && b.state !== "approved") return { status: 400, body: { error: "A client link is made only when no critical, major or to-verify point is open." } };
  const s = cleanSummary(b);
  if (!s.client || !s.file) return { status: 400, body: { error: "The report has no client or file name." } };
  const data = b64u(enc.encode(JSON.stringify(s)));
  return { status: 200, body: { token: data + "." + (await sign(secret, data)), expires: new Date(s.exp).toISOString().slice(0, 10) } };
}

// Reads a token back. Returns {ok, summary} or {ok:false, why}.
export async function readShare(token, secret) {
  const m = String(token || "").match(/^([A-Za-z0-9_-]{10,6000})\.([A-Za-z0-9_-]{20,100})$/);
  if (!m || !secret) return { ok: false, why: "bad" };
  if (!same(await sign(secret, m[1]), m[2])) return { ok: false, why: "bad" };
  let s; try { s = JSON.parse(new TextDecoder().decode(unb64u(m[1]))); } catch { return { ok: false, why: "bad" }; }
  if (!s || s.v !== 1) return { ok: false, why: "bad" };
  if (!(s.exp > Date.now())) return { ok: false, why: "expired", summary: s };
  return { ok: true, summary: s };
}

const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtD = (d) => { const t = new Date(String(d) + "T00:00:00Z"); return Number.isNaN(t.getTime()) ? esc(d) : t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); };

// The page the client sees. Self-contained: no script, no outside requests apart from the font.
export function sharePage(r) {
  const s = r.ok ? r.summary : null;
  const head = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>${s ? esc(`Quality check: ${s.file}`) : "Quality check"}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Geist:wght@400..700&display=swap" rel="stylesheet">
<style>
:root{--bg:#f5f6f8;--card:#fff;--ink:#14161d;--muted:#5f6573;--line:#e4e6eb;--good:#0f7a4a;--good-soft:#dff4e8;--mark:#ffe066}
@media (prefers-color-scheme:dark){:root{--bg:#0d0f14;--card:#151821;--ink:#eef0f5;--muted:#9aa1b2;--line:#262b38;--good:#5fd394;--good-soft:#13301f;--mark:rgba(255,224,102,.35)}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 Geist,Inter,system-ui,sans-serif;letter-spacing:-.005em}
main{max-width:720px;margin:0 auto;padding:40px 20px 64px}
.card{background:var(--card);border:1px solid var(--line);border-radius:22px;padding:32px;box-shadow:0 12px 32px -14px rgba(20,22,29,.18)}
.top{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;flex-wrap:wrap}
.seal{display:inline-flex;align-items:center;gap:8px;background:var(--good-soft);color:var(--good);font-weight:600;border-radius:999px;padding:5px 12px 5px 8px;font-size:13.5px}
.seal i{width:18px;height:18px;border-radius:99px;background:var(--good);display:inline-grid;place-items:center}
.seal i::after{content:"";width:8px;height:4px;border-left:2px solid #fff;border-bottom:2px solid #fff;transform:translateY(-1px) rotate(-45deg)}
h1{font-size:clamp(28px,5vw,40px);line-height:1.08;letter-spacing:-.04em;margin:14px 0 6px;font-weight:650}
h1 span{background:linear-gradient(transparent 58%,var(--mark) 58%)}
.meta{color:var(--muted);margin:0}
.score{text-align:center;min-width:96px}.score b{display:block;font-size:44px;letter-spacing:-.05em;line-height:1}.score small{color:var(--muted)}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:26px 0}
.fact{border:1px solid var(--line);border-radius:14px;padding:14px 16px}.fact b{font-size:22px;letter-spacing:-.03em;display:block}.fact span{color:var(--muted);font-size:13px}
h2{font-size:15px;margin:26px 0 10px;font-weight:600}
ul{margin:0;padding:0;list-style:none;display:grid;gap:6px}
li{display:flex;gap:10px;align-items:flex-start}li::before{content:"";flex:none;width:7px;height:7px;border-radius:99px;background:var(--good);margin-top:8px}
.signs li::before{display:none}.signs li{justify-content:space-between;border-bottom:1px solid var(--line);padding:8px 0}.signs li:last-child{border:0}
.signs .who{color:var(--muted);text-align:right}
footer{margin-top:22px;color:var(--muted);font-size:12.5px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
.brand{display:inline-flex;align-items:center;gap:7px;font-weight:600;color:var(--ink)}
.brand i{width:18px;height:18px;border-radius:5px;background:#14161d;display:inline-grid;place-items:center}
.brand i::after{content:"";width:8px;height:4px;border-left:2px solid #ffe066;border-bottom:2px solid #ffe066;transform:translateY(-1px) rotate(-45deg)}
.bad h1{font-size:28px}
</style></head><body><main>`;
  const foot = `</main></body></html>`;
  if (!s || !r.ok) {
    const msg = r.why === "expired" ? "This link has expired. Ask the team that sent it for a new one." : "This link is not valid. It may have been copied only in part. Ask the team that sent it for the link again.";
    return head + `<div class="card bad"><h1>Quality check link</h1><p class="meta">${msg}</p></div>` + foot;
  }
  const approved = s.state === "approved";
  const title = approved ? "Quality check passed" : "Checked, final sign-off in progress";
  const facts = [
    [String(s.checks.length || "—"), s.checks.length === 1 ? "check run" : "checks run"],
    s.fixed ? [String(s.fixed), s.fixed === 1 ? "problem fixed before sending" : "problems fixed before sending"] : null,
    ["0", "critical or major problems open"],
  ].filter(Boolean);
  return head + `<div class="card">
  <div class="top"><div style="flex:1;min-width:260px">
    <span class="seal"><i></i>${approved ? "Approved to send" : "No serious problem open"}</span>
    <h1><span>${esc(title)}</span></h1>
    <p class="meta">${esc(s.file)} for ${esc(s.client)}${s.kind ? ` · ${esc(s.kind)}` : ""}</p>
    <p class="meta">Checked ${fmtD(s.date)}${s.by ? ` by ${esc(s.by)}` : ""}${s.agency ? ` at ${esc(s.agency)}` : ""}</p>
  </div>${s.score != null ? `<div class="score"><b>${s.score}</b><small>QC score</small></div>` : ""}</div>
  <div class="facts">${facts.map((f) => `<div class="fact"><b>${esc(f[0])}</b><span>${esc(f[1])}</span></div>`).join("")}</div>
  ${s.minor ? `<p class="meta">${s.minor === 1 ? "One minor note was left as it is." : `${s.minor} minor notes were left as they are.`} Minor notes do not change the content or the data.</p>` : ""}
  ${s.checks.length ? `<h2>What was checked</h2><ul>${s.checks.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}
  ${s.signs.length ? `<h2>Sign-offs</h2><ul class="signs">${s.signs.map((g) => `<li><span>${esc(g.step)}</span><span class="who">${g.by ? `${esc(g.by)}${g.at ? `, ${fmtD(g.at)}` : ""}` : "Not signed yet"}</span></li>`).join("")}</ul>` : ""}
</div>
<footer><span class="brand"><i></i>Checked with PerformIQ</span><span>This summary is signed by the tool and cannot be edited. Link valid until ${fmtD(new Date(s.exp).toISOString().slice(0, 10))}.</span></footer>` + foot;
}

// GET handler shared by every host: ?t=token -> the HTML page.
export async function shareResponse(token, secret) {
  const r = await readShare(token, secret);
  return { status: r.ok ? 200 : r.why === "expired" ? 410 : 404, html: sharePage(r) };
}
