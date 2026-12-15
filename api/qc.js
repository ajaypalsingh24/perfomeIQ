// POST /api/qc { step: "read" | "understand" | "review", ... }
// Universal QC: reads a deliverable in the agency's own layout and checks it.
// Pages that build their content with JavaScript are read again in a real browser (lib/render.js).
import { post } from "../lib/vercel.js";
import { renderPage } from "../lib/render.js";
import { qc } from "../supabase/functions/_shared/qc.js";

export const POST = post((body, ask) => qc(body, ask, { render: (url) => renderPage(url) }));
