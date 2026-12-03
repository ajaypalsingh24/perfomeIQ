// POST { rows, baseUrl, checks }  ->  { results, mode }
// Reads each row's live page, runs the rule checks, then asks Claude to run the AI checks.
import { serve } from "../_shared/http.ts";
import { runGateBatch } from "../_shared/gate.js";

serve(runGateBatch);
