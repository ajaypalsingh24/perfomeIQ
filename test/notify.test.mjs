// Team channel alerts: only real webhook hosts are accepted, and each service gets the body it expects.
import assert from "node:assert/strict";
import { hookKind, hookBody, notify } from "../supabase/functions/_shared/notify.js";

const ok = {
  "https://hooks.slack.com/services/T0/B0/xyz": "slack",
  "https://acme.webhook.office.com/webhookb2/a@b/IncomingWebhook/c/d": "teams",
  "https://prod-12.westus.logic.azure.com:443/workflows/abc/triggers/manual/paths/invoke?sig=x": "teams-flow",
  "https://chat.googleapis.com/v1/spaces/AAA/messages?key=k&token=t": "gchat",
};
for (const [u, k] of Object.entries(ok)) assert.equal(hookKind(u), k, u);
for (const u of ["http://hooks.slack.com/services/x", "https://hooks.slack.com.evil.com/services/x", "https://evil.com/?u=hooks.slack.com",
  "https://169.254.169.254/latest", "https://user:pw@hooks.slack.com/services/x", "https://hooks.slack.com/other", "not a url", ""]) assert.equal(hookKind(u), "", u);

let sent = null;
const fake = async (u, o) => { sent = { u, body: JSON.parse(o.body), redirect: o.redirect }; return new Response("ok", { status: 200 }); };
let r = await notify({ url: "https://hooks.slack.com/services/T/B/x", title: "Blocked: blog", lines: ["2 critical"], link: "https://a.app/#history" }, fake);
assert.equal(r.status, 200); assert.equal(sent.redirect, "error"); assert.match(sent.body.text, /Blocked: blog\n2 critical/);
r = await notify({ url: "https://evil.com/x", title: "x" }, fake); assert.equal(r.status, 400);
r = await notify({ url: "https://hooks.slack.com/services/T/B/x", title: "" }, fake); assert.equal(r.status, 400);
r = await notify({ url: "https://hooks.slack.com/services/T/B/x", title: "x" }, async () => new Response("no_service", { status: 404 })); assert.equal(r.status, 502);
assert.equal(hookBody("teams-flow", { title: "T", lines: ["a"] }).attachments[0].content.type, "AdaptiveCard");
assert.match(hookBody("slack", { title: "<b>", lines: [] }).blocks[0].text.text, /&lt;b&gt;/);
console.log("Team channel alert tests passed.");
