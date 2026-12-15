// Posts a short message to a team channel: Slack, Microsoft Teams or Google Chat incoming webhooks.
// Only those services' own webhook hosts are accepted, so this cannot be used to make the server
// call any other address. Plain JavaScript shared by the local Node server and Vercel.

// Which service an address belongs to, or "" when it is not a webhook address this sends to.
export function hookKind(raw) {
  let u; try { u = new URL(String(raw || "").trim()); } catch { return ""; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return "";
  const h = u.hostname.toLowerCase();
  if (h === "hooks.slack.com" && /^\/(services|workflows|triggers)\//.test(u.pathname)) return "slack";
  if ((h.endsWith(".webhook.office.com") || h === "outlook.office.com") && /^\/webhook(b2)?\//.test(u.pathname)) return "teams";
  if (/^[a-z0-9-]+\.[a-z0-9-]+\.logic\.azure\.com$/.test(h) && /\/workflows\//.test(u.pathname)) return "teams-flow";
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)?\.environment\.api\.powerplatform\.com$/.test(h) && /\/workflows\//.test(u.pathname)) return "teams-flow";
  if (h === "chat.googleapis.com" && /^\/v1\/spaces\/[^/]+\/messages$/.test(u.pathname)) return "gchat";
  return "";
}

const line = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").slice(0, n);

// The body each service expects for a title, a few lines and one link.
export function hookBody(kind, m) {
  const title = line(m.title, 200), lines = (Array.isArray(m.lines) ? m.lines : []).map((l) => line(l, 400)).filter(Boolean).slice(0, 6);
  const link = /^https?:\/\//i.test(String(m.link || "")) ? line(m.link, 600) : "";
  if (kind === "slack") {
    const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return { text: `${title}\n${lines.join("\n")}`, blocks: [
      { type: "section", text: { type: "mrkdwn", text: `*${esc(title)}*${lines.length ? "\n" + lines.map(esc).join("\n") : ""}` } },
      ...(link ? [{ type: "actions", elements: [{ type: "button", text: { type: "plain_text", text: "Open in PerformIQ" }, url: link }] }] : []),
    ] };
  }
  if (kind === "teams-flow") {
    return { type: "message", attachments: [{ contentType: "application/vnd.microsoft.card.adaptive", content: {
      $schema: "http://adaptivecards.io/schemas/adaptive-card.json", type: "AdaptiveCard", version: "1.4",
      body: [{ type: "TextBlock", text: title, weight: "Bolder", wrap: true }, ...lines.map((l) => ({ type: "TextBlock", text: l, wrap: true, spacing: "Small" }))],
      actions: link ? [{ type: "Action.OpenUrl", title: "Open in PerformIQ", url: link }] : [] } }] };
  }
  if (kind === "teams") return { title, text: lines.join("\n\n") + (link ? `\n\n[Open in PerformIQ](${link})` : "") };
  return { text: `*${title}*\n${lines.join("\n")}${link ? `\n${link}` : ""}` }; // Google Chat
}

// POST notify { url, title, lines, link } -> { ok, kind } or an error with the service's reply.
export async function notify(body, fetcher = fetch) {
  const b = body || {}, kind = hookKind(b.url);
  if (!kind) return { status: 400, body: { error: "That is not a Slack, Microsoft Teams or Google Chat webhook address. Copy the incoming-webhook URL the channel gives you." } };
  if (!String(b.title || "").trim()) return { status: 400, body: { error: "The message is empty." } };
  let r;
  try {
    r = await fetcher(String(b.url).trim(), { method: "POST", redirect: "error", headers: { "Content-Type": "application/json" }, body: JSON.stringify(hookBody(kind, b)), signal: AbortSignal.timeout(10000) });
  } catch (e) {
    return { status: 502, body: { error: `The channel could not be reached: ${e && e.message ? e.message : "no reply"}.` } };
  }
  if (!r.ok) {
    let t = ""; try { t = (await r.text()).slice(0, 160); } catch { /* no body */ }
    return { status: 502, body: { error: `The channel refused the message (${r.status}${t ? ": " + t : ""}). Check that the webhook is still switched on.` } };
  }
  return { status: 200, body: { ok: true, kind } };
}
