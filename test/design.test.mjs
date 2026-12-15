// Design check: pages go to the AI as pictures; only findings on a page that was shown are kept.
import assert from "node:assert/strict";
import { designCheck } from "../supabase/functions/_shared/design.js";
import { sheetSource } from "../supabase/functions/_shared/sheet.js";

const img = Buffer.from("fake-jpeg").toString("base64");
let seen = null;
const ask = async (system, content) => { seen = content; return JSON.stringify({ findings: [
  { page: 1, severity: "Major", problem: "Logo missing on the cover.", fix: "Add it." },
  { page: 3, severity: "Odd", problem: "Chart has no axis labels.", fix: "Label them." },
  { page: 7, severity: "Major", problem: "A page that was not shown.", fix: "x" },
  { page: 1, severity: "Minor", problem: "", fix: "empty problem is dropped" }], summary: "One logo problem." }); };
let r = await designCheck({ pages: [{ page: 1, data: img }, { page: 3, data: img }], name: "Deck", client: "Hillcrest" }, ask);
assert.equal(r.status, 200); assert.equal(r.body.mode, "ai");
assert.deepEqual(r.body.findings.map((f) => [f.page, f.severity]), [[1, "Major"], [3, "Verify"]]);
assert.equal(seen.filter((c) => c.type === "image").length, 2);
assert.equal(seen[1].text, "Page 1"); assert.equal(seen[2].source.media_type, "image/jpeg");
assert.equal((await designCheck({ pages: [] }, ask)).status, 400);
assert.equal((await designCheck({ pages: [{ page: 1, data: "not base64!" }] }, ask)).status, 400);
r = await designCheck({ pages: [{ page: 1, data: img }] }, async () => { throw new Error("ANTHROPIC_API_KEY is not set"); });
assert.equal(r.body.mode, "rules"); assert.deepEqual(r.body.findings, []);
// Google's own PDF copy of Docs and Slides
assert.match(sheetSource("https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit#slide=id.p", "pdf").url, /presentation\/d\/1AbCdEfGhIjKlMnOpQrStUvWxYz\/export\/pdf$/);
assert.match(sheetSource("https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit", "pdf").url, /document\/d\/1AbCdEfGhIjKlMnOpQrStUvWxYz\/export\?format=pdf$/);
assert.match(sheetSource("https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit").url, /uc\?export=download/);
console.log("Design check tests passed.");
