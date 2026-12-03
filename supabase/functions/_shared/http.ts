// Helpers used only by the Supabase edge functions (Deno).
import { callClaude } from "./gate.js";

export const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

// The anon key is itself a valid JWT, so the gateway check alone does not prove
// that a person is signed in. Ask the auth server who the token belongs to.
export async function requireUser(req: Request): Promise<{ id: string } | null> {
  const auth = req.headers.get("Authorization") ?? "";
  const url = Deno.env.get("SUPABASE_URL"), anon = Deno.env.get("SUPABASE_ANON_KEY");
  if (!auth || !url || !anon) return null;
  try {
    const r = await fetch(`${url}/auth/v1/user`, { headers: { Authorization: auth, apikey: anon } });
    if (!r.ok) return null;
    const u = await r.json();
    return u && u.id ? { id: u.id } : null;
  } catch {
    return null;
  }
}

export const ask = (system: string, user: string, maxTokens?: number): Promise<string> =>
  callClaude({ key: Deno.env.get("ANTHROPIC_API_KEY") ?? "", model: Deno.env.get("ANTHROPIC_MODEL") ?? "" }, system, user, maxTokens);

// Wraps a shared handler ({status, body}) as an edge function.
export function serve(handler: (body: unknown, ask: typeof ask) => Promise<{ status: number; body: unknown }>) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    if (req.method !== "POST") return json({ error: "POST only" }, 405);
    if (!(await requireUser(req))) return json({ error: "Sign in first." }, 401);
    let body: unknown;
    try { body = await req.json(); } catch { return json({ error: "Body must be JSON." }, 400); }
    const out = await handler(body, ask);
    return json(out.body, out.status);
  });
}
