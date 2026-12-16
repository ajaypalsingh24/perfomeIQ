// POST /api/send-report { to, subject, intro, lines, file (base64 xlsx), filename } -> emails the MoM report.
import { post } from "../lib/vercel.js";
import { sendReport } from "../supabase/functions/_shared/mail.js";

export const POST = post((body) => sendReport(body, process.env));
