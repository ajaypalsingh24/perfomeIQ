// Fetch a Google Sheets or Google Drive file that is shared by link ("Anyone with the link").
// Plain JavaScript shared by the local Node server, the Vercel functions and the Supabase edge functions.
// No Google sign-in is involved, so a file that is not shared by link cannot be read.

const UA = "ClientKaVakilBot/1.0 (deliverable QA)";
const MAX_BYTES = 3_300_000; // the reply is sent as text, which makes it a third larger; the host stops at about 4.5 MB
export const ID = /^[A-Za-z0-9_-]{20,}$/;
const allowedHost = (h) => h === "docs.google.com" || h === "drive.google.com" || h === "drive.usercontent.google.com" || h.endsWith(".googleusercontent.com");

// Microsoft: SharePoint and OneDrive for work, and personal OneDrive. Their downloads land on these hosts.
const msHost = (h) => h.endsWith(".sharepoint.com") || h === "onedrive.live.com" || h === "api.onedrive.com" || h === "1drv.ms" || h.endsWith(".files.1drv.com") || h.endsWith(".livefilestore.com") || h.endsWith(".svc.ms")
  || h.endsWith(".microsoftpersonalcontent.com") || h === "my.microsoftpersonalcontent.com" || h.endsWith(".storage.live.com") || h === "d.docs.live.net" || h === "onedrive.com" || h.endsWith(".onedrive.com");
const MS_LOGIN = /^(login\.microsoftonline\.com|login\.live\.com|login\.microsoft\.com)$/;
const NOT_SHARED_MS = "Microsoft would not hand over this file because it needs a sign-in. In SharePoint or OneDrive, open Share, choose \"Anyone with the link can view\", copy that link and try again. If your organisation does not allow anyone-links, download the file and drop it on this page.";
const b64url = (t) => btoa(unescape(encodeURIComponent(t))).replace(/=+$/, "").replace(/\//g, "_").replace(/\+/g, "-");
// A SharePoint or OneDrive sharing link, turned into the address that hands over the file itself.
export function msSource(u) {
  if (u.hostname.endsWith(".sharepoint.com")) {
    if (/^\/(?::f:|sites\/[^/]+\/(?:Shared%20Documents|Shared Documents)\/?$)/i.test(u.pathname)) return { kind: "folder" };
    const d = new URL(u.toString()); d.searchParams.set("download", "1"); return { kind: "file", ms: true, url: d.toString() };
  }
  if (u.hostname === "1drv.ms" || u.hostname === "onedrive.live.com" || u.hostname === "onedrive.com" || u.hostname === "www.onedrive.com") {
    // New personal links (onedrive.live.com/:p:/g/personal/...?redeem=...) carry the original 1drv.ms link, base64, in "redeem".
    let short = "";
    try { const r = u.searchParams.get("redeem"); if (r) { const t = atob(r.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - r.length % 4) % 4)); if (/^https:\/\/1drv\.ms\//.test(t)) short = t; } } catch (e) { /* not base64 */ }
    const share = (link) => `https://api.onedrive.com/v1.0/shares/u!${b64url(link)}/root/content`;
    const direct = (link) => { const d = new URL(link); d.searchParams.set("download", "1"); return d.toString(); };
    const tries = [...new Set([short && share(short), share(u.toString()), short && direct(short), direct(u.toString())].filter(Boolean))];
    return { kind: "file", ms: true, url: tries[0], alt: tries.slice(1) };
  }
  return null;
}

const NOT_SHARED = "Google would not hand over this file because it is not shared by link. In Google, open Share, set General access to \"Anyone with the link\" as Viewer, then try again. Or download the file and drop it on this page.";

// Turns a link a person copied from the browser into the address Google serves the file from.
export function sheetSource(raw, format) {
  let u;
  try { u = new URL(String(raw ?? "").trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const ms = msSource(u); if (ms) return ms;
  if (u.hostname === "docs.google.com") {
    // A Word or PowerPoint file uploaded to Drive and opened in Docs or Slides, or a plain /file/ link.
    const f = u.pathname.match(/^\/(?:document|presentation|file)\/(?:u\/\d+\/)?d\/([^/]+)/);
    // format "pdf": Google's own PDF copy of a Doc or Slides file, used to look at the pages as the client sees them.
    const g = u.pathname.match(/^\/(document|presentation)\/(?:u\/\d+\/)?d\/([^/]+)/);
    if (format === "pdf" && g && ID.test(g[2])) return { kind: "file", id: g[2], url: g[1] === "document" ? `https://docs.google.com/document/d/${g[2]}/export?format=pdf` : `https://docs.google.com/presentation/d/${g[2]}/export/pdf` };
    if (f && ID.test(f[1])) return { kind: "file", id: f[1], url: `https://drive.google.com/uc?export=download&id=${f[1]}` };
    const m = u.pathname.match(/^\/spreadsheets\/(?:u\/\d+\/)?d\/([^/]+)/);
    if (!m || !ID.test(m[1])) return null;
    const gid = (u.hash.match(/gid=(\d+)/) || u.search.match(/gid=(\d+)/) || [])[1];
    const csv = `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${gid ? `&gid=${gid}` : ""}`, xlsx = `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=xlsx`, file = `https://drive.google.com/uc?export=download&id=${m[1]}`;
    // rtpof=true marks an Excel file that was uploaded to Drive and opened in Sheets: take the file itself first.
    const uploaded = u.searchParams.get("rtpof") === "true";
    const order = uploaded ? [file, xlsx, csv] : format === "xlsx" ? [xlsx, file] : [csv, xlsx, file];
    return { kind: "sheet", id: m[1], url: order[0], alt: order.slice(1) };
  }
  if (u.hostname === "drive.google.com") {
    if (/^\/drive\/(u\/\d+\/)?folders\//.test(u.pathname)) return { kind: "folder" };
    const id = (u.pathname.match(/^\/(?:u\/\d+\/)?file\/(?:u\/\d+\/)?d\/([^/]+)/) || [])[1] || u.searchParams.get("id") || "";
    if (!ID.test(id)) return null;
    return { kind: "file", id, url: `https://drive.google.com/uc?export=download&id=${id}` };
  }
  return null;
}

// The name Google gives the download, which is the name the file has in Drive.
export function fileName(disposition) {
  const cd = String(disposition ?? ""), star = cd.match(/filename\*=UTF-8''([^;]+)/i), quoted = cd.match(/filename="([^"]+)"/i);
  let name = quoted ? quoted[1] : "";
  if (star) { try { name = decodeURIComponent(star[1].trim()); } catch { /* keep the plain one */ } }
  return name.replace(/[\u0000-\u001f]/g, "").slice(0, 200);
}

function toBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// Downloads one file from Google, following only redirects that stay on Google's own hosts.
// Returns { ok: true, bytes, contentType } or { ok: false, status, error }.
// html: true is for exports that are web pages by design (a Google Doc exported as HTML).
export async function googleGet(start, { html = false, ms = false } = {}) {
  let url = start;
  const who = ms ? "Microsoft" : "Google", okHost = ms ? msHost : allowedHost, wall = ms ? NOT_SHARED_MS : NOT_SHARED;
  try {
    for (let hop = 0; hop < 6; hop++) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 15000);
      let r;
      try { r = await fetch(url, { redirect: "manual", signal: ctl.signal, headers: { "User-Agent": UA } }); }
      finally { clearTimeout(timer); }
      if (r.status >= 300 && r.status < 400) {
        const loc = r.headers.get("location");
        try { await r.body?.cancel(); } catch { /* ignore */ }
        if (!loc) return { ok: false, status: 502, error: `${who} sent a redirect with no address.` };
        const next = new URL(loc, url);
        if (next.hostname === "accounts.google.com" || MS_LOGIN.test(next.hostname) || /\/_layouts\/15\/(Authenticate|AccessDenied)/i.test(next.pathname)) return { ok: false, status: 403, error: wall };
        if (next.protocol !== "https:" || !okHost(next.hostname)) return { ok: false, status: 502, error: `${who} sent the download somewhere unexpected, so it was not followed.` };
        url = next.toString();
        continue;
      }
      if (r.status === 401 || r.status === 403) { try { await r.body?.cancel(); } catch { /* ignore */ } return { ok: false, status: 403, error: wall }; }
      if (r.status === 404) { try { await r.body?.cancel(); } catch { /* ignore */ } return { ok: false, status: 404, error: `${who} could not find that file. Check the link.` }; }
      if (!r.ok) { try { await r.body?.cancel(); } catch { /* ignore */ } return { ok: false, status: 502, error: `${who} returned an error (${r.status}). Try again in a minute.` }; }
      const contentType = r.headers.get("content-type") ?? "";
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (bytes.length > MAX_BYTES) return { ok: false, status: 413, error: "That file is larger than 3 MB, which is too big to open by link. Download it and drop it on this page instead." };
      // A web page instead of a file means a sign-in wall or a warning page.
      if (!html && /text\/html/i.test(contentType)) return { ok: false, status: 403, error: wall };
      return { ok: true, bytes, contentType, name: fileName(r.headers.get("content-disposition")) };
    }
    return { ok: false, status: 502, error: `${who} redirected too many times.` };
  } catch (e) {
    return { ok: false, status: 502, error: e && e.name === "AbortError" ? `${who} took too long to answer. Try again.` : `Could not reach ${who}: ` + ((e && e.message) || "unknown error") };
  }
}

// body: { url, format? }. Returns { status, body } ready to send as JSON.
// On success body is { base64, contentType, kind }; the browser parses the file.
// format "xlsx" asks Google Sheets for an Excel copy, which keeps the links behind linked text and chips.
export async function fetchSheet(body) {
  const src = sheetSource(body?.url, body?.format);
  if (!src) return { status: 400, body: { error: "That is not a Google Sheets, Google Drive, SharePoint or OneDrive file link. Copy the link from Share, or from the browser's address bar while the file is open." } };
  if (src.kind === "folder") return { status: 400, body: { error: "That link is a folder. Open the file inside it, copy that file's link, and paste it here." } };
  // Try the best address first, then the other ways Google can hand over the same file.
  let g = await googleGet(src.url, { ms: Boolean(src.ms) });
  for (const next of src.alt || []) { if (g.ok || g.status === 413) break; const again = await googleGet(next, { ms: Boolean(src.ms) }); if (again.ok || again.status === 413) g = again; }
  if (!g.ok) return { status: g.status, body: { error: g.error } };
  return { status: 200, body: { base64: toBase64(g.bytes), contentType: g.contentType, kind: src.kind, name: g.name || "" } };
}
