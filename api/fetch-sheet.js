// POST /api/fetch-sheet { url } -> { base64, contentType, kind }
// Reads a Google Sheets or Drive file that is shared by link.
import { post } from "../lib/vercel.js";
import { fetchSheet } from "../supabase/functions/_shared/sheet.js";

export const POST = post(fetchSheet);
