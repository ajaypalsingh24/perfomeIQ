// Banned words and competitor names: read out of the file, with no AI and no outside call.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
const grab = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); return src.slice(i, j); };
const code = grab("/* ---------- words this client does not use", "/* ---------- a number that cannot have moved that far");
const build = (brand) => new Function("brandOf", code + "return wordProblems;")(() => brand);

const brand = { banned: "cheap, guaranteed, best in India", rivals: "Tata, Hyundai, Mahindra" };
const sheet = (rows, name, tab) => ({ client: "MG Motors", name: name || "Blog content.xlsx",
  tabs: [{ name: tab || "Content", aoa: rows }] });
const run = (rows, name, tab, b) => build(b || brand)(sheet(rows, name, tab));

// --- a banned word in the file
let F = run([["Title", "Body"], ["MG Hector", "The cheap family SUV everyone wants"]]);
assert.equal(F.length, 1);
assert.equal(F[0].sev, "Major"); assert.equal(F[0].check, "X8");
assert.match(F[0].problem, /never used/); assert.match(F[0].problem, /cheap/);
assert.match(F[0].problem, /The cheap family SUV/);

// --- a phrase, not just a word
F = run([["x", "The best in India, year after year"]]);
assert.equal(F.length, 1); assert.match(F[0].where, /best in India/);

// --- whole words only
assert.deepEqual(run([["x", "Cheaply made rivals"]]), [], "cheaply is not cheap");
assert.deepEqual(run([["x", "Guarantees are not offered"]]), [], "guarantees is not guaranteed");

// --- case does not matter
assert.equal(run([["x", "CHEAP and cheerful"]]).length, 1);

// --- a competitor named in ordinary work
F = run([["x", "Faster than the Tata Nexon"]]);
assert.equal(F.length, 1); assert.equal(F[0].check, "X9"); assert.equal(F[0].sev, "Verify");
assert.match(F[0].problem, /Tata is listed as a competitor/);

// --- but a competitor analysis is where they belong
assert.deepEqual(run([["x", "Faster than the Tata Nexon"]], "Competitor analysis.xlsx"), []);
assert.deepEqual(run([["x", "Faster than the Tata Nexon"]], "Q3.xlsx", "Competitor teardown"), []);
// and a banned word is still banned in one
F = run([["x", "Tata is cheap"]], "Competitor analysis.xlsx");
assert.equal(F.length, 1); assert.equal(F[0].check, "X8");

// --- one line per word per tab, however often it repeats
F = run([["cheap"], ["cheap"], ["cheap seats"], ["Tata"], ["Tata"]]);
assert.equal(F.length, 2, "one for the banned word, one for the rival");

// --- nothing written down, nothing claimed
assert.deepEqual(run([["x", "cheap Tata"]], "a.xlsx", "Content", {}), []);
assert.deepEqual(run([["x", "cheap Tata"]], "a.xlsx", "Content", { banned: "", rivals: "" }), []);

// --- a two-letter entry is ignored: it would fire on everything
assert.deepEqual(run([["x", "an ad we ran"]], "a.xlsx", "Content", { banned: "ad" }), []);

// --- regex characters a person might type are harmless
assert.equal(run([["x", "Price (approx) shown"]], "a.xlsx", "Content", { banned: "(approx)" }).length, 1);

// --- a cell of body text is read, not only short labels
F = run([["Intro"], ["A long paragraph about the car that eventually says guaranteed mileage near the end of the sentence."]]);
assert.equal(F.length, 1); assert.match(F[0].problem, /guaranteed/);

console.log("Banned-word and competitor tests passed.");
