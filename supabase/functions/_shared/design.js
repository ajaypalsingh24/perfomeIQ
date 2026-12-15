// Design and brand check: the AI looks at pictures of the pages, the way a client sees them,
// for what reading the text cannot catch. Plain JavaScript shared by the local server and Vercel.
import { parseJson } from "./gate.js";

const MAX_PAGES = 8, MAX_B64 = 700_000; // per page; eight pages stay well under the host's request limit
const SEVS = new Set(["Major", "Minor", "Verify"]);
const str = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);

const SYSTEM = `You are the last reviewer at an SEO agency before a deliverable goes to the client. You are shown pictures of the pages of one file, exactly as the client will see them.
Look only at what the pictures show and the text cannot: layout, branding and legibility. Do not review the writing, the SEO or the numbers; other checks do that.
Report a problem only when you can see it on a named page. Look for:
- a logo missing from the cover or first page, a stretched, blurred or cut logo, or a competitor's logo
- text cut off at an edge, overflowing its box, or hidden behind another element
- elements overlapping each other or clearly misaligned on the same page
- text too small or too low in contrast to read
- a chart or table with no title, no axis labels, no units or no legend where it needs one
- placeholder images or text ("Lorem ipsum", "Image here", "[Client logo]"), broken image icons
- more than two or three different typefaces, or headings styled differently from page to page
- colours that clash with the brand's own colours, when the brand is named
- an empty or nearly empty page, or a page that is clearly in the wrong order
Severity: "Major" for what a client would notice and question (missing logo, cut text, unreadable chart, placeholder). "Minor" for polish (alignment, one stray font). "Verify" when you cannot tell from the picture.
Reply with JSON only: {"findings":[{"page":<number>,"severity":"Major"|"Minor"|"Verify","problem":"<what is wrong, one sentence, naming where on the page>","fix":"<what to change, one sentence>"}],"summary":"<one sentence on the design overall>"}.
At most 10 findings, most serious first. If nothing is wrong, return an empty list. Never invent a problem to fill the list.`;

// POST design-check { pages: [{page, data}], name, client, facts }
export async function designCheck(body, ask) {
  const b = body || {};
  const pages = (Array.isArray(b.pages) ? b.pages : []).filter((p) => p && typeof p.data === "string" && /^[A-Za-z0-9+/=]+$/.test(p.data) && p.data.length <= MAX_B64).slice(0, MAX_PAGES);
  if (!pages.length) return { status: 400, body: { error: "No page pictures came with the request." } };
  const content = [{ type: "text", text: `File: ${str(b.name, 120) || "Untitled"}\nClient: ${str(b.client, 80) || "not named"}\n${str(b.facts, 1200)}\n\nThe pages follow, each after its page number.` }];
  pages.forEach((p) => { content.push({ type: "text", text: `Page ${Math.max(1, Math.round(Number(p.page)) || 1)}` }); content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: p.data } }); });
  let out;
  try { out = parseJson(await ask(SYSTEM, content, 2500)); }
  catch (e) { return { status: 200, body: { mode: "rules", aiError: e && e.message ? e.message : "The AI did not answer.", findings: [] } }; }
  const seen = new Set(pages.map((p) => Math.round(Number(p.page)) || 1));
  const findings = (Array.isArray(out && out.findings) ? out.findings : []).map((f) => ({
    page: Math.round(Number(f && f.page)) || 0, severity: SEVS.has(f && f.severity) ? f.severity : "Verify",
    problem: str(f && f.problem, 300), fix: str(f && f.fix, 300),
  })).filter((f) => f.problem && seen.has(f.page)).slice(0, 10);
  return { status: 200, body: { mode: "ai", findings, summary: str(out && out.summary, 300), looked: [...seen] } };
}
