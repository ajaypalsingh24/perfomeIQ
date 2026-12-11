// The standard a client's work is held to: what every deliverable must contain, read literally.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
const grab = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); return src.slice(i, j); };
const code = grab("const wordRe = w =>", "function wordProblems")
  + grab("/* ---------- the standard this client's work is held to", "/* ---------- a number that cannot have moved that far");
const build = (brand) => new Function("brandOf", code + "return {mustProblems, mustList, sheetText};")(() => brand);

const sheet = (rows) => ({ client: "MG Motors", name: "Blog content.xlsx", tabs: [{ name: "Content", aoa: rows }] });
const full = [["Heading", "Body"], ["Quick Answer", "MG Hector starts at 14 lakh."],
  ["Key Takeaways", "Three points"], ["FAQs", "What is the mileage?"]];

// --- a standard nobody wrote down claims nothing
let g = build({});
assert.deepEqual(g.mustProblems(sheet(full)), []);
assert.deepEqual(build({ must: "" }).mustProblems(sheet(full)), []);

// --- everything present, nothing said
g = build({ must: "Quick Answer\nKey Takeaways\nFAQs" });
assert.deepEqual(g.mustProblems(sheet(full)), []);

// --- one missing
let F = build({ must: "Quick Answer\nKey Takeaways\nFAQs\nInternal linking URIs" }).mustProblems(sheet(full));
assert.equal(F.length, 1);
assert.equal(F[0].sev, "Major"); assert.equal(F[0].check, "X10");
assert.match(F[0].problem, /Internal linking URIs/);
assert.match(F[0].problem, /not anywhere in this file/);
assert.match(F[0].fix, /take it off the must-contain list/);

// --- several missing, each named
F = build({ must: "Quick Answer\nSchema\nWord count\nMeta description" }).mustProblems(sheet(full));
assert.deepEqual(F.map(f => f.where), ['“Schema”', '“Word count”', '“Meta description”']);

// --- found wherever it sits, and case does not matter
assert.deepEqual(build({ must: "quick answer" }).mustProblems(sheet(full)), []);
assert.deepEqual(build({ must: "FAQs" }).mustProblems(sheet([["x"], ["Section: FAQs follow below"]])), []);

// --- a fragment is not a match
F = build({ must: "Key Takeaways" }).mustProblems(sheet([["Key Takeaway"]]));
assert.equal(F.length, 1, "the singular is not the plural the standard asked for");

// --- the list is cleaned up the way people type it
g = build({});
assert.deepEqual(g.mustList("- Quick Answer\n* Key Takeaways\n1. FAQs"), ["Quick Answer", "Key Takeaways", "FAQs"]);
assert.deepEqual(g.mustList("Quick Answer; Key Takeaways"), ["Quick Answer", "Key Takeaways"]);
assert.deepEqual(g.mustList("ab"), [], "two letters would fire on everything");
assert.equal(g.mustList(Array.from({ length: 30 }, (_, i) => `Thing number ${i}`).join("\n")).length, 20, "capped");

// --- every shape of file is read, not only tabs
assert.deepEqual(g.sheetText({ src: { type: "table", head: ["A"], body: [["Quick Answer"]] } }).includes("Quick Answer"), true);
assert.deepEqual(g.sheetText({ rows: [{ cells: ["Key Takeaways"] }] }).includes("Key Takeaways"), true);
assert.deepEqual(g.sheetText({ src: { body: "a pasted blog with FAQs in it" } }).includes("FAQs"), true);
assert.deepEqual(build({ must: "Quick Answer" }).mustProblems({ client: "x", name: "f" }), [], "nothing to read, nothing to claim");

console.log("Client standard tests passed.");
