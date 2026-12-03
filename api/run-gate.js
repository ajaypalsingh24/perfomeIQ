// POST /api/run-gate { rows, baseUrl, checks } -> { results, mode }
import { post } from "../lib/vercel.js";
import { runGateBatch } from "../supabase/functions/_shared/gate.js";

export const POST = post(runGateBatch);
