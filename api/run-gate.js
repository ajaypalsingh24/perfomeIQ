// POST /api/run-gate { rows, baseUrl, checks } -> { results, mode }
// Pages that build their content with JavaScript are read from their data, then in a real browser.
import { post } from "../lib/vercel.js";
import { renderPage } from "../lib/render.js";
import { runGateBatch } from "../supabase/functions/_shared/gate.js";
import { embeddedFacts } from "../supabase/functions/_shared/qc.js";

export const POST = post((body, ask) => runGateBatch(body, ask, { embedded: embeddedFacts, render: (url) => renderPage(url) }));
