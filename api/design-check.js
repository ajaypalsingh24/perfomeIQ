// POST /api/design-check { pages: [{page, data}], name, client, facts } -> design findings
// Signed in only. The AI looks at pictures of the pages for layout and branding problems.
import { post } from "../lib/vercel.js";
import { designCheck } from "../supabase/functions/_shared/design.js";

export const POST = post(designCheck);
