// GARUD Intelligence chat on the server: answers from the help and workspace it is given, as JSON, and fails cleanly.
import assert from "node:assert/strict";
const { qc } = await import("../supabase/functions/_shared/qc.js");
let seen = null;
const fake = async (system, user) => { seen = { system, user }; return JSON.stringify({ answer: "Open Risk Intelligence and press Create recovery plan.", screen: "Risk Intelligence" }); };
const ok = await qc({ step: "chat", question: "recovery plan kaise banaye?", screen: "Command Centre", help: "Q: How do I create a recovery plan?\nA: Open Risk Intelligence.", workspace: "ABC: health 48 (Critical)" }, fake);
assert.equal(ok.status, 200); assert.equal(ok.body.screen, "Risk Intelligence"); assert.match(ok.body.answer, /Risk Intelligence/);
assert.match(seen.system, /only the two references/); assert.match(seen.system, /Hinglish/); assert.match(seen.user, /question: recovery plan kaise banaye\?/); assert.match(seen.user, /ABC: health 48/);
assert.equal((await qc({ step: "chat", question: "  " }, fake)).status, 400);
assert.equal((await qc({ step: "chat", question: "hi" }, async () => { throw new Error("no key"); })).status, 502);
// Huge inputs are cut before they reach the model.
await qc({ step: "chat", question: "x", help: "h".repeat(50000), workspace: "w".repeat(50000) }, fake);
assert.ok(seen.user.length < 16000);
console.log("Chat tests passed.");
