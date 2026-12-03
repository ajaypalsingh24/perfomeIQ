// POST /api/make-check { text } -> { name, how }
import { post } from "../lib/vercel.js";
import { makeCheck } from "../supabase/functions/_shared/gate.js";

export const POST = post(makeCheck);
