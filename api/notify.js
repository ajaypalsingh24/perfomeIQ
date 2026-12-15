// POST /api/notify { url, title, lines, link } -> posts to a Slack, Teams or Google Chat channel.
// Signed in only, and only to those services' own webhook addresses.
import { post } from "../lib/vercel.js";
import { notify } from "../supabase/functions/_shared/notify.js";

export const POST = post((body) => notify(body));
