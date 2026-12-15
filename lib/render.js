// A real browser for pages that build their content with JavaScript. Node only (Vercel and the local
// server); the Supabase edge functions do without it. Used only after the plain read came back thin.
//
// Where the browser comes from:
//   CHROME_PATH            a Chrome or Chromium already installed on this machine (local use)
//   RENDER_PAGES=on        on a Linux host such as Vercel: @sparticuz/chromium-min downloads a Chromium
//                          built for serverless hosts once per instance, from CHROMIUM_PACK_URL
//                          (default: the matching GitHub release). Off unless it is set.
// If neither is set, renderPage returns null and pages are read as before, plus the data inside them.
//
// Safety: every request the page makes, the first one included, goes through the same host check as
// the plain reader, so a page cannot make the browser call a private or internal address. Pictures,
// video and fonts are not loaded. One instance renders at most two pages at a time.
import { isBlockedHost } from "../supabase/functions/_shared/page.js";

const PACK = process.env.CHROMIUM_PACK_URL || "https://github.com/Sparticuz/chromium/releases/download/v158.0.1/chromium-v158.0.1-pack.x64.tar";
const UA = "Mozilla/5.0 (compatible; ClientKaVakilBot/1.0; deliverable QA) Chrome/158 Safari/537.36";
const MAX_AT_ONCE = 2, TIMEOUT = 15000;
let browserP = null, broken = false, running = 0; const waiting = [];

async function launch() {
  const puppeteer = (await import("puppeteer-core")).default;
  let executablePath = process.env.CHROME_PATH || "", args = ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--no-first-run", "--mute-audio"];
  if (!executablePath) {
    if (process.env.RENDER_PAGES !== "on" || process.platform !== "linux") return null;
    const chromium = (await import("@sparticuz/chromium-min")).default;
    executablePath = await chromium.executablePath(PACK);
    args = chromium.args;
  }
  return puppeteer.launch({ executablePath, args, headless: true, defaultViewport: { width: 1280, height: 900 } });
}

async function browser() {
  if (broken) return null;
  if (!browserP) browserP = launch().catch(() => { broken = true; return null; });
  const b = await browserP;
  if (b && !b.connected) { browserP = null; return browser(); }
  return b;
}

const slot = () => running < MAX_AT_ONCE ? (running++, Promise.resolve()) : new Promise((res) => waiting.push(res));
const free = () => { const next = waiting.shift(); if (next) next(); else running--; };

// allowHost is for tests only; the hosts call renderPage(url) with the normal check.
const enabled = () => Boolean(process.env.CHROME_PATH) || (process.env.RENDER_PAGES === "on" && process.platform === "linux");

export async function renderPage(url, { allowHost = (h) => !isBlockedHost(h), timeout = TIMEOUT } = {}) {
  if (!enabled()) return null; // off: nothing is loaded, nothing is downloaded
  let start; try { start = new URL(url); } catch { return null; }
  if (!/^https?:$/.test(start.protocol) || !allowHost(start.hostname)) return null;
  const b = await browser(); if (!b) return null;
  await slot();
  let page = null;
  try {
    page = await b.newPage();
    await page.setUserAgent(UA);
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      let ok = false;
      try { const u = new URL(req.url()); ok = (/^https?:$/.test(u.protocol) && allowHost(u.hostname)) || u.protocol === "data:"; } catch { ok = false; }
      if (!ok || ["image", "media", "font"].includes(req.resourceType())) req.abort().catch(() => {}); else req.continue().catch(() => {});
    });
    const resp = await page.goto(start.toString(), { waitUntil: "networkidle2", timeout });
    const html = await page.content();
    return { html: html.slice(0, 3_000_000), finalUrl: page.url(), status: resp ? resp.status() : 0 };
  } catch {
    return null;
  } finally {
    if (page) await page.close().catch(() => {});
    free();
  }
}

export async function closeBrowser() { const b = browserP && await browserP; browserP = null; if (b) await b.close().catch(() => {}); }
