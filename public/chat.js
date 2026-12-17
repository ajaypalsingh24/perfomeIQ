// GARUD Intelligence chat: a helper on every screen of the app.
// Answers come from three places, in this order:
//   1. the built-in help (HELP below) for "how do I…" questions about GARUD itself,
//   2. the workspace's own data (the Command Centre answers in ops.js) for "which client…" questions,
//   3. Claude, through the server's "chat" step, when the AI is on and neither of the first two fits.
// Suggested questions follow the screen the person is on, and the box suggests questions as they type.
// The chat lives outside #root, so the app redrawing a page never wipes the conversation.
(function () {
  "use strict";

  /* ---------- the built-in help ---------- */
  // k: words that point to the entry (English and Hinglish); a: the answer as HTML; to: the screen to open.
  const HELP = [
    { q: "How do I check a file before sending it?", k: "check file qc shield upload run send deliverable kaise check", to: "gate",
      a: "Open <b>GARUD Shield</b>, drop the file or paste a link (Google Docs, Sheets, Drive, SharePoint or OneDrive), type the client's name and press <b>Run the QC</b>. The report says <b>send</b> or <b>do not send yet</b>, with every problem, where it is and how to fix it." },
    { q: "How does the backlinks QC work?", k: "backlink backlinks link building anchor anchor text placement duplicate broken removed target colour color status off-page", to: "gate",
      a: "Upload the backlink sheet in <b>GARUD Shield</b>. It runs nine checks: anchor text over-use, duplicate links, link placement, too many external links on the page, the right target URL, broken or removed links, the date, anchor and target match, and cell colour against status. Each backlink page is opened to see the link is still there. Use the Excel file or a Google Sheets link so the cell colours can be read; a CSV copy has no colours." },
    { q: "Why is my file blocked?", k: "blocked block do not send critical stop why", to: "gate",
      a: "One <b>Critical</b> problem is enough to stop a file. Open the report, fix each Critical item, mark it fixed and run the QC again. Major items should be fixed before sending; Minor ones are good to fix." },
    { q: "What does \"To verify\" mean?", k: "verify to verify unsure skip not checked", to: "gate",
      a: "A point the tool could not prove by itself: the AI was unsure, a page did not open, or a check could not run. A person looks at it and decides." },
    { q: "What are the three sign-offs?", k: "sign off signoff approval approve three sign-offs", to: "board",
      a: "Every file is signed by the person who made it, then a second person who checks the SEO work and the data, then the project owner who approves it for the client. Only signed-off work becomes ready to bill." },
    { q: "How do I import a scope of work?", k: "scope sow scope of work import excel tick services retainer setup", to: "history",
      a: "Open the client on <b>Clients</b>, then the scope card: import the SOW from a file or a Drive, SharePoint or OneDrive link, check the ticked services and counts, and press <b>Approve</b>. The month's plan, billing lines and targets follow from it." },
    { q: "How does billing work?", k: "billing bill invoice raise paid chase payment money", to: "billing",
      a: "Billing lines come from the approved scope. A line becomes <b>ready</b> when its work is signed off, then moves to draft, approved, raised and paid. GARUD shows lines left too long and chases late invoices; finance raises the invoice itself." },
    { q: "How do I connect Search Console?", k: "search console gsc google connect property oauth", to: "history",
      a: "Open the client on <b>Clients</b>, press <b>Connect Google</b> and sign in with an account that can see the site in Search Console. Access is read-only. Then pick the property and pull the data on <b>SEO pulse</b>." },
    { q: "How do I set SEO targets?", k: "target targets kpi goal clicks ctr position branded non-branded", to: "pulse",
      a: "On <b>SEO pulse</b>, open the client card and edit the targets for overall, branded and non-branded clicks, impressions, CTR and position. Misses show on the card and lower the health score." },
    { q: "How do I download the GSC audit or the performance report?", k: "audit gsc audit report performance report pdf excel download mom month", to: "pulse",
      a: "On <b>SEO pulse</b>, open the client card. <b>Run GSC audit</b> builds the audit; the Performance report and the month-on-month pull are on the same card. Each downloads as a PDF with charts or as Excel." },
    { q: "How does the quarterly leadership plan work?", k: "quarterly plan leadership goals okr targets leader team plan approve quarter monthly report", to: "lead",
      a: "On <b>Leadership</b>, each team leader writes a quarterly plan before the quarter starts: department, team and individual goals, each with an owner, a target or KPI, a deadline and an outcome. Their manager approves it, and the approved plan is kept for comparison; a later change needs a reason and an approval. Each month the leader writes a progress report and team members update their own goals." },
    { q: "What does the AI evaluation agent do?", k: "ai evaluation agent questions leader monthly review evaluate check claims", to: "lead",
      a: "After each monthly report, GARUD compares the report with the approved plan and with its own records (QC results, files handed in, upsells, client health). It asks the owner of each goal about gaps, such as a claim that differs from the records or a goal behind schedule, collects their answers and writes a summary. Scores are recommendations: a manager approves the final score and HR makes it official." },
    { q: "How is an employee's performance score made?", k: "employee performance score appraisal staff people team member rating how calculated hr", to: "people",
      a: "On <b>People performance</b>, each person gets a score out of 100 from six parts: quality, timelines, ownership, client impact, business contribution, and collaboration and learning. GARUD reads its own records (QC results, deadlines, revisions, recovery actions, upsells, billing), and the manager's rating fills what records cannot show. Each role has its own measures and weights, set by HR. Every number links to its records. Doing more files earns nothing by itself." },
    { q: "Who can see my performance and feedback?", k: "who can see privacy confidential my performance feedback hr manager employee access", to: "people",
      a: "You see your own score, feedback and approved reviews, and can reply or add a self-assessment. Your manager sees you and the people below them. Leadership and HR see everyone. HR observations are only for HR. AI drafts stay hidden until a manager and HR approve them. The database enforces this, not only the screen." },
    { q: "What happens when a score is below 50?", k: "below 50 low score critical review underperforming pip improvement plan action fired warning", to: "people",
      a: "The person is flagged for a review by HR and their manager. Nothing else happens by itself: no warning or action is sent. HR can look at the evidence, write feedback, start an improvement plan with measurable targets and a review date, and record the outcome. A file someone else held up can be left out, and a score can be corrected, always with the reason kept." },
    { q: "How is the health score worked out?", k: "health score risk score band healthy attention high risk critical points how calculated", to: "risk",
      a: "Every client starts at 100 and loses fixed points for things GARUD can prove: overdue, blocked or late files, unbilled or unpaid invoices, KPI misses, traffic drops, repeat problems and client complaints. 85 and up is Healthy, 70 to 84 Attention, 50 to 69 High Risk, below 50 Critical. <b>Risk Intelligence</b> shows the evidence for every point." },
    { q: "How do I create a recovery plan?", k: "recovery plan recover fix client at risk owner deadline", to: "risk",
      a: "Open <b>Risk Intelligence</b>, find the client and press <b>Create recovery plan</b>. GARUD drafts one action per reason with an owner and a date; change anything, save it, tick actions off as they are done and mark the plan resolved." },
    { q: "How does Upsell Intelligence find opportunities?", k: "upsell opportunity opportunities sell more pipeline proposal how find", to: "upsell",
      a: "It reads the scope, the GSC audit, month-on-month demand and client notes, and suggests services the client does not have yet, with the evidence, a value from the rate card and a priority. You move each one from AM review to proposal, negotiation and won or lost. A won deal becomes a draft scope that still needs approval." },
    { q: "How do I set the rate card?", k: "rate card rates price pricing value cost per service", to: "rates",
      a: "Open <b>Rate card</b> under Setup, enter what you charge a month for each service you sell, and save. Upsell Intelligence uses it to value each opportunity." },
    { q: "How do I add a client email or call note?", k: "note notes email call meeting complaint competitor client note", to: "history",
      a: "Open the client on <b>Clients</b> and use <b>Client notes and emails</b>: pick the kind, paste the email or summary and save. Complaints lower the health score; requests and competitor points become upsell ideas, each with the quote it came from." },
    { q: "Does GARUD send anything to clients by itself?", k: "send client automatically auto email proposal alert itself", to: "",
      a: "No. GARUD never sends a proposal, a risk alert or a report to a client by itself, and never changes a scope or raises an invoice. A person does each of those." },
    { q: "Which AI model does GARUD use?", k: "ai model claude chatgpt openai sonnet tokens cost", to: "",
      a: "Claude Sonnet 5.5 by default, for the checks that need judgement and for reading notes. Numbers, scores, plans and billing come from fixed rules, not from AI, so the same input always gives the same result." },
    { q: "How do I change the theme or colour?", k: "theme colour color dark light accent", to: "",
      a: "Use <b>Theme and colour</b> at the bottom of the sidebar to switch light or dark and pick the accent colour." },
    { q: "What is the Command Centre?", k: "command centre center today dashboard queue home", to: "today",
      a: "The <b>Command Centre</b> is one ranked list of what needs a person today across all clients, worst first: overdue work, blocked files, unbilled lines, traffic drops, clients at risk and upsells to review, each with its owner and where it came from." },
  ];

  // What to suggest on each screen.
  const BY_SCREEN = {
    today: ["Which clients are at risk?", "What can we bill now?", "Where can we upsell?", "What is overdue?"],
    gate: ["How does the backlinks QC work?", "Why is my file blocked?", "What does \"To verify\" mean?", "How do I check a file before sending it?"],
    board: ["What is overdue?", "What is waiting for sign-off?", "What are the three sign-offs?", "Who has the most open work?"],
    billing: ["What can we bill now?", "How does billing work?", "Which clients are at risk?", "What is overdue?"],
    pulse: ["Which client lost traffic?", "How do I set SEO targets?", "How do I download the GSC audit or the performance report?", "How do I connect Search Console?"],
    history: ["How do I import a scope of work?", "How do I add a client email or call note?", "How do I connect Search Console?", "How is the health score worked out?"],
    risk: ["Which clients are at risk?", "How is the health score worked out?", "How do I create a recovery plan?", "What is overdue?"],
    upsell: ["Where can we upsell?", "How does Upsell Intelligence find opportunities?", "How do I set the rate card?", "Which clients are at risk?"],
    lead: ["How does the quarterly leadership plan work?", "What does the AI evaluation agent do?", "Who can see my performance and feedback?"],
    people: ["How is an employee's performance score made?", "Who can see my performance and feedback?", "What happens when a score is below 50?", "Does GARUD send anything to clients by itself?"],
    rates: ["How do I set the rate card?", "How does Upsell Intelligence find opportunities?", "Where can we upsell?", "What is the Command Centre?"],
  };
  const DEFAULT = ["What is the Command Centre?", "How do I check a file before sending it?", "Which clients are at risk?", "Does GARUD send anything to clients by itself?"];
  const DATA_Q = (window.PerformIQOps && window.PerformIQOps.ASK) || ["Which clients are at risk?", "What can we bill now?", "What is overdue?"];
  const ALL_Q = Array.from(new Set(HELP.map((h) => h.q).concat(DATA_Q)));

  /* ---------- matching ---------- */
  const STOP = new Set("a an the is are do does i we you my our to of for in on and or how what why which who can kya kaise kaun hai ka ki ke ko me mein se aur kar karna karte".split(" "));
  const toks = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9\u0900-\u097f\s-]/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w));
  const stem = (w) => w.replace(/(ing|ed|es|s)$/, "");
  function helpScore(q, h) {
    const Q = toks(q).map(stem); if (!Q.length) return 0;
    const K = new Set(toks(h.k + " " + h.q).map(stem)); let hit = 0;
    Q.forEach((w) => { if (K.has(w) || [...K].some((k) => k.length > 4 && w.length > 4 && (k.startsWith(w.slice(0, 5)) || w.startsWith(k.slice(0, 5))))) hit++; });
    return hit / Q.length + (q.trim().toLowerCase() === h.q.toLowerCase() ? 1 : 0);
  }
  const bestHelp = (q) => HELP.map((h) => [h, helpScore(q, h)]).sort((a, b) => b[1] - a[1])[0];
  const howish = (q) => /^\s*(how|what (is|are|does)|why|can i|where (do|is)|kaise|kya hai|kyu|kyon)\b|\b(kaise|kya hota|work karta|kaam karta|means?|matlab)\b/i.test(q);
  const FALLBACK = "Try one of the questions under the box";
  function dataAnswer(q) {
    const X = window.PerformIQOps; if (!X || !X.askAnswer) return "";
    const html = X.askAnswer(q, X.models().filter((m) => m.setUp)); return html && !html.includes(FALLBACK) ? html : "";
  }
  function suggestFor(text) {
    const t = String(text || "").trim(); if (t.length < 2) return [];
    return ALL_Q.map((q) => [q, helpScore(t, { q, k: (HELP.find((h) => h.q === q) || { k: "" }).k })]).filter(([, s]) => s > 0.3).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([q]) => q);
  }

  /* ---------- context for the AI ---------- */
  function helpText() { return HELP.map((h) => `Q: ${h.q}\nA: ${h.a.replace(/<[^>]+>/g, "")}`).join("\n\n"); }
  function workspaceText() {
    const X = window.PerformIQOps, out = []; if (!X) return "";
    try {
      const ms = X.models().filter((m) => m.setUp);
      ms.forEach((m) => out.push(`${m.name}: health ${m.health.score} (${m.health.band}); AM ${m.am || "not set"}; ${m.items.filter((i) => i.status === "overdue").length} overdue, ${m.items.filter((i) => i.status === "blocked").length} blocked; ready to bill ${m.lines.filter((l) => l.state === "ready").reduce((s, l) => s + l.amount, 0)}; top reasons: ${m.health.reasons.slice(0, 3).map((r) => r.text).join("; ") || "none"}`));
      if (window.GarudIntel) window.GarudIntel.allOpps().filter((o) => ["identified", "review", "proposal", "negotiation"].includes(o.stage)).slice(0, 10).forEach((o) => out.push(`Upsell: ${o.client}, ${o.service}, ${o.stage}, ${o.value || "no rate"} a month, ${o.priority}`));
    } catch (e) { /* a partial summary is still useful */ }
    return `${S.clients.length} clients. Today is ${today()}.\n` + out.join("\n");
  }

  /* ---------- the panel ---------- */
  const esc = window.esc || ((t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]));
  const NAMES = { today: "Command Centre", gate: "GARUD Shield", board: "Deliverables", billing: "Billing", pulse: "SEO pulse", history: "Clients", upsell: "Upsell Intelligence", risk: "Risk Intelligence", rates: "Rate card", checks: "Checklist", failures: "Repeat problems", overview: "QC dashboard", guide: "Help" };
  const C = { open: false, msgs: [], busy: false };
  const screen = () => { try { return route(); } catch (e) { return "today"; } };
  const chips = () => (BY_SCREEN[screen()] || DEFAULT);
  let el = null;
  function mount() {
    if (el || !document.body) return;
    el = document.createElement("div"); el.id = "garudChat"; document.body.appendChild(el);
    el.addEventListener("click", onClick); el.addEventListener("input", onInput); el.addEventListener("keydown", onKey);
    draw();
  }
  function bubble(m) {
    if (m.who === "me") return `<div class="cmsg me"><p>${esc(m.text)}</p></div>`;
    const go = m.to && NAMES[m.to] ? `<button type="button" class="link" data-chat="go" data-to="${esc(m.to)}">Open ${esc(NAMES[m.to])}</button>` : "";
    const tag = m.src ? `<span class="csrc">${esc(m.src)}</span>` : "";
    return `<div class="cmsg bot">${tag}<div class="cbody">${m.html}</div>${go}${m.more && m.more.length ? `<div class="cmore">${m.more.map((q) => `<button type="button" class="chip" data-chat="ask" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>` : ""}</div>`;
  }
  function draw() {
    if (!el) return;
    const signedIn = typeof S !== "undefined" && S.user;
    if (!signedIn) { el.innerHTML = ""; return; }
    if (!C.open) { el.innerHTML = `<button type="button" class="chatfab" data-chat="open" aria-label="Ask GARUD Intelligence"><img src="/brand/mark.svg" alt="" width="22" height="22"><span>Ask GARUD</span></button>`; return; }
    const keepVal = (el.querySelector("#chatIn") || {}).value || "";
    el.innerHTML = `<section class="chatbox" role="dialog" aria-label="GARUD Intelligence chat">
      <header><img src="/brand/mark.svg" alt="" width="26" height="26"><div><b>GARUD Intelligence</b><span class="small muted">Answers from GARUD's help and your own data${S.aiOn ? ", with AI for the rest" : ""}</span></div>
        <button type="button" class="iconbtn" data-chat="close" aria-label="Close the chat">×</button></header>
      <div class="cbodywrap" id="chatLog" aria-live="polite">${C.msgs.length ? C.msgs.map(bubble).join("") : `<div class="cmsg bot"><div class="cbody"><p>Hi${S.user && S.user.name ? " " + esc(String(S.user.name).split(" ")[0]) : ""}. Ask me anything about GARUD or your clients. Here are a few questions for the ${esc(NAMES[screen()] || "this")} screen:</p></div></div>`}
        ${C.busy ? `<div class="cmsg bot"><div class="cbody"><p class="muted">Thinking…</p></div></div>` : ""}</div>
      <div class="csuggest"><span class="small muted">Suggested</span>${chips().map((q) => `<button type="button" class="chip" data-chat="ask" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>
      <form class="cform" data-chat="form" onsubmit="return false"><div class="cinwrap"><input id="chatIn" autocomplete="off" placeholder="Ask a question, e.g. backlinks QC kaise kaam karta hai?" aria-label="Your question" maxlength="600" value="${esc(keepVal)}">
        <div class="ctype" id="chatType" role="listbox" hidden></div></div><button type="button" class="primary" data-chat="send">Ask</button></form></section>`;
    const log = el.querySelector("#chatLog"); if (log) log.scrollTop = log.scrollHeight;
  }
  async function answer(q) {
    q = String(q || "").trim(); if (!q || C.busy) return;
    C.msgs.push({ who: "me", text: q });
    const [h, hs] = bestHelp(q), data = dataAnswer(q), related = (to) => (BY_SCREEN[to] || DEFAULT).filter((x) => x !== q && x !== (h && h.q)).slice(0, 2);
    const exact = h && q.toLowerCase() === h.q.toLowerCase(), useHelp = h && (exact || (howish(q) && hs >= 0.5) || (!data && hs >= 0.4));
    if (useHelp) C.msgs.push({ who: "bot", src: "GARUD help", html: `<p>${h.a}</p>`, to: h.to, more: related(h.to || screen()) });
    else if (data) C.msgs.push({ who: "bot", src: "Your workspace data", html: data, more: related(screen()) });
    else if (S.aiOn && api.kind !== "demo") {
      C.busy = true; draw();
      try { const d = await api.fn("qc", { step: "chat", question: q, screen: NAMES[screen()] || "", role: S.viewAs || "", help: helpText(), workspace: workspaceText() });
        const to = Object.keys(NAMES).find((k) => NAMES[k] === d.screen) || "";
        C.msgs.push({ who: "bot", src: "GARUD Intelligence (AI)", html: String(d.answer || "").split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join(""), to, more: related(to || screen()) });
      } catch (e) { C.msgs.push({ who: "bot", src: "GARUD help", html: `<p>I could not reach GARUD Intelligence just now (${esc(e.message.slice(0, 80))}). Try one of these:</p>`, more: suggestFor(q).length ? suggestFor(q) : chips() }); }
      C.busy = false;
    } else C.msgs.push({ who: "bot", src: "GARUD help", html: `<p>I don't have an answer for that yet${S.aiOn ? "" : " (the AI is off, so I answer from GARUD's help and your data)"}. Closest questions:</p>`, more: (suggestFor(q).length ? suggestFor(q) : chips()).slice(0, 4) });
    if (C.msgs.length > 40) C.msgs = C.msgs.slice(-40);
    draw(); const i = el && el.querySelector("#chatIn"); if (i) { i.value = ""; i.focus(); }
  }
  function onClick(ev) {
    const b = ev.target.closest("[data-chat]"); if (!b) return;
    const a = b.dataset.chat;
    if (a === "open") { C.open = true; draw(); const i = el.querySelector("#chatIn"); if (i) i.focus(); }
    else if (a === "close") { C.open = false; draw(); const f = el.querySelector(".chatfab"); if (f) f.focus(); }
    else if (a === "ask") answer(b.dataset.q);
    else if (a === "send") answer((el.querySelector("#chatIn") || {}).value);
    else if (a === "go") { location.hash = "#" + b.dataset.to; }
    else if (a === "pick") { const i = el.querySelector("#chatIn"); answer(b.dataset.q); if (i) i.value = ""; }
  }
  function onInput(ev) {
    if (ev.target.id !== "chatIn") return;
    const box = el.querySelector("#chatType"), list = suggestFor(ev.target.value);
    if (!box) return;
    box.hidden = !list.length;
    box.innerHTML = list.map((q) => `<button type="button" role="option" class="ctypeopt" data-chat="pick" data-q="${esc(q)}">${esc(q)}</button>`).join("");
  }
  function onKey(ev) {
    if (ev.key === "Escape" && C.open) { C.open = false; draw(); return; }
    if (ev.target.id === "chatIn" && ev.key === "Enter") { ev.preventDefault(); answer(ev.target.value); }
    if (ev.target.id === "chatIn" && ev.key === "ArrowDown") { const o = el.querySelector(".ctypeopt"); if (o) { ev.preventDefault(); o.focus(); } }
  }
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && C.open && el && !el.contains(ev.target)) { C.open = false; draw(); } });
  // The suggested questions follow the screen.
  window.addEventListener("hashchange", () => { if (C.open) draw(); });
  // Sign-in and sign-out redraw the app; keep the button in step with it.
  const _render = window.render;
  if (typeof _render === "function") window.render = function () { const r = _render.apply(this, arguments); if (!el) mount(); else if (!C.open || !(typeof S !== "undefined" && S.user)) draw(); return r; };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  window.GarudChat = { HELP, BY_SCREEN, bestHelp, suggestFor, answer, open: () => { C.open = true; draw(); }, state: C };
})();
