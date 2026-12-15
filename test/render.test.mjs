// Pages that build their content with JavaScript: read from their data, then from a browser, and only
// when that found more than the plain read did.
import assert from "node:assert/strict";
import { pageFacts } from "../supabase/functions/_shared/gate.js";
import { embeddedFacts } from "../supabase/functions/_shared/qc.js";

const article = "<h2>Where to stay in Goa</h2>" + "<p>" + "Goa has calm beaches in the south and busy ones in the north, so families with small children usually pick Benaulim or Varca. ".repeat(6) + "</p><h2>When to go</h2><p>" + "November to February is dry and cool, and prices rise sharply in the last two weeks of December. ".repeat(5) + "</p>";
const next = `<html><head><title>Goa family guide</title><meta name="description" content="Where to stay"><link rel="canonical" href="https://x.com/goa"></head>
<body><div id="__next"></div><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { post: { title: "Goa", content: article } } } })}</script></body></html>`;

let r = await pageFacts({ html: next, finalUrl: "https://x.com/goa" }, { embedded: embeddedFacts });
assert.equal(r.how, "embedded"); assert.ok(r.page.words > 150, "words from the data"); assert.deepEqual(r.page.h2, ["Where to stay in Goa", "When to go"]);
assert.equal(r.page.title, "Goa family guide"); assert.equal(r.page.canonical, "https://x.com/goa"); assert.equal(r.page.thin, false);
assert.match(r.note, /data the page builds itself from/);

const spa = `<html><head><title>App</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>`;
let asked = 0;
const render = async (u) => { asked++; return { html: `<html><head><title>App</title></head><body><h1>Built</h1>${article}</body></html>`, finalUrl: u }; };
r = await pageFacts({ html: spa, finalUrl: "https://x.com/app" }, { embedded: embeddedFacts, render });
assert.equal(asked, 1); assert.equal(r.how, "rendered"); assert.deepEqual(r.page.h1, ["Built"]); assert.match(r.note, /after a browser built it/);

const full = `<html><body><h1>Real page</h1>${article}</body></html>`;
r = await pageFacts({ html: full, finalUrl: "https://x.com/" }, { embedded: embeddedFacts, render });
assert.equal(asked, 1, "a page with content is not rendered again"); assert.equal(r.how, "");

r = await pageFacts({ html: spa, finalUrl: "https://x.com/app" }, { render: async () => { throw new Error("no browser"); } });
assert.equal(r.how, ""); assert.match(r.note, /may render with JavaScript/);
r = await pageFacts({ html: spa, finalUrl: "https://x.com/app" }, { render: async () => null });
assert.equal(r.how, "");
console.log("JavaScript page tests passed.");
