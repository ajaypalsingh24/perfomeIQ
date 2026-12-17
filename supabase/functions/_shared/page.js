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
  if (code === "C10") return Number(row.dup) > 0 ? `Same URL and flag as row ${Number(row.dup)}.` : "";
  if (code === "C11") return f && f.ok && f.startUrl && sameAddress(f.startUrl, f.finalUrl) === false ? `The URL redirects to ${f.finalUrl}. List the final address.` : "";
  return null;
}

// http to https, www and a trailing slash are not treated as a redirect worth reporting.
function sameAddress(a, b) {
  const norm = (u) => { const x = new URL(u); return x.hostname.replace(/^www\./, "") + x.pathname.replace(/\/+$/, "") + x.search; };
  try { return norm(a) === norm(b); } catch { return null; }
}

// Checks the flag against facts read from the live page, with no AI involved.
// Returns { ok: true, note } when the page confirms the flag, { ok: false, note } when the page
// contradicts it, and null when this kind of flag cannot be settled from the page alone.
// It only answers when the page gives a clear fact, so a null is common and expected.
export function factCheck(flagText, page) {
  if (!page || page.thin) return null;
  const f = String(flagText || "").toLowerCase();
  const missing = /\b(missing|no|not present|absent|lacks?|without|not found|doesn'?t have|does not have)\b/.test(f);
  const q = (s) => `"${String(s).slice(0, 90)}"`;
  if (/meta desc/.test(f) && missing) {
    return page.metaDescription ? { ok: false, note: `The live page has a meta description: ${q(page.metaDescription)}.` } : { ok: true, note: "The live page has no meta description." };
  }
  if (/\bh1\b/.test(f) && /multiple|more than one|duplicate|two|\b2\b/.test(f)) {
    return page.h1.length > 1 ? { ok: true, note: "The live page has more than one H1." } : { ok: false, note: page.h1.length ? `The live page has one H1: ${q(page.h1[0])}.` : "The live page has no H1 at all." };
  }
  if (/\bh1\b/.test(f) && missing) {
    return page.h1.length ? { ok: false, note: `The live page has an H1: ${q(page.h1[0])}.` } : { ok: true, note: "The live page has no H1." };
  }
  if (/canonical/.test(f) && missing) {
    return page.canonical ? { ok: false, note: `The live page has a canonical tag: ${q(page.canonical)}.` } : { ok: true, note: "The live page has no canonical tag." };
  }
  const yr = f.match(/\b(20\d\d)\b/);
  if (yr && /title/.test(f) && /outdated|old|previous|last year|wrong year|update|stale/.test(f) && page.title) {
    return page.title.includes(yr[1]) ? { ok: true, note: `The live title still says ${yr[1]}: ${q(page.title)}.` } : { ok: false, note: `The live title does not say ${yr[1]}. It is ${q(page.title)}.` };
  }
  if (/\btitle\b/.test(f) && missing && !/alt|sub-?title|year/.test(f)) {
    return page.title ? { ok: false, note: `The live page has a title: ${q(page.title)}.` } : { ok: true, note: "The live page has no title tag." };
  }
  const wc = f.match(/(?:under|below|less than|fewer than|<)\s*(\d{2,5})\s*words/);
  if (wc) {
    // The count covers the whole page, menus and footer included, so only a wide gap is treated as a contradiction.
    const n = Number(wc[1]);
    if (page.words < n) return { ok: true, note: `The whole live page has about ${page.words} words.` };
    if (page.words >= n * 2) return { ok: false, note: `The live page has about ${page.words} words (menus and footer included), far more than ${n}.` };
    return null;
  }
  if (/\balt\b/.test(f) && /image|img/.test(f) && missing) {
    if (!page.images) return null;
    return page.imagesWithoutAlt ? { ok: true, note: `${page.imagesWithoutAlt} of ${page.images} images on the live page have no alt text.` } : { ok: false, note: `All ${page.images} images on the live page have alt text.` };
  }
  if (/\bfaqs?\b/.test(f) && missing) {
    const hit = [...page.h2, ...page.h3].find((h) => /\bfaqs?\b|frequently asked/i.test(h));
    return hit ? { ok: false, note: `The live page has a heading ${q(hit)}.` } : null; // FAQs can exist without a heading, so absence proves nothing
  }
  if (/noindex/.test(f) && /\b(is|has|tagged|set|marked|found|present)\b/.test(f) && !/should|recommend|add\b/.test(f)) {
    return /noindex/i.test(page.robots) ? { ok: true, note: `The live page is noindexed (robots: ${page.robots}).` } : { ok: false, note: `The live page is not noindexed${page.robots ? ` (robots: ${page.robots})` : ""}.` };
  }
  if (/\b(404|page not found|dead page|page is down|url is broken|broken page)\b/.test(f) && !/image|img|links? on|internal link|backlink|outbound/.test(f)) {
    return { ok: false, note: "The URL loads normally (HTTP 200)." };
  }
  return null;
}

// The links on a backlink page: whether it still links to the client, with which anchor and rel, where on the page
// the link sits, and how many other websites the page links out to. html is the page as fetched; scripts are ignored.
// targets: the client pages the sheet says this page links to; clientHost: the client's site (from the targets if not given).
const ZONES = [["comment", /comment|reply|respond|discuss/i], ["author bio", /author|\bbio\b|byline|about-the-author/i], ["profile", /profile|user-?info|member/i],
  ["footer", /footer|site-?info|colophon/i], ["sidebar", /sidebar|widget|aside/i], ["navigation", /\bnav\b|menu|breadcrumb/i]];
function zoneAt(html, at) {
  // The open tags around the link: each <tag ...> before it that has not been closed again.
  const before = html.slice(Math.max(0, at - 20000), at), open = [];
  const re = /<\/?([a-z][a-z0-9-]*)\b([^>]*)>/gi; let m;
  while ((m = re.exec(before))) {
    const name = m[1].toLowerCase(); if (/^(br|img|hr|input|meta|link|source|wbr|a|span|b|i|strong|em|p)$/.test(name)) continue;
    if (m[0][1] === "/") { const k = open.map((o) => o.name).lastIndexOf(name); if (k >= 0) open.splice(k); }
    else if (!/\/>$/.test(m[0])) open.push({ name, attr: m[2] || "" });
  }
  for (let i = open.length - 1; i >= 0; i--) {
    const o = open[i];
    if (o.name === "footer") return "footer";
    if (o.name === "aside") return "sidebar";
    if (o.name === "nav") return "navigation";
    const hint = (o.attr.match(/\b(?:class|id|role)\s*=\s*["']([^"']+)["']/gi) || []).join(" ");
    if (o.name === "article" || o.name === "main" || /\b(entry-content|post-content|article-body|article-content|post-body)\b/i.test(hint)) return "content";
    const z = ZONES.find(([, r]) => r.test(hint)); if (z) return z[0];
  }
  return "content";
}
export function linkFacts(html, pageUrl, targets = [], clientHost = "") {
  const norm = (u) => { try { const x = new URL(u); return (x.hostname.replace(/^www\./, "") + x.pathname.replace(/\/+$/, "")).toLowerCase(); } catch { return ""; } };
  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
  let host = hostOf(pageUrl);
  const want = new Set(targets.map(norm).filter(Boolean)), client = (clientHost || hostOf(targets[0] || "")).replace(/^www\./, "").toLowerCase();
  const body = html.replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, (x) => " ".repeat(x.length));
  const ext = new Set(), matches = [], clientLinks = []; let externalLinks = 0;
  const re = /<a\b([^>]*?)href\s*=\s*["']([^"']+)["']([^>]*)>([\s\S]*?)<\/a>/gi; let m;
  while ((m = re.exec(body))) {
    let u; try { u = new URL(decode(m[2]), pageUrl); } catch { continue; }
    if (!/^https?:$/.test(u.protocol)) continue;
    const h = u.hostname.replace(/^www\./, "").toLowerCase(); if (!h || h === host) continue;
    externalLinks++; ext.add(h);
    const isClient = client && (h === client || h.endsWith("." + client));
    if (!isClient) continue;
    const a = attrs("<a " + m[1] + " " + m[3] + ">"), link = { href: u.href.slice(0, 300), text: clean(m[4]).slice(0, 160), rel: String(a.rel || "").toLowerCase().slice(0, 60), zone: zoneAt(body, m.index) };
    if (clientLinks.length < 10) clientLinks.push(link);
    if (want.has(norm(u.href)) && matches.length < 5) matches.push(link);
  }
  if (client) ext.delete(client);
  return { matches, clientLinks, externalDomains: ext.size, externalLinks };
}
