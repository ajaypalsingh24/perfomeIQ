// POST { step: "read" | "understand" | "review", ... }
// Universal QC: reads a deliverable in the agency's own layout and checks it.
import { serve } from "../_shared/http.ts";
import { qc } from "../_shared/qc.js";

serve(qc);
