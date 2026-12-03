// Helpers for the Vercel functions in /api. Kept outside /api on purpose:
// Vercel turns every file in /api into its own function.
import { callClaude } from "../supabase/functions/_shared/gate.js";

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// Ask Supabase Auth who the token belongs to. Returns null when nobody is signed in.
export async function requireUser(request) {
  const auth = request.headers.get("authorization") || "";
  const url = process.env.SUPABASE_URL, anon = process.env.SUPABASE_ANON_KEY;
  if (!/^Bearer\s+\S+/i.test(auth) || !url || !anon) return null;
  try {
    const r = await fetch(`${url}/auth/v1/user`, { headers: { Authorization: auth, apikey: anon } });
    if (!r.ok) return null;
    const u = await r.json();
    return u && u.id ? { id: u.id } : null;
  } catch {
    return null;
  }
}

export const ask = (system, user, maxTokens) =>
  callClaude({ key: process.env.ANTHROPIC_API_KEY || "", model: process.env.ANTHROPIC_MODEL || "" }, system, user, maxTokens);

// Wraps a shared handler ({status, body}) as a POST function for signed-in users.
export const post = (handler) => async (request) => {
  if (!(await requireUser(request))) return json({ error: "Sign in first." }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Body must be JSON." }, 400); }
  const out = await handler(body, ask);
  return json(out.body, out.status);
};
