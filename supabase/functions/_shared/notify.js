// Posts a short QC summary into a Microsoft Teams channel.
// The channel link comes from the Workflows app in Teams ("when a webhook request is received").
// Only Microsoft's own workflow hosts are allowed, so this can never be pointed at another server.

const HOSTS = [/\.logic\.azure\.com$/i, /\.api\.powerplatform\.com$/i];
const clip = (s, n) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };

export function teamsUrl(raw) {
  let u;
  try { u = new URL(String(raw ?? "").trim()); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  if (u.port && u.port !== "443") return null;
  return HOSTS.some((h) => h.test(u.hostname)) ? u : null;
}

// One Adaptive Card: title, a status line, up to 10 problems, and a link back to the tool.
export function teamsCard(m) {
  const items = (Array.isArray(m?.items) ? m.items : []).slice(0, 10);
  const body = [
    { type: "TextBlock", size: "Medium", weight: "Bolder", wrap: true, text: clip(m?.title, 160) || "QC result" },
  ];
  if (m?.status) body.push({ type: "TextBlock", wrap: true, weight: "Bolder", color: m.ready ? "Good" : "Attention", text: clip(m.status, 200) });
  if (m?.summary) body.push({ type: "TextBlock", wrap: true, isSubtle: true, text: clip(m.summary, 300) });
  items.forEach((it, i) => {
    const head = `${i + 1}. ${it?.sev ? `[${clip(it.sev, 12)}] ` : ""}${clip(it?.where, 120)}`.trim();
    body.push({ type: "TextBlock", wrap: true, separator: i === 0, weight: "Bolder", text: head });
    if (it?.problem) body.push({ type: "TextBlock", wrap: true, spacing: "None", text: clip(it.problem, 400) });
    if (it?.fix) body.push({ type: "TextBlock", wrap: true, spacing: "None", isSubtle: true, text: "Do this: " + clip(it.fix, 300) });
  });
  if (m?.more) body.push({ type: "TextBlock", wrap: true, isSubtle: true, text: clip(m.more, 160) });
  if (m?.by) body.push({ type: "TextBlock", wrap: true, isSubtle: true, spacing: "Medium", text: "Sent by " + clip(m.by, 80) });
  const card = { $schema: "http://adaptivecards.io/schemas/adaptive-card.json", type: "AdaptiveCard", version: "1.4", body };
  let link = null;
  try { const l = new URL(String(m?.link ?? "")); if (l.protocol === "https:") link = l.href; } catch { /* no link */ }
  if (link) card.actions = [{ type: "Action.OpenUrl", title: "Open in the tool", url: link }];
  return { type: "message", attachments: [{ contentType: "application/vnd.microsoft.card.adaptive", contentUrl: null, content: card }] };
}

export async function notify(body) {
  const u = teamsUrl(body?.hook);
  if (!u) return { status: 400, body: { error: "That is not a Teams workflow link. In Teams, create the link with the Workflows app and paste it here." } };
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(u.href, { method: "POST", redirect: "manual", signal: ctl.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify(teamsCard(body?.message || {})) });
    if (r.status >= 200 && r.status < 300) return { status: 200, body: { ok: true } };
    return { status: 502, body: { error: `Teams did not accept the message (code ${r.status}). Check that the workflow is still switched on, or create a new link.` } };
  } catch (e) {
    return { status: 502, body: { error: e?.name === "AbortError" ? "Teams took too long to answer. Try again." : "Could not reach Teams. Try again." } };
  } finally { clearTimeout(timer); }
}
