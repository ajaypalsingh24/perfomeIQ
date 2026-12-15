// Client links: a link this tool made opens; an edited, forged or expired one does not.
import assert from "node:assert/strict";
import { makeShare, readShare, shareSecret } from "../supabase/functions/_shared/share.js";

const secret = shareSecret({ SHARE_SECRET: "test-secret" });
const base = { client: "Hillcrest", file: "Blog list", state: "ready", score: 92, counts: { Minor: 1 }, checks: ["Totals add up"], signs: [{ step: "Self QC", by: "A", at: "2026-12-15" }] };
let r = await makeShare(base, secret); assert.equal(r.status, 200);
const tok = r.body.token, back = await readShare(tok, secret);
assert.ok(back.ok); assert.equal(back.summary.score, 92); assert.equal(back.summary.client, "Hillcrest");
assert.equal((await readShare(tok, shareSecret({ SHARE_SECRET: "other" }))).ok, false);
const [data, sig] = tok.split(".");
const forged = Buffer.from(JSON.stringify({ ...back.summary, score: 100 })).toString("base64url");
assert.equal((await readShare(forged + "." + sig, secret)).ok, false);
assert.equal((await readShare(data + "." + sig.slice(0, -2) + "AA", secret)).ok, false);
assert.equal((await makeShare({ ...base, state: "blocked" }, secret)).status, 400);
assert.equal((await makeShare(base, "")).status, 400);
const old = Date.now; Date.now = () => old() + 91 * 86400000; const exp = await readShare(tok, secret); Date.now = old;
assert.equal(exp.ok, false); assert.equal(exp.why, "expired");
console.log("Client link tests passed.");
