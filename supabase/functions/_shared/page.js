// Reading a live page and running the rule checks.
// Plain JavaScript with no runtime-specific code: the Supabase edge functions (Deno)
// and the local Node server both import this file.

export function isBlockedHost(host) {
  const h = host.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (h.includes(":") || h.startsWith("[")) return true; // raw IPv6
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const p = h.split(".").map(Number);
    return p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) || p[0] >= 224;
  }
  return false;
}

export function resolveUrl(raw, baseUrl) {
  const s = (raw || "").trim();
  if (!s) return null;
  try {
    const u = /^https?:\/\//i.test(s) ? new URL(s) : baseUrl ? new URL(s, baseUrl) : null;
    if (!u || (u.protocol !== "http:" && u.protocol !== "https:") || isBlockedHost(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

const decode = (s) =>
  s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const clean = (s) => decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

function attrs(tag) {
  const out = {};
  const re = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  let m;
  while ((m = re.exec(tag))) out[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? "");
  return out;
}

export function extractPage(html, url) {
  const title = clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  let metaDescription = "", robots = "", canonical = "";
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const a = attrs(tag), n = (a.name || a.property || "").toLowerCase();
    if (n === "description" && !metaDescription) metaDescription = a.content ?? "";
    if (n === "robots" && !robots) robots = a.content ?? "";
  }
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const a = attrs(tag);
    if ((a.rel || "").toLowerCase() === "canonical" && !canonical) canonical = a.href ?? "";
  }
  // Drop scripts and styles first, so markup inside them is not read as page content.
  const body = html.replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ");
  const headings = [];
  const hre = /<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let m;
  while ((m = hre.exec(body)) && headings.length < 60) {
    const t = clean(m[2]);
    if (t) headings.push({ level: Number(m[1]), text: t.slice(0, 140) });
  }
  const words = clean(body).split(" ").filter(Boolean).length;
  let host = "";
  try { host = new URL(url).hostname; } catch { /* keep empty */ }
  const internal = new Set();
  let linkCount = 0;
  const lre = /<a\b[^>]*?href\s*=\s*["']([^"'#]+)["']/gi;
  while ((m = lre.exec(body))) {
    try {
      const u = new URL(decode(m[1]), url);
      if (u.hostname === host) { linkCount++; internal.add(u.pathname); }
    } catch { /* skip bad href */ }
  }
  const imgs = body.match(/<img\b[^>]*>/gi) ?? [];
  const imgsNoAlt = imgs.filter((t) => !/\balt\s*=\s*["'][^"']+["']/i.test(t)).length;
  return {
    title, metaDescription: metaDescription.slice(0, 320), robots, canonical,
    h1: headings.filter((h) => h.level === 1).map((h) => h.text).slice(0, 3),
    h2: headings.filter((h) => h.level === 2).map((h) => h.text).slice(0, 25),
    h3: headings.filter((h) => h.level === 3).map((h) => h.text).slice(0, 20),
    words, internalLinkCount: linkCount, internalLinks: [...internal].slice(0, 15),
    images: imgs.length, imagesWithoutAlt: imgsNoAlt,
    thin: words < 80 && headings.length === 0, // likely rendered with JavaScript, or blocked
  };
}


const TAKEDOWN = /draft|noindex|delete|unpublish|take down|remove the (post|page|url)/i;

// Returns "" for a pass, a note for a fail, or null when the check cannot run.
export function runRule(code, row, f) {
  if (code === "C2") return TAKEDOWN.test(row.rec) && Number(row.sessions) > 0 ? `About ${Number(row.sessions).toLocaleString("en-IN")} sessions a month at risk if this is applied.` : "";
  if (code === "C4") return (f && f.ok && f.page && !f.page.thin) || row.snap ? "" : "The live page could not be read and the row has no evidence of its own.";
  if (code === "C5") return row.rec ? "" : "No recommendation on this row.";
  if (code === "C7") return !f ? "" : f.ok ? "" : `The URL did not return a page: ${f.note}`;
  return null;
}
