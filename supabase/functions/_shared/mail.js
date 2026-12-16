// Sends the MoM report by email through Resend (resend.com), with the Excel attached.
// Needs RESEND_API_KEY; MAIL_FROM is the sender, which must be on a domain verified in Resend.
const str = (v, n) => String(v == null ? "" : v).slice(0, n);
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i;
const esc = (v) => String(v == null ? "" : v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function mailBody(b) {
  const to = (Array.isArray(b?.to) ? b.to : String(b?.to || "").split(/[,;\s]+/)).map((x) => str(x, 200).trim()).filter(Boolean).slice(0, 10);
  if (!to.length || !to.every((x) => EMAIL.test(x))) return { error: "Give one or more valid email addresses." };
  const subject = str(b?.subject, 200).trim(), lines = (Array.isArray(b?.lines) ? b.lines : []).map((x) => str(x, 600)).slice(0, 20);
  const file = str(b?.file, 8_000_000), name = str(b?.filename, 150).replace(/[^\w .()-]/g, "") || "report.xlsx";
  if (!subject || !file) return { error: "The report is missing." };
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#14161d">${b?.intro ? `<p>${esc(str(b.intro, 600))}</p>` : ""}<ul>${lines.map((l) => `<li style="margin:0 0 6px">${esc(l)}</li>`).join("")}</ul><p style="color:#5b6170">The full analysis is attached as an Excel file.</p></div>`;
  return { to, subject, html, attachments: [{ filename: name.endsWith(".xlsx") ? name : name + ".xlsx", content: file }] };
}

export async function sendReport(b, env) {
  const key = env.RESEND_API_KEY || "", from = env.MAIL_FROM || "PerformIQ <onboarding@resend.dev>";
  if (!key) return { status: 400, body: { error: "Email is not set up yet. Add RESEND_API_KEY (and MAIL_FROM) in Vercel." } };
  const m = mailBody(b); if (m.error) return { status: 400, body: { error: m.error } };
  try {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ from }, m)) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return { status: 502, body: { error: d.message || `The mail service refused it (${r.status}).` } };
    return { status: 200, body: { id: d.id || "", to: m.to } };
  } catch (e) { return { status: 502, body: { error: "The mail service could not be reached." } }; }
}
