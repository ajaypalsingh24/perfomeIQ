// POST { text }  ->  { name, how }
// Turns a client objection into a reusable QA check.
import { serve } from "../_shared/http.ts";
import { makeCheck } from "../_shared/gate.js";

serve(makeCheck);
