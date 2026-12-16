// GET /api/config -> public settings the web app needs to start.
// Only values that are safe to show in a browser are returned here.
import { json } from "../lib/vercel.js";

export function GET() {
  const url = process.env.SUPABASE_URL || "", anon = process.env.SUPABASE_ANON_KEY || "";
  if (!url || !anon) return json({ error: "Set SUPABASE_URL and SUPABASE_ANON_KEY in the Vercel project's environment variables, then redeploy." }, 500);
  return json({ BACKEND: "supabase", SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, FUNCTIONS: "api", AI: Boolean(process.env.ANTHROPIC_API_KEY), MAIL: Boolean(process.env.RESEND_API_KEY) });
}
