// POST /api/qc { step: "read" | "understand" | "review", ... }
// Universal QC: reads a deliverable in the agency's own layout and checks it.
import { post } from "../lib/vercel.js";
import { qc } from "../supabase/functions/_shared/qc.js";

export const POST = post(qc);
