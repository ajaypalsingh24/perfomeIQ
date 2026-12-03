// POST { url }  ->  { base64, contentType, kind }
// Reads a Google Sheets or Drive file that is shared by link.
import { serve } from "../_shared/http.ts";
import { fetchSheet } from "../_shared/sheet.js";

serve(fetchSheet);
