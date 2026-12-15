// GET /s/<token> (rewritten to /api/share?t=<token>) -> the read-only page a client opens.
// No sign-in: the link is signed, so only a summary made by this tool can be shown.
import { shareResponse, shareSecret } from "../supabase/functions/_shared/share.js";

export async function GET(request) {
  const t = new URL(request.url).searchParams.get("t") || "";
  const out = await shareResponse(t, shareSecret(process.env));
  return new Response(out.html, { status: out.status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" } });
}
