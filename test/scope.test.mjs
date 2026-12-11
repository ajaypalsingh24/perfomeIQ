// What a client is owed each month: reading the promise, and deciding what is short.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
const grab = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); return src.slice(i, j); };
const code = grab("/* ---------- what each client is owed this month", "/* ---------- the client, in one place");
const build = (brand, day) => new Function("brandOf", "today", "S", "api", "render", "renderSoon", "setStatus", "esc", "plural",
  code + "return {parseScope, owedOf, scopeDone, scopeState, perName, perNow, perList, perEnded, perThrough};")(
  () => brand, () => day, { clients: [] }, {}, () => {}, () => {}, () => {}, x => x, (n,a,b) => `${n} ${n===1?a:b}`);

// --- the promise, in the ways people actually type it
let g = build({}, "2026-11-20");
assert.deepEqual(g.parseScope("Content strategy 10\nBacklinks 20\nGuest posts 5"),
  [{name:"Content strategy",target:10},{name:"Backlinks",target:20},{name:"Guest posts",target:5}]);
assert.deepEqual(g.parseScope("Reddit threads - 5"), [{name:"Reddit threads",target:5}]);
assert.deepEqual(g.parseScope("Comments: 20"), [{name:"Comments",target:20}]);
assert.deepEqual(g.parseScope("Blogs — 4"), [{name:"Blogs",target:4}]);
assert.deepEqual(g.parseScope("Backlinks 20; Blogs 4"), [{name:"Backlinks",target:20},{name:"Blogs",target:4}]);
assert.deepEqual(g.parseScope(""), []);
assert.deepEqual(g.parseScope("Just some words"), [], "no number, no promise");
assert.deepEqual(g.parseScope("Blogs 0"), [], "none owed is not a promise");
assert.deepEqual(g.parseScope("A 5"), [], "a one-letter name is a typo, not a deliverable");
assert.equal(g.parseScope(Array.from({length:40}, (_, i) => `Thing${i} 2`).join("\n")).length, 15, "capped");

// --- months
assert.equal(g.perNow(), "2026-11");
assert.equal(g.perName("2026-09"), "September 2026");
assert.deepEqual(g.perList().length, 4);
assert.equal(g.perEnded("2026-10"), true);
assert.equal(g.perEnded("2026-11"), false, "the month you are in has not ended");

// --- where a client stands
const brand = { scope: "Blogs 4\nBacklinks 20", done: { "2026-11": { Blogs: 4, Backlinks: 5 } } };
g = build(brand, "2026-11-28");                     // 28 of 30 days gone
let st = g.scopeState("MG", "2026-11");
assert.deepEqual(st.rows.map(r => `${r.name} ${r.done}/${r.target} left ${r.left}`),
  ["Blogs 4/4 left 0", "Backlinks 5/20 left 15"]);
assert.equal(st.complete, 1);
assert.deepEqual(st.short.map(r => r.name), ["Backlinks"]);
assert.deepEqual(st.behind.map(r => r.name), ["Backlinks"], "5 of 20 with the month nearly gone is behind");

// --- early in the month, being partway through is not being behind
g = build({ scope: "Backlinks 20", done: { "2026-11": { Backlinks: 5 } } }, "2026-11-08");
assert.deepEqual(g.scopeState("MG", "2026-11").behind, [], "a quarter done a quarter in is on track");

// --- nothing done at all, late in the month
g = build({ scope: "Backlinks 20" }, "2026-11-28");
st = g.scopeState("MG", "2026-11");
assert.equal(st.short.length, 1); assert.equal(st.behind.length, 1); assert.equal(st.rows[0].done, 0);

// --- a month that has closed short stays short
g = build({ scope: "Blogs 4", done: { "2026-10": { Blogs: 2 } } }, "2026-11-02");
st = g.scopeState("MG", "2026-10");
assert.equal(st.short[0].left, 2); assert.equal(g.perThrough("2026-10"), 1);

// --- a month with nothing recorded reads as nothing done, not as an error
g = build({ scope: "Blogs 4" }, "2026-11-20");
assert.deepEqual(g.scopeDone("MG", "2026-05"), {});
assert.equal(g.scopeState("MG", "2026-05").rows[0].done, 0);

// --- no promise written down, nothing claimed
g = build({}, "2026-11-20");
assert.deepEqual(g.scopeState("MG", "2026-11"), { rows: [], short: [], complete: 0, behind: [] });

console.log("Monthly scope tests passed.");
