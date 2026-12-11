// Handing a file to the next person: who they are, and the mail that moves it along.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
const grab = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); return src.slice(i, j); };
const code = grab("/* ---------- handing the file to the next person", "function signBlock(level){");
const LEVELS = [["L1","Self QC",""],["L2","Technical and data QC",""],["L3","Approval",""]];
const build = (brand, sheet, items, dec) => new Function("brandOf", "S", "LEVELS", "decision", "reportItems", "esc", "fmtD",
  code + "return {whoNext, mailOf, nameOf, handoverMail, handoverHtml, SIGN_NEXT};")(
  () => brand, { sheet, user: { name: "Ajaypal" } }, LEVELS, () => dec || { cleared: true, score: 86 },
  () => items || [], (x) => String(x), (d) => String(d));

const brand = { qc2: "Priya Nair <priya@opositive.io>", qc3: "sahil@opositive.io" };
const sheet = (ap) => ({ client: "MG Motors", name: "Weekly KPIs.xlsx", approvals: ap || {} });

// --- reading a person out of what someone typed
let g = build(brand, sheet());
assert.equal(g.mailOf("Priya Nair <priya@opositive.io>"), "priya@opositive.io");
assert.equal(g.nameOf("Priya Nair <priya@opositive.io>"), "Priya Nair");
assert.equal(g.mailOf("priya@opositive.io"), "priya@opositive.io");
assert.equal(g.nameOf("priya@opositive.io"), "");
assert.equal(g.mailOf("no address here"), "");
assert.equal(g.whoNext("MG Motors", "L1"), "Priya Nair <priya@opositive.io>");
assert.equal(g.whoNext("MG Motors", "L2"), "sahil@opositive.io");
assert.equal(g.whoNext("MG Motors", "L3"), "", "nobody follows the last sign-off");

// --- the mail itself
const m = build(brand, sheet({ L1: { by: "Ajaypal", at: "2026-12-12" } }),
  [{ sev: "Verify", done: false }, { sev: "Minor", done: false }, { sev: "Minor", done: true }]).handoverMail("L1");
assert.equal(m.addr, "priya@opositive.io");
assert.match(m.subject, /^MG Motors: Weekly KPIs\.xlsx is ready for/);
assert.match(m.body, /^Hi Priya Nair,/);
assert.match(m.body, /Score: 86 out of 100\./);
assert.match(m.body, /Still open: 1 verify, 1 minor\./, "only what is still open, by severity");
assert.ok(!/1 minor, 1 minor/.test(m.body), "a finding already done is not counted");
assert.match(m.body, /Clients → MG Motors/);
assert.match(m.body, /— Ajaypal$/);
assert.ok(m.href.startsWith("mailto:priya%40opositive.io?subject="));
assert.ok(m.href.includes("body="));

// --- nothing open reads as nothing open
assert.match(build(brand, sheet({ L1: { by: "A", at: "x" } }), []).handoverMail("L1").body, /Nothing is left open\./);

// --- the button only exists when it is somebody's turn
const html = (ap, b) => build(b || brand, sheet(ap), []).handoverHtml("L1");
assert.equal(html({}), "", "not signed yet, nothing to hand over");
assert.match(html({ L1: { by: "A", at: "x" } }), /Hand it to Priya Nair/);
assert.equal(html({ L1: { by: "A", at: "x" }, L2: { by: "B", at: "y" } }), "", "they already took it");

// --- and it says what is missing rather than failing quietly
assert.match(html({ L1: { by: "A", at: "x" } }, {}), /Nobody is named/);
assert.match(html({ L1: { by: "A", at: "x" } }, { qc2: "Priya Nair" }), /without an email address/);

console.log("Handover tests passed.");
