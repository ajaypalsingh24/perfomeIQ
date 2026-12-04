// Fetch a Google Sheets or Google Drive file that is shared by link ("Anyone with the link").
// Plain JavaScript shared by the local Node server, the Vercel functions and the Supabase edge functions.
// No Google sign-in is involved, so a file that is not shared by link cannot be read.

const UA = "ClientKaVakilBot/1.0 (deliverable QA)";
const MAX_BYTES = 5_000_000;
export const ID = /^[A-Za-z0-9_-]{20,}$/;
const allowedHost = (h) => h === "docs.google.com" || h === "drive.google.com" || h === "drive.usercontent.google.com" || h.endsWith(".googleusercontent.com");

const NOT_SHARED = "Google would not hand over this file because it is not shared by link. In Google, open Share, set General access to \"Anyone with the link\" as Viewer, then try again. Or upload the file instead.";

// Turns a link a person copied from the browser into the address Google serves the file from.
export function sheetSource(raw, format) {
  let u;
  try { u = new URL(String(raw ?? "").trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  if (u.hostname === "docs.google.com") {
    const m = u.pathname.match(/^\/spreadsheets\/d\/([^/]+)/);
    if (!m || !ID.test(m[1])) return null;
    const gid = (u.hash.match(/gid=(\d+)/) || u.search.match(/gid=(\d+)/) || [])[1];
    return { kind: "sheet", id: m[1], url: `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=${format === "xlsx" ? "xlsx" : "csv"}${gid ? `&gid=${gid}` : ""}` };
  }
  if (u.hostname === "drive.google.com") {
    const id = (u.pathname.match(/^\/file\/d\/([^/]+)/) || [])[1] || u.searchParams.get("id") || "";
    if (!ID.test(id)) return null;
    return { kind: "file", id, url: `https://drive.google.com/uc?export=download&id=${id}` };
  }
  return null;
}

function toBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// Downloads one file from Google, following only redirects that stay on Google's own hosts.
// Returns { ok: true, bytes, contentType } or { ok: false, status, error }.
// html: true is for exports that are web pages by design (a Google Doc exported as HTML).
export async function googleGet(start, { html = false } = {}) {
  let url = start;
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
        if (!loc) return { ok: false, status: 502, error: "Google sent a redirect with no address." };
        const next = new URL(loc, url);
        if (next.hostname === "accounts.google.com") return { ok: false, status: 403, error: NOT_SHARED };
        if (next.protocol !== "https:" || !allowedHost(next.hostname)) return { ok: false, status: 502, error: "Google sent the download somewhere unexpected, so it was not followed." };
        url = next.toString();
        continue;
      }
      if (r.status === 401 || r.status === 403) { try { await r.body?.cancel(); } catch { /* ignore */ } return { ok: false, status: 403, error: NOT_SHARED }; }
      if (r.status === 404) { try { await r.body?.cancel(); } catch { /* ignore */ } return { ok: false, status: 404, error: "Google could not find that file. Check the link." }; }
      if (!r.ok) { try { await r.body?.cancel(); } catch { /* ignore */ } return { ok: false, status: 502, error: `Google returned an error (${r.status}). Try again in a minute.` }; }
      const contentType = r.headers.get("content-type") ?? "";
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (bytes.length > MAX_BYTES) return { ok: false, status: 413, error: "That file is larger than 5 MB. Upload a smaller export." };
      // A web page instead of a file means a sign-in wall or a warning page.
      if (!html && /text\/html/i.test(contentType)) return { ok: false, status: 403, error: NOT_SHARED };
      return { ok: true, bytes, contentType };
    }
    return { ok: false, status: 502, error: "Google redirected too many times." };
  } catch (e) {
    return { ok: false, status: 502, error: e && e.name === "AbortError" ? "Google took too long to answer. Try again." : "Could not reach Google: " + ((e && e.message) || "unknown error") };
  }
}

// body: { url, format? }. Returns { status, body } ready to send as JSON.
// On success body is { base64, contentType, kind }; the browser parses the file.
// format "xlsx" asks Google Sheets for an Excel copy, which keeps the links behind linked text and chips.
export async function fetchSheet(body) {
  const src = sheetSource(body?.url, body?.format);
  if (!src) return { status: 400, body: { error: "That is not a Google Sheets or Google Drive file link. Copy the link from the browser's address bar while the sheet is open." } };
  const g = await googleGet(src.url);
  if (!g.ok) return { status: g.status, body: { error: g.error } };
  return { status: 200, body: { base64: toBase64(g.bytes), contentType: g.contentType, kind: src.kind } };
}
