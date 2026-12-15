// POST /api/make-share { client, file, state, score, ... } -> { token, expires }
// Signed in only. Makes the signed "Quality passed" link for a report with nothing serious open.
import { post } from "../lib/vercel.js";
import { makeShare, shareSecret } from "../supabase/functions/_shared/share.js";

export const POST = post((body) => makeShare(body, shareSecret(process.env)));
