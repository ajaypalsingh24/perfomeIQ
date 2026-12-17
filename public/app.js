"use strict";
/* GARUD web app. Views render from the in-memory state S, which is loaded from the backend (see api.js). */
const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const $ = s => document.querySelector(s);
const fmt = n => Number(n).toLocaleString("en-IN");
const today = () => { const d = new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
const fmtD = (iso,short) => { const d = new Date(iso+"T00:00:00"); return isNaN(d) ? iso : d.toLocaleDateString("en-GB", short ? {day:"numeric",month:"short"} : {day:"numeric",month:"short",year:"numeric"}); };
const IC = {
  overview:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
  gate:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  checks:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6h8M12 12h8M12 18h8"/></svg>',
  history:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5M4 19h16M8 15l3-4 3 2 4-6"/></svg>',
  guide:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17v.01"/></svg>',
  failures:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.01"/></svg>',
};
const NAV = [["overview","Overview"],["gate","Check a deliverable"],["checks","Checks library"],["history","Client history"],["failures","Process failures"],["guide","How it works"]];
const PROCFIX = {
  X12:"Files are built from a blank page or an old copy instead of the client's template. Keep one master template per client with the logo, fonts and chart styles in it, and export to PDF to look at it once before sending.",
  X11:"Totals are typed in by hand, or a SUM formula stops short when rows are added. Use one SUM that covers the whole block, and add new rows inside it rather than under it.",
  X10:"The standard lives in a strategy doc nobody opens while writing. Put what every deliverable must contain on the client's own page, so the file is read against it before it goes rather than after the client notices.",
  X8:"A banned word keeps reaching the client because the ban lives in somebody's memory or an old email. Put the list on the client's own page in the tool, so every file is read against it and nobody has to remember.",
  X9:"A rival's name travels in from a competitor sheet, a template or a reference and nobody rereads the finished file. Keep the competitor list on the client, and read the flagged line before sending rather than after.",
  X7:"Numbers go out without anyone opening the tool they came from. Before a report leaves, re-pull each headline figure for the exact days the report names, and keep the three pulls \u2014 total, branded, non-branded \u2014 from one sitting so they still add up.",
  X6:"Figures are pasted in without being read. Before a report is shared, read each row across its periods: anything that jumps needs a line of explanation or a second pull. Keep the date range and the tool named at the top of the sheet so a check takes seconds.",
  X5:"Schema is written by hand in a cell and never run through a validator. Paste every block into the Rich Results Test before the sheet goes out, and keep a known-good block per type to copy from.",
  X2:"Addresses are copied from an older sheet or typed by hand, and nobody opens them. Paste the address from the live page or the CMS, and open it once before the row is filled.",
  X3:"Work is planned for pages nobody has opened since they were built. Check the page is indexable before the strategy is written, not after it is delivered.",
  X4:"Templates set one canonical for a group of pages. Check the canonical on any page you are about to write for, and raise it with the developer once for the whole template.",
  X1:"Keywords are picked one deliverable at a time, with nobody holding the list for the whole client. Keep one keyword-to-page sheet per client and check a new keyword against it before the strategy is written.",
  // The deliverable checklists: what to change in the way the work is made, not in one file.
  T1:"Findings are written from a crawl export without the page beside them. Make the URL a required column, filled while the finding is written.",
  T2:"Issues are copied from the tool's own wording. Add an \u201cEvidence\u201d column: the tag, the line or the number as it is on the page.",
  T3:"The audit stops at naming the problem. Make \u201cHow to fix\u201d a required column, written by whoever found the issue.",
  T4:"The fix is written for an SEO, not a developer. Agree a rule: name the file, the template or the tag, and the exact value to put there.",
  T5:"The sheet is built once and never re-opened. Re-check the live page before delivery and mark anything already fixed.",
  T6:"Recommendations are written from habit, not from this site. Require a one-line reason tied to the client's own setup for anything structural.",
  T7:"Everything is filed in crawl order. Add a priority column and sort by it before the file goes out.",
  K1:"Volumes are pasted from different exports on different days. Agree one tool, one country and one date, and put all three at the top of the sheet.",
  K2:"The list is pulled and shipped. Add a de-duplication pass before the sheet is shared.",
  K3:"Keywords are collected without asking what the searcher wants. Add an intent column and fill it while the keyword is added.",
  K4:"Keywords are listed with no page in mind. Make the target URL a required column, so the writer is not left guessing.",
  K5:"Research is handed over as a long list. Group into clusters as part of the research, not as an afterthought.",
  K6:"Keywords are kept because the tool returned them. Add a relevance check: would this client's buyer type it?",
  M1:"Titles are written in a cell with no counter. Put the character count in a formula column beside every title and description.",
  M2:"Tags are written from the keyword sheet, not from the page. Open the page while writing the tag.",
  M3:"The same template is reused across pages. Check for duplicates before sending, with a formula column.",
  M4:"The keyword is left to the writer's memory. Put the target keyword in the row, next to the tag being written.",
  M5:"Descriptions are written as summaries. Agree one rule: every description ends in a reason to click.",
  M6:"Brand placement is decided per title. Agree one house rule for where the brand goes, and write it at the top of the sheet.",
  M7:"Tags are written for pages nobody confirmed. Paste the live URL and open it before the row is filled.",
  M8:"Tags are typed straight into the sheet. Paste as plain text, and check for curly quotes and doubled spaces before sending.",
  S1:"The strategy is written before the live search results are looked at. Make a SERP check the first step, with the queries recorded.",
  S2:"Outlines are assembled from competitor headings. Require that every H2 maps to a keyword or a question in the sheet.",
  S3:"The URL is left for the writer or the CMS. Decide it in the strategy and record it.",
  S4:"Meta tags are treated as a later task. Fill them in the strategy, while the angle is fresh.",
  S5:"Internal links are added after publishing, if at all. Name the pages to link to and from in the strategy itself.",
  S6:"References are collected while reading and never cleaned. Check each link opens and is the one meant, before handing over.",
  S7:"The brief says what to write but not how long or in what shape. Add word count and format to the template.",
  S8:"Writers are told the topic, not the job. Add a one-line purpose for the page to every strategy.",
  D1:"Content is written from the topic, not the brief. Put the brief's heading list beside the draft during the SEO QC.",
  D2:"Keywords are added at the end. Check the first hundred words during the write, not after.",
  D3:"Headings are styled by eye in the document. Agree that levels are set with real heading styles and checked before QC.",
  D4:"Links are added as the writer remembers them. Make internal links a line in the brief and tick them off.",
  D5:"Numbers are carried over from research without a source. Require a source link beside any figure, in a comment or a column.",
  D6:"Claims about the client are written from memory. Keep a one-page brand fact sheet and check claims against it.",
  D7:"The draft is delivered without the search result in view. Compare the draft against the top results one last time before sign-off.",
  W1:"Figures are pasted without their dates. Put the period in the column heading, not in a note.",
  W2:"Several tools feed one sheet. Name the source in the row or the heading, every time.",
  W3:"Totals are typed in rather than calculated. Use formulas, so a corrected row corrects the total too.",
  W4:"Comparison periods drift between sections. Fix the comparison at the top of the sheet and reference it everywhere.",
  W5:"The report is built before all the data is in. Agree a cut-off and do not send a report with a blank the client will see.",
  W6:"Numbers are reported without reading them. Require a line of explanation on any movement past an agreed size.",
  W7:"The summary is written separately from the tabs. Build the summary from the tab cells, not by retyping.",
  A1:"The analysis starts from a theory. Require the drop to be stated in numbers, with dates, before any cause is written.",
  A2:"One cause is picked and the rest are skipped. List what was ruled out and how, as part of the document.",
  A3:"The cause is named but not shown. Attach the evidence beside each cause.",
  A4:"The document ends with the diagnosis. Add owners and dates to every action before it is sent.",
  A5:"The same incident can happen again. Add a prevention line: what in the process changes.",
  V1:"The competitor set is assumed. Agree the set with the client and record why each one is in it.",
  V2:"Competitors are compared on whatever each tool returns. Fix the metric list and the date, and apply both to every competitor.",
  V3:"Analysis is left as a table. Require a short written takeaway under each comparison.",
  V4:"Comparisons are made without checking the two things are alike. Note the size or category difference beside the number.",
  V5:"The report describes rivals and stops. Every finding ends in something this client should do.",
  P1:"Branded and non-branded are pulled with different filters. Save the filters and reuse them every week.",
  P2:"CTR is typed in rather than worked out. Make it a formula on clicks and impressions.",
  P3:"The keyword base changes without a note. Fix the tracked list, and when it changes, say so in the sheet.",
  P4:"Columns are added without their dates. Put the date range in the column heading when the column is made.",
  P5:"Monthly cells are filled by adding the weeks. Pull the month from the source, and average rates instead of adding them.",
  P6:"The newest column is filled in parts as data arrives. Agree a day when the week is complete and fill it in one go.",
  P7:"A keyword that does not rank is recorded as a zero. Agree one way to write it, and never let it count as the best position.",
  P8:"Units are set per cell. Format the whole row once, and keep one direction for a rise and a fall.",
  G1:"Rows are added when the work is remembered, not when it is delivered. Fill the row the day it goes out.",
  G2:"The link is meant to be added later. Make the link part of adding the row, not a second pass.",
  G3:"Status is updated only when someone asks. Review the open rows on a fixed day each week.",
  G4:"Pending is used as a parking space. Agree that every pending row names a side and a thing awaited.",
  G5:"Tasks are named for the team, not the client. Write the row the way the client would read it.",
  G6:"Rows are added at the bottom whenever. Sort by date before the tracker is shared.",
  G7:"A revision is logged as a new delivery. Mark revisions as revisions, on the original row or clearly labelled.",
  N1:"Rows are opened before the strategy exists. Do not add a row until the strategy link is there.",
  N2:"The content link lives in a chat message. Paste it into the tracker when the writer delivers.",
  N3:"QC columns are filled at the end, in bulk. Fill each one when that check is actually done.",
  N4:"Approval and remarks live in separate heads. Agree that no row is approved while a remark is open on it.",
  N5:"Dates are filled from memory at month end. Fill the date on the day.",
  N6:"The same page is tracked twice by two people. Search the tracker before adding a row.",
  L1:"The link is captured in a screenshot but not the sheet. Paste the URL at the moment of posting.",
  L2:"Proof is taken only when something goes wrong. Make the screenshot part of posting, every time.",
  L3:"The plan says a number and the work drifts. Check the count against the sheet before marking the row live.",
  L4:"Comments are written in a batch, away from the thread. Write each one with the thread open, and read it back as a user.",
  L5:"Rows are filled in a hurry at the end of the month. Make the place and the status required before the row is saved.",
  L6:"Text is reused across threads to save time. Keep a list of what has been used and check against it.",
  C1:"Flags are being raised without opening the live page. Make a page screenshot or heading list a required column in the QC template.",
  C2:"Recommendations are written without a traffic check. Add Search Console clicks to the template and require sign-off for any Draft, noindex or delete action.",
  C3:"Recommendations default to the heaviest fix. Add a severity column and a rule that the smallest fix that solves the issue goes first.",
  C4:"Rows reach review without proof. Block the sheet from review until every row has a readable URL or its own evidence.",
  C5:"Rows are flagged without a next step. Make the recommendation column mandatory.",
  C6:"Overlap is handled without comparing rankings. Add both URLs' positions to the row before recommending which one to keep.",
  C7:"Sheets include URLs that no longer load. Re-crawl the URL list on the day the sheet is sent, not the day it was started.",
  Q1:"Brand and product names are typed from memory. Put the client's official names, the right website and the words they will not accept into the client notes, and copy from there instead of retyping.",
  Q2:"Numbers reach the file without a source. Make every figure carry the tool and the date it came from, in the file, before it goes to review.",
  Q3:"The file is written from the plan, not from the page. Open the live page while filling the row in, and re-check any row older than a week before sending.",
  Q4:"The SEO judgement is left to whoever is writing. Agree the rule once per client, for lengths, heading order and linking, and put it in the QC template.",
  Q5:"The brief is read at the start and not again. Keep it open beside the file and tick each requirement off as it is met.",
  Q6:"Advice is written without checking what the change would cost. Require the current traffic and a named next step on every recommendation.",
  Q7:"Rows are filled in a hurry near the deadline. Make the file fail its own check while a required column is still blank.",
  Q8:"Nobody reads the file again after writing it. Run a spell check and read it end to end once before review.",
  R1:"Links are pasted without being opened. Set the sharing on every linked file to anyone with the link, and click each one before sending.",
  R2:"Keywords are chosen and then never checked against the finished work. Match the keyword list to the content before the file leaves.",
  R3:"Placeholders survive to delivery. Search the file for TBD, lorem, XX and the template's own wording before review.",
  R4:"Word count is never measured against the brief. Put the brief's limit and the real count side by side in the file.",
  R5:"Lengths are eyeballed. Add a character count beside the title and the description, so a long one is visible while it is being written.",
  R6:"The template is copied without the client's branding. Keep one master template per client with the logo and fonts already in it.",
  R7:"Text is pasted in from other documents with its own styling. Paste as plain text, then apply the template's styles.",
  B1:"Lengths are eyeballed. Add a character count column that fills itself, so a long title is visible while it is being written.",
  B2:"Published links are pasted in bulk at the end of the month. Paste each link the day the blog goes live, and open it once to confirm it is the right post.",
  B3:"URLs are typed by hand or copied out of a browser bar. Copy the final path from the CMS, and agree one rule for trailing slashes.",
  B4:"The same topic is added twice because nobody searches the sheet first. Search the tracker for the keyword before adding a row.",
  B5:"The mistake is in the template the strategies are copied from. Fix the master template, not only the file in hand.",
  B6:"There is no agreed spelling of the brand. Write it once in the client notes and use that spelling everywhere.",
  B7:"The sheet is filled when the work is planned, not when it goes live. Re-check the live page after publishing and correct the row.",
  B8:"The status column is ticked before the work is checked. Only let the status be set after the QC has passed.",
  B9:"Two people pick topics from the same keyword list. Keep one keyword map per client, and mark a keyword as taken when a blog is assigned."
};
let api = null;
let S = { sources:{}, google:null, user:null, booted:false, error:"", aiOn:null, authTab:"in", filter:"all", clients:[], clientIds:{}, histClient:"", proc:{}, importNote:"", checks:[], runs:[],
  showPaste:false, recovery:false, profiles:{}, reportFilter:"all",
  sheet:{client:"",name:"",baseUrl:"",link:"",sample:false,rows:[],results:null,mode:"",runId:null} };

/* ---------- calculations ---------- */
const chk = id => S.checks.find(c => c.id === id) || ANYC[id] || PLAYC[id] || EXTRAC[id] || XC[id];
const everyCheck = () => S.checks.concat(Object.values(ANYC), Object.values(PLAYC), Object.values(EXTRAC), Object.values(XC));
const pct = (a,b) => b ? Math.round(a/b*100) : 0;
const tone = p => p >= 85 ? "good" : p >= 65 ? "warn" : "crit";
const bar = (p,cls) => `<div class="bar" role="img" aria-label="${p}%"><i class="${cls||tone(p)}" style="width:${p}%"></i></div>`;
const runsFor = c => S.runs.filter(r => r.client === c);
const failTotal = id => S.runs.reduce((s,r) => s + (r.fails[id]||0), 0);
function processFailures(){ const out = [];
  S.clients.forEach(c => { const rs = runsFor(c); everyCheck().forEach(k => { const hit = rs.filter(r => (r.fails[k.id]||0) > 0);
    if(hit.length >= 3) out.push({client:c,check:k,runs:hit.length,of:rs.length,rows:hit.reduce((s,r)=>s+r.fails[k.id],0),key:c+"|"+k.id}); }); });
  return out.sort((a,b)=>b.rows-a.rows); }
const RULES = {
  C2: r => /draft|noindex|delete|unpublish|take down|remove the (post|page|url)/i.test(r.rec) && Number(r.sessions) > 0 ? `About ${fmt(r.sessions)} sessions a month at risk if this is applied.` : "",
  C4: r => !r.snap || r.snap === "No page evidence provided" ? "No page evidence on this row." : "",
  C5: r => !r.rec || r.rec === "Not stated" ? "No recommendation on this row." : ""
};
/* ---------- one model for every report: the problems and the decision ---------- */
// A check that did not run at all (the AI was off, or the document would not open) is one problem per row, not one per check.
const OFF_RE = /^(AI check did not run|AI is not connected|Not checked|No result came back|The AI did not return)/;
const SEV_RANK = {Critical:0, Major:1, Verify:2, Minor:3};
// Everything wrong on one row: its remarks, failed checks that have no remark, and checks a person has to verify.
// Each can be resolved by itself: a remark carries done, a check is listed in x.ok.
function rowItems(x){ const ok = x.ok||{}, rem = x.remarks||[], res = x.res||{}, out = [], off = [], falseFlag = res.C1 && res.C1.s==="fail";
  rem.forEach((m,k) => out.push({k:"r"+k, sev:WEIGHT[m.severity]?m.severity:"Major", where:m.where||"", problem:m.problem||"", fix:m.fix||"", check:m.check||"", src:/^R\d/.test(m.check||"")?"rule":"ai", done:Boolean(m.done)}));
  Object.entries(res).forEach(([id,r]) => { if(falseFlag && id!=="C1") return; // the row is being removed; its other notes are not separate problems
    const text = ckName(id) + (r.note ? `: ${r.note}` : "");
    if(r.s==="fail"){ if(!rem.some(m=>m.check===id)) out.push({k:"c"+id, sev:sev(id), where:"", problem:text, fix:x.evidence||"", check:id, src:srcOf(id,r)==="ai"?"ai":"rule", done:Boolean(ok[id])}); }
    else if(r.s==="skip"){ if(OFF_RE.test(r.note||"")) off.push([id,r]); else out.push({k:"c"+id, sev:"Verify", where:"", problem:text, fix:"Check this yourself, then mark it resolved.", check:id, src:"ai", done:Boolean(ok[id])}); } });
  // "Not checked" waits on a link that would not open, and that link is already listed as a problem.
  if(off.length && !(/^Not checked/.test(off[0][1].note||"") && out.some(i=>i.sev==="Critical"||i.sev==="Major")))
    out.push({k:"off", sev:"Verify", where:"", problem:`${String(off[0][1].note||"").replace(/\.$/,"")}. ${plural(off.length,"check was","checks were")} not run here.`, fix:"Check this yourself, or run the QC again.", check:"", src:"ai", done:off.every(([id])=>ok[id])});
  return out; }
function verdict(x){ if(x.res && x.res.C1 && x.res.C1.s === "fail") return "false_flag";
  const open = rowItems(x).filter(i=>!i.done);
  if(open.some(i=>i.sev==="Critical" || i.sev==="Major")) return "fix"; // minor notes alone do not hold a row back
  return open.some(i=>i.sev==="Verify") ? "manual" : "pass"; }
// Every problem in the report on screen, in one shape, whatever kind of file it is. Most serious first.
function reportItems(){ const sh = S.sheet; let out = [];
  if(sh.kind!=="book" && (sh.kwExtra||[]).length) out = sh.kwExtra.map((f,i)=>({key:"x"+i, sev:f.sev, group:f.tab, where:f.where, problem:f.problem, fix:f.fix, check:f.check, src:f.src==="ai"?"ai":"rule", done:Boolean(f.done), part:"other"}));
  if(sh.kind==="book") out = (sh.findings||[]).map((f,i)=>({key:"f"+i, sev:f.sev, group:f.tab, where:f.where||"", problem:f.problem, fix:f.fix||"", check:f.check||"", src:f.src==="rule"?"rule":"ai", done:Boolean(f.done), part:f.kind||((sh.tabs||[]).find(t=>t.name===f.tab)||{}).kind||"other"}));
  else (sh.results||[]).forEach(x => { const row = sh.rows.find(r=>r.id===x.id); if(!row) return;
    rowItems(x).forEach(it => out.push(Object.assign(it, {key:x.id+":"+it.k, group:row.label||row.url||`Row ${row.id}`, done:it.done||Boolean(x.done)}))); });
  return out.map((it,i)=>[it,i]).sort((a,b)=>(SEV_RANK[a[0].sev]-SEV_RANK[b[0].sev]) || (a[1]-b[1])).map(p=>p[0]); }
// The decision on the file, from what is still open: a critical problem blocks it, a major one or an unchecked point sends it back, then three people sign.
function decision(){ const sh = S.sheet, open = reportItems().filter(i=>!i.done), n = s => open.filter(i=>i.sev===s).length, c = n("Critical"), m = n("Major"), v = n("Verify"), mi = n("Minor");
  const ap = sh.approvals||{}, signed = LEVELS.filter(l=>ap[l[0]]).length, cleared = !c && !m && !v;
  const state = c ? "blocked" : !cleared ? "revise" : signed===LEVELS.length ? "approved" : "ready";
  const T = {blocked:["Blocked","crit","Do not send this yet."], revise:["Needs revision","warn","Fix these, then send."], ready:["Ready for sign-off","good","No serious problem is left."], approved:["Approved","good","Approved to send."]}[state];
  const why = state==="blocked" ? `${plural(c,"critical problem is","critical problems are")} open. One is enough to stop the file.`
    : state==="revise" ? [m?`${plural(m,"major problem is","major problems are")} open`:"", v?`${plural(v,"point needs","points need")} a person to check`:""].filter(Boolean).join(", and ") + "."
    : state==="ready" ? `${mi?`Nothing serious is open. ${plural(mi,"minor note is","minor notes are")} left.`:"Nothing is left to fix."} ${signed} of ${LEVELS.length} sign-offs done.`
    : `Signed by ${LEVELS.map(l=>ap[l[0]].by).filter((x,i,a)=>a.indexOf(x)===i).join(", ")}.`;
  return {state, label:T[0], tone:T[1], headline:T[2], why, cleared, signed, total:open.length, counts:{Critical:c,Major:m,Minor:mi,Verify:v}, score: sh.kind==="book" ? bookScore().score : qcScore().score}; }
// Counts kept on the run itself, so the Dashboard can show the decision without opening the report. Keys that start with "_" are not checks.
function runMeta(found){ const d = decision(); return {_f:found, _c:d.counts.Critical, _m:d.counts.Major, _n:d.counts.Minor, _v:d.counts.Verify, _s:d.signed,
  _kw:(S.sheet.kwPairs||[]).slice(0,40).map(x=>({k:String(x.k).slice(0,90), p:String(x.p||"").slice(0,120)}))}; }
const metaOf = f => f && f._f != null ? {f:Number(f._f)||0, c:Number(f._c)||0, m:Number(f._m)||0, n:Number(f._n)||0, v:Number(f._v)||0, s:Number(f._s)||0} : null;
const cleanFails = f => { const o = {}; Object.entries(f||{}).forEach(([k,v]) => { if(k[0] !== "_") o[k] = v; }); return o; };
// Earlier checks of the same file (same client, same name), oldest first, and how many problems each one found.
const fileRuns = sh => S.runs.filter(r => r.client===sh.client && r.name.trim().toLowerCase()===String(sh.name||"").trim().toLowerCase());
// Saves the report on screen back to its run: what is resolved, who signed, and the counts the Dashboard shows.
function saveRun(){ const sh = S.sheet, book = sh.kind==="book"; if(!sh.runId || (book ? !sh.findings : !sh.results)) return;
  const run = S.runs.find(r=>r.id===sh.runId), d = decision(), meta = runMeta(run && run.meta ? run.meta.f : reportItems().length);
  const body = {cleared:d.cleared, results: book ? bookState() : runState().results};
  if(run){ run.cleared = d.cleared; run.meta = metaOf(meta); body.fails = Object.assign({}, run.fails, meta); }
  api.update("runs", sh.runId, body).catch(book ? () => {} : fail); }
const VL = {pass:["Pass","good"],fix:["Fix before sending","warn"],false_flag:["False flag","crit"],manual:["Needs a manual check","neutral"]};


/* ---------- chart helpers ---------- */
const cColor = c => `var(--s${(Math.max(0,S.clients.indexOf(c))%8)+1})`;
const fRuns = () => S.filter==="all" ? S.runs : S.runs.filter(r=>r.client===S.filter);
const months = rs => [...new Set(rs.map(r=>r.date.slice(0,7)))].sort();
const mLabel = m => new Date(m+"-01T00:00:00").toLocaleDateString("en-GB",{month:"short"});
const rate = rs => { const rows = rs.reduce((s,r)=>s+r.rows,0); return rows ? Math.round(rs.reduce((s,r)=>s+r.pass,0)/rows*100) : null; };
const CH = {};
function lineChart(id, labels, series, label){ CH[id] = {labels,series};
  const W = 720, H = 250, L = 34, R = series.length <= 4 ? 46 : 12, T = 12, B = 26, n = labels.length;
  const x = i => n > 1 ? L + i*(W-L-R)/(n-1) : L + (W-L-R)/2, y = v => T + (100-v)*(H-T-B)/100;
  let g = [0,25,50,75,100].map(v=>`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grid)" stroke-width="1"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${v}%</text>`).join("");
  g += labels.map((l,i)=>`<text x="${x(i)}" y="${H-6}" text-anchor="middle">${esc(l)}</text>`).join("");
  const ends = [];
  series.forEach(s => { const pts = s.pts.map((v,i)=>v==null?null:[x(i),y(v),v]).filter(Boolean); if(!pts.length) return;
    g += `<path d="${pts.map((p,i)=>(i?"L":"M")+p[0].toFixed(1)+" "+p[1].toFixed(1)).join(" ")}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    g += pts.map(p=>`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4" fill="${s.color}" stroke="var(--surface)" stroke-width="2"/>`).join("");
    const e = pts[pts.length-1]; ends.push({y:e[1],x:e[0],v:e[2]}); });
  if(series.length <= 4){ ends.sort((a,b)=>a.y-b.y); for(let i=1;i<ends.length;i++) if(ends[i].y - ends[i-1].y < 13) ends[i].y = ends[i-1].y + 13;
    g += ends.map(e=>`<text class="end" x="${e.x+9}" y="${e.y+4}">${e.v}%</text>`).join(""); }
  g += `<line class="xh" x1="0" x2="0" y1="${T}" y2="${H-B}" stroke="var(--muted)" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/>`;
  return `<div class="chart" data-chart="${id}" data-l="${L}" data-r="${R}" data-w="${W}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${g}</svg><div class="tip" hidden></div></div>`; }
function spark(vals, color){ const v = vals.filter(x=>x!=null); if(v.length < 2) return ""; const W = 92, H = 28, mn = Math.min(...v), mx = Math.max(...v), sp = (mx-mn)||1;
  const p = v.map((a,i)=>[3+i*(W-6)/(v.length-1), H-4-(a-mn)/sp*(H-8)]);
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline points="${p.map(q=>q[0].toFixed(1)+","+q[1].toFixed(1)).join(" ")}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${p[p.length-1][0]}" cy="${p[p.length-1][1].toFixed(1)}" r="3" fill="${color}"/></svg>`; }
function donut(parts){ const tot = parts.reduce((s,p)=>s+p.n,0) || 1, r = 42, C = 2*Math.PI*r; let off = 0, g = "";
  parts.filter(p=>p.n).forEach(p => { const len = p.n/tot*C; g += `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${p.color}" stroke-width="14" stroke-dasharray="${Math.max(0,len-2).toFixed(2)} ${(C-Math.max(0,len-2)).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 60 60)"><title>${esc(p.label)}: ${p.n}</title></circle>`; off += len; });
  return `<svg width="120" height="120" viewBox="0 0 120 120" role="img" aria-label="Rows by verdict"><circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--line)" stroke-width="14"/>${g}<text x="60" y="58" text-anchor="middle" style="font:700 22px var(--display);fill:var(--ink)">${tot}</text><text x="60" y="74" text-anchor="middle" style="font:11px var(--body);fill:var(--muted)">rows</text></svg>`; }
function scoreRing(score, tone, size){ const r = 44, C = 2*Math.PI*r, s = score == null ? 0 : Math.max(0, Math.min(100, score));
  const col = {pass:"var(--good)",fix:"var(--warn)",false_flag:"var(--crit)",manual:"var(--muted)"}[tone] || "var(--muted)", px = size || 116;
  return `<svg class="ring" width="${px}" height="${px}" viewBox="0 0 112 112" role="img" aria-label="QC score ${score==null?"not available":score+" out of 100"}"><circle cx="56" cy="56" r="${r}" fill="none" stroke="var(--ring-track)" stroke-width="10"/>${s?`<circle cx="56" cy="56" r="${r}" fill="none" stroke="${col}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(s/100*C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 56 56)"/>`:""}<text x="56" y="${score==null?64:61}" text-anchor="middle" class="ringn">${score==null?"n/a":score}</text>${score==null?"":`<text x="56" y="77" text-anchor="middle" class="ringl">out of 100</text>`}</svg>`; }
const delta = (a,b,unit) => a==null || b==null || a===b ? "" : `<span class="delta ${a>b?"up":"down"}">${a>b?"▲":"▼"} ${Math.abs(a-b)}${unit}</span>`;

/* ---------- views ---------- */
const V = {};
// The newest check of each file. Checking a file again replaces its earlier result, so only the latest one counts.
function latestRuns(rs){ const m = new Map(); rs.forEach((r,i) => { const k = r.client.toLowerCase()+"|"+r.name.trim().toLowerCase(), o = m.get(k); m.set(k, {r, i, n:(o ? o.n : 0)+1}); });
  return [...m.values()].sort((a,b)=>a.i-b.i).map(o=>Object.assign({}, o.r, {times:o.n})); }
// The decision on a saved check, from the counts kept with it. Older checks have no counts, only "nothing open" or not.
const runPill = r => { const m = r.meta; if(!m) return r.cleared ? ["good","Ready to send"] : ["crit","Not ready"];
  return m.c ? ["crit","Blocked"] : (m.m || m.v) ? ["warn","Needs revision"] : m.s >= LEVELS.length ? ["good","Approved"] : ["info","Ready for sign-off"]; };
V.overview = () => { const all = fRuns(), rs = latestRuns(all), ms = months(all), fails = r => r.meta ? r.meta.c + r.meta.m + r.meta.n + r.meta.v : Object.values(r.fails).reduce((a,b)=>a+b,0);
  const waiting = rs.filter(r=>!r.cleared).reverse(), ready = rs.filter(r=>r.cleared).reverse(), toFix = waiting.reduce((s,r)=>s+fails(r),0);
  const bySev = {Critical:0,Major:0,Minor:0,Verify:0}; waiting.forEach(r => { if(r.meta){ bySev.Critical += r.meta.c; bySev.Major += r.meta.m; bySev.Minor += r.meta.n; bySev.Verify += (r.meta.v || 0); } else Object.entries(r.fails).forEach(([id,n]) => { bySev[sev(id)] += n; }); });
  const approved = ready.filter(r=>r.meta && r.meta.s >= LEVELS.length).length, toSign = ready.filter(r=>r.meta && r.meta.s < LEVELS.length).length;
  const pf = processFailures().filter(p => (S.proc[p.key]||"Open") !== "Fixed" && (S.filter==="all" || p.client===S.filter));
  // The check that hurt a file most: the most serious one first, then the most frequent.
  const worst = r => { const e = Object.entries(r.fails).filter(([,n])=>n).sort((a,b)=>(WEIGHT[sev(b[0])]-WEIGHT[sev(a[0])]) || (b[1]-a[1]))[0]; return e ? ckName(e[0]) : ""; };
  const shown = S.filter==="all" ? S.clients.filter(c=>runsFor(c).length).slice(0,8) : [S.filter];
  const series = shown.map(c=>({name:c,color:cColor(c),pts:ms.map(m=>rate(S.runs.filter(r=>r.client===c && r.date.slice(0,7)===m)))}));
  const board = S.clients.filter(c=>runsFor(c).length).map(c=>{ const r = runsFor(c), l = latestRuns(r); return {c,n:l.length,open:l.filter(x=>!x.cleared).length,last:r[r.length-1].date}; }).sort((x,y)=>(y.open-x.open) || x.c.localeCompare(y.c));
  const byCheck = everyCheck().map(k=>({k,n:rs.reduce((s,r)=>s+(r.fails[k.id]||0),0)})).filter(x=>x.n).sort((a,b)=>b.n-a.n), mx = byCheck.length ? byCheck[0].n : 1;
  const failRow = x => `<div class="row" style="flex-wrap:nowrap"><span style="flex:1 1 230px">${esc(x.k.name)} <span class="pill ${SEVP[sev(x.k.id)]}" style="font-size:11px">${sev(x.k.id)}</span></span><div style="flex:1;min-width:70px"><div class="bar"><i class="data" style="width:${Math.round(x.n/mx*100)}%"></i></div></div><span class="num" style="flex:0 0 34px;text-align:right">${x.n}</span></div>`;
  const runRow = r => { const n = fails(r); return `<div class="row runrow"><span style="flex:1 1 240px;min-width:0"><i class="dot" style="background:${cColor(r.client)}"></i> <b>${esc(r.name)}</b><br><span class="small muted">${esc(r.client)} · ${esc(fmtD(r.date))}${r.times>1?` · checked ${r.times} times, this is the latest`:""}</span></span>
      <span class="small" style="flex:1 1 220px">${r.cleared ? (r.meta && r.meta.s < LEVELS.length ? `Nothing serious is open. ${r.meta.s} of ${LEVELS.length} sign-offs done.` : "Nothing left to fix") : n ? `<b>${plural(n,"problem","problems")} ${r.meta?"open":"found"}.</b>${worst(r)?` Main check failed: ${esc(worst(r))}.`:""}` : "A person has to check this one."}</span>
      <span class="pill ${runPill(r)[0]}">${runPill(r)[1]}</span><button type="button" data-act="openRun" data-id="${r.id}">Open</button><button type="button" data-act="fileRemove" data-id="${r.id}" title="Take this file off the dashboard, for example a test">Remove</button></div>`; };
  return `
  ${scopeBoardHtml()}

  <div class="card ${waiting.length?"attn":""}"><div><h2>${waiting.length?`${plural(waiting.length,"file is","files are")} not ready to send`:"Every file is ready to send"}</h2><span class="small muted">${waiting.length?"These were checked and still have problems. Open one to see what to fix.":rs.length?"Nothing is waiting on you.":"Check your first file to see it here."}</span></div>
    ${waiting.slice(0,6).map(runRow).join("")}${waiting.length>6?`<a href="#history" class="small">And ${waiting.length-6} more in client history</a>`:""}</div>
  <div class="grid g4">
    <div class="card tile"><span class="l">Files checked</span><div class="row"><span class="n">${rs.length}</span></div><span class="small muted">${plural(all.length,"check","checks")} run in total</span></div>
    <div class="card tile"><span class="l">Ready to send</span><div class="row"><span class="n">${ready.length}</span></div><span class="small muted">${approved || toSign ? `${approved} approved · ${toSign} waiting for sign-off` : `${waiting.length} not ready yet`}</span></div>
    <div class="card tile"><span class="l">Problems still to fix</span><div class="row"><span class="n">${fmt(toFix)}</span></div><span class="small muted">${bySev.Critical} critical · ${bySev.Major} major${bySev.Verify?` · ${bySev.Verify} to verify`:""} · ${bySev.Minor} minor</span></div>
    <div class="card tile"><span class="l">Repeat problems</span><div class="row"><span class="n">${pf.length}</span>${pf.length?`<span class="pill crit">Needs an owner</span>`:`<span class="pill good">None</span>`}</div><span class="small muted">The same mistake in 3 or more checks</span></div>
  </div>
  <div class="grid g21">
    <div class="card">${ms.length >= 2 ? `<div><h2>Clean on the first check, by month</h2><span class="small muted">Share of items with no problem the first time a file was checked</span></div>
      ${lineChart("trend", ms.map(mLabel), series, "First-time pass rate by month")}
      <div class="legend">${series.map(s=>`<span><i class="dot" style="background:${s.color}"></i>${esc(s.name)}</span>`).join("")}</div>`
      : `<div><h2>Ready to send</h2><span class="small muted">Files with no serious problem left, newest first</span></div>${ready.length ? ready.slice(0,6).map(runRow).join("") : `<p class="muted">No file is ready yet. Fix the problems on a file and mark them resolved, and it moves here.</p>`}`}</div>
    <div class="card"><h2>Clients</h2>
      <div class="scroll"><table><thead><tr><th>Client</th><th>Files</th><th>Not ready</th><th>Last checked</th></tr></thead><tbody>
      ${board.map(b=>`<tr><td><span style="display:inline-flex;align-items:center;gap:7px"><i class="dot" style="background:${cColor(b.c)}"></i>${esc(b.c)}</span></td><td class="num">${b.n}</td><td class="num">${b.open?`<span class="pill crit">${b.open}</span>`:`<span class="pill good">0</span>`}</td><td class="num small">${esc(fmtD(b.last))}</td></tr>`).join("")}
      </tbody></table></div><a href="#history" class="small">Open client history and feedback</a></div>
  </div>
  <div class="grid g2">
    <div class="card"><div><h2>What goes wrong most</h2><span class="small muted">Problems found, by check, counting the latest check of each file</span></div>
      ${byCheck.length ? byCheck.slice(0,5).map(failRow).join("") + (byCheck.length > 5 ? `<details><summary class="small">Show all ${byCheck.length}</summary><div class="stack" style="gap:10px;margin-top:10px">${byCheck.slice(5).map(failRow).join("")}</div></details>` : "") : `<p class="muted">No problems on record.</p>`}</div>
    <div class="card"><h2>Repeat problems to act on</h2>
      ${pf.length ? pf.slice(0,5).map(p=>`<div class="row"><span><b>${esc(p.check.name)}</b><br><span class="small muted">${esc(p.client)}</span></span><span class="pill crit">${p.runs} of ${p.of} checks</span></div>`).join("")+`<a href="#failures" class="small">Open repeat problems</a>` : `<p class="muted">No mistake has come back three times for the same client.</p>`}</div>
  </div>`;
};

V.checks = () => { const core = S.checks.filter(c=>c.origin==="Core"), own = S.checks.filter(c=>c.origin!=="Core"), mx = Math.max(1,...S.checks.map(c=>failTotal(c.id)));
  const card = c => `<div class="card"><div class="row" style="align-items:flex-start;flex-wrap:nowrap"><div><h3>${esc(c.name)}</h3><span class="small muted">${c.type==="rule"?"Rule, same result every time":"AI check"} · ${sev(c.id)}</span></div><input type="checkbox" class="switch" id="on-${c.id}" data-toggle="${c.id}" ${c.on?"checked":""} aria-label="Active: ${esc(c.name)}"></div>
    <p class="small">${esc(c.how)}</p>
    <div class="row" style="flex-wrap:nowrap"><div style="flex:1"><div class="bar"><i class="data" style="width:${Math.round(failTotal(c.id)/mx*100)}%"></i></div></div><span class="small num"><b>${failTotal(c.id)}</b> caught</span></div>
    ${c.origin==="Core"?"":`<span class="pill warn" style="align-self:flex-start;white-space:normal">${esc(c.origin)}</span>`}</div>`;
  const table = rows => `<div class="scroll"><table><thead><tr><th>What must be true</th><th>How serious</th><th>Decided by</th><th>Caught so far</th></tr></thead><tbody>${rows.map(c=>`<tr><td>${esc(c[1])}</td><td><span class="pill ${SEVP[c[2]]}">${c[2]}</span></td><td class="small muted">${c[3]?"Rule, same result every time":"AI review"}</td><td class="num">${failTotal(c[0])}</td></tr>`).join("")}</tbody></table></div>`;
  return `
  <p class="muted" style="max-width:70ch">Every file is checked against this list. When a client catches something the tool missed, add it at the bottom of this page and it runs on every file from then on.</p>
  <div class="card"><h2>Checks on every file</h2><p class="small muted" style="max-width:75ch">These run on each row of a list and each part of a document.</p>
    ${table(ANY_CHECKS.map(c=>[c[0],c[1],c[2],c[0][0]==="R"]))}</div>
  <div class="card"><h2>Extra checks on a workbook with many tabs</h2><p class="small muted" style="max-width:75ch">A tracker with its strategy tabs is also checked as a whole: one tab against another, and the sheet against the live pages.</p>
    ${table(Object.keys(BOOK_CHECKS).sort((a,b)=>codeNum(a)-codeNum(b)).map(id=>[id,BOOK_CHECKS[id],SEV[id],true]))}</div>
  <div class="card"><h2>Extra checks by kind of deliverable</h2><p class="small muted" style="max-width:75ch">The tool works out what a file is and adds that list to the usual checks. You can correct it on the file itself before running, under “What kind of deliverable is this?”.</p>
    <div class="grid g2">${Object.entries(PLAYBOOKS).map(([k,pb])=>`<details class="group safe"><summary>${esc(pb.label)} <span class="muted num">(${pb.tests.length})</span></summary><div class="scroll" style="margin-top:10px"><table><thead><tr><th>What must be true</th><th>How serious</th></tr></thead><tbody>${pb.tests.map(t=>`<tr><td>${esc(t[1])}<br><span class="small muted">${esc(t[3])}</span></td><td><span class="pill ${SEVP[t[2]]}">${t[2]}</span></td></tr>`).join("")}</tbody></table></div></details>`).join("")}</div></div>
  <div class="card"><h2>Your own checks</h2><p class="small muted" style="max-width:75ch">${own.length?"Added by your team. Switch one off to stop it running.":"None yet. Add the first one below."}</p>
    ${own.length?`<div class="grid g3">${own.map(card).join("")}</div>`:""}</div>
  <form id="checkForm" class="card"><h2>Add your own check</h2><p class="small muted" style="max-width:75ch">Write a rule in your own words, or paste what a client complained about. It joins the checklist and runs on every file from then on. Example: “Every report must name the reporting period on the first page.”</p>
    <div class="grid g2"><label>Client<select id="ckClient">${S.clients.map(c=>`<option>${esc(c)}</option>`).join("")}</select></label><span></span></div>
    <label>Your rule, or what the client said<textarea id="ckText" required placeholder="The client pointed out that we recommended redirecting a page that is still running a paid campaign."></textarea></label>
    <div class="row"><span class="small muted" id="ckStatus">The AI turns what you write into a general test. Without AI the text is saved as the check, as written.</span><button class="primary" type="submit" id="ckBtn">Add check</button></div></form>
  <details class="group safe"><summary>Checks for a QC sheet of flags (${core.length})</summary><div class="group" style="margin-top:10px"><p class="small muted" style="max-width:75ch">These run only when the file is a sheet with a URL column and a Flag column.</p><div class="grid g3">${core.map(card).join("")}</div></div></details>`;
};

V.history = () => { if(!S.clients.includes(S.histClient)) S.histClient = S.clients[0]; const c = S.histClient, rs = runsFor(c);
  const used = everyCheck().filter(k => rs.some(r => r.fails[k.id])), max = Math.max(1,...used.map(k=>rs.reduce((s,r)=>s+(r.fails[k.id]||0),0)));
  const first = rs.length ? pct(rs[0].pass,rs[0].rows) : null, last = rs.length ? pct(rs[rs.length-1].pass,rs[rs.length-1].rows) : null;
  return `
  <div class="row" style="align-items:flex-end;justify-content:flex-start;gap:14px"><label style="min-width:240px">Client<select id="histClient">${S.clients.map(x=>`<option ${x===c?"selected":""}>${esc(x)}</option>`).join("")}</select></label>
    ${c && S.clients.length > 1 && api.kind!=="demo" ? `<details class="more"><summary>Merge with another client</summary><div class="card" style="margin-top:8px;max-width:560px"><p class="small muted">Use this when one client was typed two ways. Every check and note of <b>${esc(c)}</b> moves to the client you pick, and <b>${esc(c)}</b> comes off the list. This cannot be undone here.</p>
      <div class="row" style="justify-content:flex-start"><select id="mergeInto" aria-label="Move into" style="max-width:240px">${S.clients.filter(x=>x!==c).map(x=>`<option ${x===nearClient(c)?"selected":""}>${esc(x)}</option>`).join("")}</select><button type="button" data-act="mergeClient">Move everything from ${esc(c)}</button></div><span class="small" id="mergeStatus" role="status" style="color:var(--crit)"></span></div></details>` : ""}
    ${c && api.kind!=="demo" ? `<details class="more"><summary>Remove this client</summary><div class="card" style="margin-top:8px;max-width:560px"><p class="small muted">Takes <b>${esc(c)}</b> off every list, with ${plural(runsFor(c).length,"check","checks")} and ${plural(notesFor(c).length,"note","notes")} saved under it. Use it for a test client or a name typed by mistake. If the same work belongs to another client, merge instead of removing.</p>
      <div class="row" style="justify-content:flex-start"><button type="button" data-act="clientRemove">Remove ${esc(c)}</button></div><span class="small" id="removeStatus" role="status" style="color:var(--crit)"></span></div></details>` : ""}</div>
  ${newProjectHtml()}
  ${c && !settingUp() ? hubHtml(c) + scopeHtml(c) : ""}
  ${c && !settingUp() ? sourcesCard(c, "Everything past the first one costs money per call. Each one is only used when a file actually holds something it can check, and a source that is off is never called for this client. You can change these here or on the Check a file page, just before a run \u2014 it is the same setting.") : ""}
  ${c ? `<div class="card">
      <div class="stack" style="gap:3px"><h3 style="margin:0">Your Google account</h3>
      <p class="small muted" style="max-width:74ch">${S.google ? `The tool reads Search Console as <b>${esc(S.google.email||"you")}</b>, and only the properties that account can already open. Your connection is yours alone: nobody else on the team can read it.` : "Search Console will not work until you connect your own Google account. The tool then sees only the properties you can already open, and reads nothing else."}</p></div>
      <div class="row" style="justify-content:flex-start;gap:10px">${S.google
        ? `<button type="button" data-act="googleForget">Disconnect Google</button><button type="button" data-act="googleConnect">Connect a different account</button>`
        : `<button type="button" class="primary" data-act="googleConnect">Connect Google</button>`}</div>
      ${S.google ? "" : `<details class="small" style="margin-top:4px"><summary>Google refuses to connect?</summary>
        <div class="stack" style="gap:8px;margin-top:10px">
        <p class="small muted" style="max-width:74ch">These are the two things this site sends to Google. Each one must match Google Cloud letter for letter. Neither is a secret: both travel in the address bar every time anyone signs in.</p>
        ${S.gcfg ? (S.gcfg.error ? `<p class="small" style="color:var(--bad)">${esc(S.gcfg.error)}</p>` : `<dl class="kv">
          <dt>Client ID</dt><dd><code style="word-break:break-all">${esc(S.gcfg.clientId || "(not set in Vercel)")}</code><br><span class="small muted">Google Cloud \u2192 APIs &amp; Services \u2192 Credentials \u2192 OAuth 2.0 Client IDs. If no row is listed there, the client was never created.</span></dd>
          <dt>Redirect URI</dt><dd><code style="word-break:break-all">${esc(S.gcfg.redirectUri || "")}</code><br><span class="small muted">The same line must appear under Authorised redirect URIs on that client.</span></dd>
          <dt>Client secret</dt><dd>${S.gcfg.hasSecret ? "set" : "<b>not set in Vercel</b>"}<br><span class="small muted">The secret itself is never shown.</span></dd></dl>`)
        : `<div><button type="button" data-act="googleCheck">Show what this site is set up with</button></div>`}
        </div></details>`}</div></div>

  <form id="profileForm" class="card"><div class="stack" style="gap:4px"><h2>What the tool should know about ${esc(c)}</h2><p class="small muted">Official brand and product names, the correct website, competitors, things this client has objected to before. The AI reads this on every check for this client.</p></div>
    <textarea id="profileText" maxlength="2000" placeholder="Example: Two separate sites. Product names are always written in capitals. Never recommend deleting model pages. The client checks every title change against the brand sheet.">${esc((S.profiles||{})[c]||"")}</textarea>
    <div class="row"><span class="small muted" id="profileStatus" role="status">Do not paste passwords or anything confidential here.</span><button type="submit">Save</button></div></form>`:""}
  ${rs.length ? `<div class="grid g21">
    <div class="card"><div class="row"><div><h2>${esc(c)}: clean on the first check</h2><span class="small muted">Share of items with no problem. One point per check.</span></div>${rs.length>1?`<span class="pill ${last>=first?"good":"crit"}">${last>=first?"Up":"Down"} ${Math.abs(last-first)} points since the first check</span>`:""}</div>
      ${lineChart("hist", rs.map(r=>fmtD(r.date,true)), [{name:c,color:cColor(c),pts:rs.map(r=>pct(r.pass,r.rows))}], "First-time pass rate per run for "+c)}</div>
    <div class="card"><h2>Problems by check</h2>
      ${used.length ? used.map(k=>{const n=rs.reduce((s,r)=>s+(r.fails[k.id]||0),0);return `<div class="stack" style="gap:4px"><div class="row"><span>${esc(k.name)}</span><b class="num">${n}</b></div><div class="bar"><i class="data" style="width:${Math.round(n/max*100)}%"></i></div></div>`}).join("") : `<p class="muted">No problems on record.</p>`}</div></div>
  <div class="card"><h2>Every check of this client's files</h2><div class="scroll"><table><thead><tr><th>Date</th><th>File</th><th>Items</th><th>Clean first time</th><th>Checks that failed</th><th>Checked by</th><th>Decision</th><th></th></tr></thead><tbody>
    ${rs.slice().reverse().map(r=>`<tr><td class="num">${esc(fmtD(r.date))}</td><td>${esc(r.name)}</td><td class="num">${r.rows}</td><td class="num">${r.pass} (${pct(r.pass,r.rows)}%)</td><td class="small">${Object.entries(r.fails).filter(([,n])=>n).map(([id,n])=>`${esc((chk(id)||{}).name||id)} × ${n}`).join("<br>")||"None"}</td><td class="small muted">${esc(r.by||"")}</td><td><span class="pill ${runPill(r)[0]}">${runPill(r)[1]}</span></td><td><button type="button" data-act="openRun" data-id="${r.id}">Open</button> <button type="button" data-act="runRemove" data-id="${r.id}" title="Take this check out of the history and the numbers, for example a test">Remove</button></td></tr>`).join("")}
  </tbody></table></div></div>` : `<div class="card"><p class="muted">Nothing has been checked for this client yet. <a href="#gate">Check one of its files.</a></p></div>`}`;
};

// The same view by person: what each person's files keep failing on the first time they are checked.
// Only a file's first check counts, because later checks of the same file show the fixes, not the habit.
function peopleStats(){ const first = {}; S.runs.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))).forEach(r => { if(!r.by) return; const k = r.client+"|"+r.name; if(!first[k]) first[k] = r; });
  const by = {}; Object.values(first).forEach(r => { (by[r.by] = by[r.by] || []).push(r); });
  return Object.entries(by).map(([name, rs]) => { const count = r => Object.entries(r.fails||{}).filter(([id]) => chk(id)).reduce((a,[,v])=>a+(Number(v)||0),0);
    const per = rs.map(count), avg = per.reduce((a,b)=>a+b,0) / rs.length, clean = per.filter(n=>!n).length;
    const hits = {}; rs.forEach(r => Object.entries(r.fails||{}).forEach(([id,v]) => { if(chk(id) && v > 0) hits[id] = (hits[id]||0) + 1; }));
    const top = Object.entries(hits).filter(([,n]) => n >= 2).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([id,n]) => ({check:chk(id), files:n}));
    let trend = 0; if(rs.length >= 4){ const h = Math.floor(rs.length/2), a = per.slice(0,h), b = per.slice(-h), m = x => x.reduce((p,q)=>p+q,0)/x.length; trend = m(b) - m(a); }
    return {name, files:rs.length, avg, clean, top, trend, last:rs[rs.length-1].date}; }).sort((a,b)=>b.files-a.files); }
function peopleHtml(){ const ps = peopleStats(); if(!ps.length) return "";
  const one = p => `<div class="card person"><div class="row" style="align-items:flex-start"><div><h2>${esc(p.name)}</h2><span class="small muted">${plural(p.files,"file","files")} checked · last on ${esc(fmtD(p.last))}</span></div>
      ${p.trend <= -0.5 ? `<span class="pill good">Getting better</span>` : p.trend >= 0.5 ? `<span class="pill warn">More problems lately</span>` : ""}</div>
    <div class="row" style="justify-content:flex-start;gap:22px"><span><b class="num big">${p.avg < 10 ? p.avg.toFixed(1) : Math.round(p.avg)}</b><br><span class="small muted">problems per file, first check</span></span><span><b class="num big">${p.clean}</b><br><span class="small muted">${p.clean===1?"file":"files"} clean the first time</span></span></div>
    ${p.top.length ? `<div class="stack" style="gap:10px">${p.top.map(t => `<div><p class="small"><b>${esc(t.check.name)}</b> <span class="muted">· in ${t.files} of ${p.files} files</span></p><p class="small muted">${esc(PROCFIX[t.check.id] || t.check.how || "")}</p></div>`).join("")}</div>`
      : `<p class="small muted">No check has failed in more than one of ${p.name.split(" ")[0]}'s files.</p>`}</div>`;
  return `<h2 style="margin:28px 0 4px">By person</h2><p class="muted small" style="max-width:72ch;margin:0 0 12px">What each person's files fail on the first time they are checked. Use it to coach, not to rank: a file's later checks are left out, so the numbers show the habit, not the fix. Names come from whoever ran the first check.</p>
    <div class="grid g2">${ps.map(one).join("")}</div>`; }
V.failures = () => { const pf = processFailures();
  return `
  <p class="muted" style="max-width:70ch">When the same check fails in three or more checks for one client, the cause is the process, not one person's mistake. Each one gets a fix and a status.</p>
  ${pf.length ? `<div class="grid g2">${pf.map(p=>{const st=S.proc[p.key]||"Open";return `<div class="card verdict ${st==="Fixed"?"pass":st==="Fix agreed"?"fix":"false_flag"}"><div class="row" style="align-items:flex-start"><div><h2>${esc(p.check.name)}</h2><span class="small muted"><i class="dot" style="background:${cColor(p.client)}"></i> ${esc(p.client)}</span></div><label style="min-width:130px">Status<select data-proc="${esc(p.key)}" id="pr-${esc(p.check.id)}-${S.clients.indexOf(p.client)}">${["Open","Fix agreed","Fixed"].map(s=>`<option ${s===st?"selected":""}>${s}</option>`).join("")}</select></label></div>
    <div class="row" style="justify-content:flex-start;gap:22px"><span><b class="num" style="font:700 22px var(--display)">${p.runs} of ${p.of}</b><br><span class="small muted">checks it failed in</span></span><span><b class="num" style="font:700 22px var(--display)">${p.rows}</b><br><span class="small muted">problems</span></span></div>
    <p class="small"><b>Likely cause and fix.</b> ${esc(PROCFIX[p.check.id] || "This error keeps coming back after it was first caught. Add the check to the QC template so it is done before the sheet reaches review.")}</p></div>`}).join("")}</div>` : `<div class="card"><p class="muted">No check has failed three times for the same client.</p></div>`}
  ${peopleHtml()}`;
};

/* ---------- check a sheet ---------- */
const SAMPLE_ROWS = [
  {url:"/blog/weekend-getaways-near-mumbai",flag:"No stay section",rec:"Add a stay section",snap:"H2s: Lonavala | Alibaug | Igatpuri | Where to stay: our villas near Mumbai | FAQs",sessions:4200},
  {url:"/blog/monsoon-treks-maharashtra",flag:"Thin content, under 600 words",rec:"Move the post to Draft until it is rewritten",snap:"Word count 540. Indexed. Ranks for monsoon treks near pune.",sessions:3100},
  {url:"/blog/villa-vs-hotel",flag:"Missing FAQ section",rec:"Add 4 to 5 FAQs from People Also Ask",snap:"H2s: Privacy | Cost per head | Food | Who should pick what | Final word",sessions:900},
  {url:"/blog/goa-in-december",flag:"Outdated year in title (2024)",rec:"Update the title to the current year",snap:"Title: Goa in December 2026: weather, parties and stays",sessions:5400},
  {url:"/blog/pet-friendly-villas-lonavala",flag:"Duplicate topic, cannibalises /blog/pet-friendly-stays",rec:"Noindex this post",snap:"Both URLs rank for pet friendly villas lonavala. This URL ranks 6, the other ranks 14.",sessions:2600},
  {url:"/blog/coorg-coffee-estates",flag:"No internal links to property pages",rec:"Add 2 to 3 links to Coorg villa pages",snap:"Internal links: /blog/coorg-itinerary, /blog/monsoon-in-coorg",sessions:1200},
  {url:"/blog/new-year-villas",flag:"Meta description missing",rec:"Write a meta description",snap:"Meta description: Ring in the new year at a private villa with a pool, a chef and space for the whole group.",sessions:1900},
  {url:"/blog/udaipur-lake-view-stays",flag:"Broken images",rec:"Delete the post",snap:"3 of 9 images return 404. Indexed.",sessions:1800}
];
const VORDER = ["false_flag","fix","manual","pass"];
const VHEAD = {
  false_flag:["Remove these rows","The live page or the evidence contradicts the flag. Sending these costs credibility."],
  fix:["Fix before sending","The row is not safe to send as written."],
  manual:["Verification required","The gate could not decide these rows from the evidence. A person has to check them."],
  pass:["Safe to send","Nothing here holds the row back. Minor notes are worth a look."]
};
const STAMP = {pass:"Pass",fix:"Fix",false_flag:"False flag",manual:"Verify"};
const plural = (n, one, many) => `${n} ${n===1?one:many}`;
function fullUrl(row){ const sh = S.sheet; try{ if(/^https?:\/\//i.test(row.url)) return new URL(row.url).toString(); if(sh.baseUrl) return new URL(row.url, sh.baseUrl).toString(); }catch(e){} return ""; }
function pageLine(x){
  if(x.page && x.page.ok) return `Read just now.${x.page.title?` Title: “${esc(x.page.title)}”.`:""} ${fmt(x.page.words)} words.${/JavaScript/.test(x.page.note)?" The page returned very little HTML, so it may build its content with JavaScript.":""}`;
  if(x.page) return `Could not be read: ${esc(x.page.note)}.`;
  if(S.sheet.sample) return "Not opened. Sample rows are fictional and have no live site, so the gate used the evidence written in the sheet.";
  return api.kind==="demo" ? "Not opened. This preview cannot open websites; the hosted tool reads each live page." : "Not opened, because the row has no full URL.";
}
function exhibit(x, row, v){ const u = fullUrl(row), all = Object.entries(x.res).filter(([,r])=>r.s!=="pass");
  // When the AI did not run at all, say so once instead of once per check.
  const noAi = all.filter(([,r])=>r.s==="skip" && /^AI (check did not run|is not connected)/.test(r.note||"")), shown = all.filter(e=>!noAi.includes(e));
  const bad = v==="false_flag" ? shown.filter(([id])=>id==="C1") : shown, more = v==="false_flag" ? shown.filter(([id])=>id!=="C1") : [];
  const line = ([id,r]) => `<li><span class="${r.s==="fail"?"failed":"undecided"}">${r.s==="fail"?`Failed · ${sev(id)}`:"Verification required"}:</span> ${RULE[id]?`<span class="mono">${RULE[id]}</span> `:""}${esc((chk(id)||{}).name||id)}${r.note?`. ${esc(r.note)}`:""}${r.s==="fail"?` <span class="src ${srcOf(id,r)}">${SRC[srcOf(id,r)]}</span>`:""}</li>`;
  return `<article class="exhibit ${v}${x.done?" done":""}">
    <header><span class="rowno">ROW ${String(row.id).padStart(2,"0")}</span><span class="mono url">${/^https:\/\//.test(u)?`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(row.url)}</a>`:esc(row.url)}</span>${x.done?`<span class="pill good">Resolved</span>`:""}<span class="stamp ${v}">${v==="pass" && bad.length ? "Pass with notes" : STAMP[v]}</span></header>
    <div class="cols">
      <div><h4>What the sheet says</h4><p><b>Flag.</b> ${esc(row.flag)}</p><p><b>Recommendation.</b> ${esc(row.rec||"None given")}</p>${Number(row.sessions)?`<p class="small muted num">${fmt(row.sessions)} sessions a month</p>`:""}</div>
      <div><h4>What the gate found</h4><p>${pageLine(x)}</p>
        ${x.res.C1 && x.res.C1.s==="pass" && x.res.C1.fact?`<p><span class="src page">Verified on the live page</span> The flag is true. ${esc(x.res.C1.fact)}</p>`:""}
        ${bad.length ? `<ul class="clean">${bad.map(line).join("")}</ul>` : noAi.length ? "" : `<p class="small muted">All ${Object.keys(x.res).length} checks passed.</p>`}
        ${more.length?`<details><summary class="small muted">${plural(more.length,"more note","more notes")} on this row</summary><ul class="clean" style="margin-top:6px">${more.map(line).join("")}</ul></details>`:""}
        ${noAi.length?`<p class="small muted">${plural(noAi.length,"AI check","AI checks")} did not run for this row, so a person has to verify: ${noAi.map(([id])=>esc((chk(id)||{}).name||id)).join("; ")}.</p>`:""}</div>
    </div>
    ${x.objection||x.evidence?`<footer>${x.objection?`<p><b>The client will ask:</b> ${esc(x.objection)}</p>`:""}${x.evidence?`<p><b>Do this:</b> ${esc(x.evidence)}</p>`:""}</footer>`:""}
    ${!x.done && (v==="fix"||v==="manual")?`<div class="acts noprint"><button type="button" data-act="markFixed" data-id="${x.id}">Mark resolved</button></div>`:""}
  </article>`; }
function reportHtml(){ const sh = S.sheet, res = sh.results, vs = res.map(verdict), c = k => vs.filter(v=>v===k).length, items = reportItems(), d = decision();
  const nChecks = res.length ? Object.keys(res[0].res).length : 0;
  const risk = res.filter(x=>!x.done && x.res.C2 && x.res.C2.s==="fail").reduce((s,x)=>{const r=sh.rows.find(y=>y.id===x.id);return s+(r?Number(r.sessions)||0:0)},0);
  const read = res.filter(x=>x.page && x.page.ok).length;
  const said = [c("false_flag")?`${plural(c("false_flag"),"row is","rows are")} wrong and should be removed`:"", c("fix")?`${plural(c("fix"),"row needs","rows need")} a fix`:"", c("manual")?`${plural(c("manual"),"row needs","rows need")} a person to check`:"", c("pass")?`${plural(c("pass"),"row is","rows are")} safe`:""].filter(Boolean).join(". ");
  const hasCrit = x => !x.done && rowItems(x).some(i=>!i.done && i.sev==="Critical");
  const known = ["all","critical","false_flag","fix","manual","pass"], flt = known.includes(S.reportFilter) ? S.reportFilter : "all", keep = o => flt==="all" || (flt==="critical" ? hasCrit(o.x) : o.v===flt);
  const notes = res.filter((x,i)=>vs[i]==="pass" && Object.values(x.res).some(r=>r.s==="fail")).length, onPage = res.filter(x=>x.res.C1 && x.res.C1.src==="page").length;
  const chips = [["all","All rows",res.length],["critical","Critical",res.filter(hasCrit).length],["false_flag","False flags",c("false_flag")],["fix","Fix",c("fix")],["manual","Verify",c("manual")],["pass","Safe",c("pass")]];
  const groups = VORDER.map(k => { const list = res.map((x,i)=>({x,v:vs[i]})).filter(o=>o.v===k && keep(o)); if(!list.length) return "";
    const cards = list.map(o=>{const row=sh.rows.find(y=>y.id===o.x.id); return row?exhibit(o.x,row,o.v):""}).join("");
    const head = `<header><h2>${VHEAD[k][0]} <span class="muted num">(${list.length})</span></h2><span class="small muted">${VHEAD[k][1]}</span></header>`;
    return k==="pass" ? `<details class="group safe" ${flt==="pass"?"open":""}><summary>${VHEAD[k][0]} (${list.length})${notes?`, ${notes} with minor notes`:""}. Show these rows</summary><div class="group" style="margin-top:10px">${cards}</div></details>` : `<section class="group">${head}${cards}</section>`; }).join("");
  return headHtml({d, items, gate:true, clean:[res.filter((x,i)=>vs[i]==="pass" || x.done).length, res.length, "rows with no serious problem"], actions:actionsHtml(),
      line:`${said}.${risk?` ${fmt(risk)} sessions a month are at risk in the open rows.`:""}`})
    + (d.cleared ? signHtml() : "")
    + `<div class="chips noprint" role="group" aria-label="Show rows">${chips.map(ch=>`<button type="button" class="${flt===ch[0]?"on":""}" data-act="filter" data-id="${ch[0]}" ${ch[2]||ch[0]==="all"?"":"disabled"}>${ch[1]} <span class="num">${ch[2]}</span></button>`).join("")}</div>`
    + (groups || `<p class="note">No rows match this filter.</p>`)
    + howHtml(`${plural(res.length,"row","rows")} checked against ${plural(nChecks,"check","checks")}. ${api.kind==="demo"||sh.sample?"":`${read} of ${res.length} live pages read. `}${sh.mode==="ai"?"Fixed rules and AI checks ran.":"Fixed rules ran. AI checks did not run."}${onPage?` ${plural(onPage,"flag was","flags were")} settled by facts read from the live page, with no AI involved.`:""}`)
    + (d.cleared ? "" : signHtml()); }
V.gate = () => { const sh = S.sheet, n = sh.rows.length, act = S.checks.filter(c=>c.on).length;
  const needBase = n && !sh.sample && api.kind!=="demo" && sh.rows.some(r=>!/^https?:\/\//i.test(r.url));
  return `
  <div class="card noprint"><div class="stack" style="gap:4px"><h2>Add the file your team is about to send</h2><p class="muted">The tool reads it, runs the whole checklist and tells you what to fix before the client sees it.</p></div>
    <div class="grid g2"><label>Client<input id="impClient" data-sheet="client" value="${esc(sh.client)}" list="clientList" placeholder="Client name, for example goSTOPS" autocomplete="off"><datalist id="clientList">${S.clients.map(c=>`<option value="${esc(c)}">`).join("")}</datalist></label>
      <label>File name<input id="impName" data-sheet="name" value="${esc(sh.name)}" placeholder="Blog content, December"></label></div>
    <p class="small" id="clientHint" ${nearClient(sh.client)?"":"hidden"}>${clientHint(sh.client)}</p>
    <form id="linkForm" class="linkrow"><input id="impLink" type="url" inputmode="url" autocomplete="off" placeholder="Paste a Google Sheets, Docs, Slides, Drive, SharePoint or OneDrive link" aria-label="Link to the file" value="${esc(sh.link||"")}"><button class="primary" type="submit" id="linkBtn">Open it</button></form>
    <label class="drop" id="dropZone"><span><b>Or drop a file here</b>, or <u>choose one</u> from your computer</span><small>Excel, Word, PowerPoint, PDF, CSV or text</small><input class="vh" type="file" id="impFile" accept=".csv,.tsv,.xlsx,.xls,.docx,.pptx,.txt,.md,.doc,.ppt,.pdf"></label>
    <p class="small muted" id="impStatus" role="status">A Google file must be shared as “Anyone with the link can view”, and so must the documents it links to.</p>
    <div class="row" style="justify-content:flex-start;gap:16px"><button type="button" class="link" data-act="togglePaste">${S.showPaste?"Hide the paste box":"Paste text or rows instead"}</button><button type="button" class="link" data-act="loadSample">Try a sample</button><a href="#guide" class="small">How it works</a></div>
    ${S.showPaste?`<label>Rows copied from a sheet (with the header row), or the text of any document<textarea id="impPaste"></textarea></label><div><button type="button" data-act="importPaste">Use this</button></div>`:""}
  </div>
  ${sh.client && api.kind !== "demo" && (sh.kind === "book" || sh.kind === "any" || n) && !(sh.findings || sh.results)
    ? sourcesCard(sh.client, "What this run may reach for outside this file. A source that is off is never called. This is the same setting as on the Clients page, so a change here holds for the next run too.")
    : ""}
  ${sh.kind==="book" ? bookCard() : sh.kind==="any" ? anyCard() : n ? `<div class="card noprint"><div class="row"><div><h2>${esc(sh.name||"Untitled file")}</h2><span class="small muted">${esc(sh.client||"No client set")} · ${plural(n,"row","rows")} loaded</span></div><button class="primary" type="button" data-act="runGate" id="runGate">${sh.results?"Run the QC again":"Run the QC"}</button></div>
    ${S.importNote?`<p class="note">${esc(S.importNote)}</p>`:""}
    ${needBase?`<label>These rows have paths, not full URLs. Which website are they on?<input id="impBase" data-sheet="baseUrl" type="url" value="${esc(sh.baseUrl)}" placeholder="https://www.example.com"></label>`:""}
    <p class="small" id="gateStatus" role="status" style="color:var(--crit);min-height:0"></p>
    <div id="gateProg" class="stack" style="gap:6px" hidden><div class="bar"><i id="gateBar" class="data" style="width:0%"></i></div><span class="small muted" id="gateProgText" role="status"></span></div>
    <details><summary>Show the ${plural(n,"row","rows")}</summary><div class="scroll" style="margin-top:8px"><table><thead><tr><th>URL</th><th>Flag</th><th>Recommendation</th><th>Evidence in the sheet</th><th>Sessions / month</th></tr></thead><tbody>
      ${sh.rows.map(r=>`<tr><td class="mono">${esc(r.url)}</td><td>${esc(r.flag)}</td><td>${esc(r.rec)}</td><td class="small muted">${esc(r.snap)}</td><td class="num">${fmt(r.sessions)}</td></tr>`).join("")}
    </tbody></table></div></details>
    <details><summary>Add Search Console clicks (optional)</summary><label style="margin-top:8px;max-width:440px">Upload the Pages export from Search Console. Sessions in each row are replaced with clicks for that URL.<input type="file" id="gscFile" accept=".csv,.xlsx,.xls"></label></details>
  </div>` : ""}
  ${sh.kind==="book" ? (sh.findings ? bookReportHtml() : "") : sh.results ? (sh.kind==="any" ? anyReportHtml() : reportHtml()) : ""}`;
};

const COLUMNS_MISSING = "This workspace is missing a column. In Supabase \u2192 SQL Editor \u2192 New query, run this once, then reload:\n\nalter table public.clients add column if not exists brand jsonb;\nalter table public.clients add column if not exists sources jsonb;\nalter table public.clients add column if not exists account_manager text;\nalter table public.clients add column if not exists finance_email text;\nalter table public.clients add column if not exists payment_terms int;\nalter table public.clients add column if not exists currency text;\nnotify pgrst, 'reload schema';";

/* ---------- setting a project up ----------
   A client used to come into being sideways, the first time somebody typed a name on the Check a file
   page, with nothing attached to it. The decisions that belong at the start — what the brand is, what
   the tool may reach for it, whose Google account reads its Search Console — then had to be found on
   another page later, which mostly meant never. They are asked here, once, at the start. */
const newDraft = () => (S.draft = S.draft || {name:"", site:"", location:"", terms:""});
function draftSet(k, v){ const d = newDraft(), was = String(d.name||"").trim().length >= 2;
  d[k] = v;
  // Redrawing inside a blur handler pulls the DOM out from under the browser, so it waits a frame.
  if(k === "name" && (String(v||"").trim().length >= 2) !== was) renderSoon();
}
// While a project is being set up, that is the whole page: two sets of switches on one screen, one
// for the draft and one for the client below it, is a trap.
const settingUp = () => String((S.draft||{}).name||"").trim().length >= 2;
async function projectCreate(btn){ const d = newDraft(), name = String(d.name||"").trim();
  if(name.length < 2) return setStatus("#newStatus", "Give the project a name first.");
  if(S.clients.some(c => c.toLowerCase() === name.toLowerCase())) return setStatus("#newStatus", `${name} is already set up. Pick it from the list above.`);
  if(btn) btn.disabled = true; setStatus("#newStatus", "");
  const brand = {}; ["site","location","terms"].forEach(k => { if(String(d[k]||"").trim()) brand[k] = String(d[k]).trim(); });
  try{ const row = await api.insert("clients", Object.assign({name},
      Object.keys(brand).length ? {brand} : {}, (S.sources||{})[name] ? {sources:S.sources[name]} : {}));
    S.clientIds[name] = row.id; if(!S.clients.includes(name)) S.clients.push(name);
    S.clients.sort((a,b) => a.localeCompare(b)); S.brands = S.brands || {}; S.brands[name] = brand;
    S.histClient = name; S.draft = null; toast(`${name} is set up.`); render(); }
  catch(e){ setStatus("#newStatus", /column|schema|brand|sources/i.test(e.message) ? COLUMNS_MISSING : "Could not save: " + e.message); }
  if(btn) btn.disabled = false; }
const NEW_FIELDS = [
  {k:"name", label:"Project or client name", ph:"MG Motors", what:"What the team will call it. Use the same name when checking a file for them."},
  {k:"site", label:"Website", ph:"https://www.mgmotor.co.in", what:"Search Console looks for its property here."},
  {k:"location", label:"Market", ph:"India", what:""},
  {k:"terms", label:"Brand terms", ph:"MG, MG Motor, MG Motors", what:"Every way people search for this brand, separated by commas. Branded and non-branded figures are checked against Search Console with these."}];
function newProjectHtml(){ const d = newDraft(), name = String(d.name||"").trim(), ready = name.length >= 2;
  const body = `<div class="stack" style="gap:4px">
    <p class="small muted" style="max-width:78ch">Three things are settled once, here, instead of being found on another page later: what the brand is, what the tool may reach for it, and whose Google account reads its Search Console.</p>
    <div class="grid g2" style="margin-top:10px">${NEW_FIELDS.map(f => `<label>${esc(f.label)}
      <input type="text" data-act="draftSet" data-id="${f.k}" value="${esc(d[f.k]||"")}" placeholder="${esc(f.ph)}" maxlength="200">
      ${f.what ? `<span class="small muted">${esc(f.what)}</span>` : ""}</label>`).join("")}</div>
    ${ready ? sourcesCard(name, "What the tool may reach for this client. Everything past the first one costs money per call, so all of them start off. You can change any of this later on this page or just before a run.")
      : `<p class="small muted" style="margin-top:12px">Name it, and the data sources and the Google connection appear here to set before the first run.</p>`}
    ${ready && !S.google ? `<div class="card" style="background:var(--bg);box-shadow:none"><div class="stack" style="gap:6px">
      <b>Your Google account</b><p class="small muted" style="max-width:70ch">Search Console cannot be switched on until you connect your own Google account. The tool then sees only the properties you can already open, and reads nothing else.</p>
      <div><button type="button" class="primary" data-act="googleConnect">Connect Google</button></div></div></div>` : ""}
    <div class="row" style="justify-content:flex-start;gap:10px;margin-top:12px">
      <button type="button" class="primary" data-act="projectCreate" ${ready ? "" : "disabled"}>Set up ${ready ? esc(name) : "this project"}</button>
      ${d.name ? `<button type="button" data-act="draftClear">Clear</button>` : ""}</div>
    <span class="small mono" id="newStatus" role="status" style="color:var(--crit);white-space:pre-wrap"></span></div>`;
  return S.clients.length
    ? `<div class="card"><details class="more"${d.name ? " open" : ""}><summary>Set up a new project</summary><div style="margin-top:12px">${body}</div></details></div>`
    : `<div class="card"><h2>Set up your first project</h2>${body}</div>`; }

/* ---------- what each client is owed this month ----------
   The tool could say a file was bad. It could not say the file never arrived. Four blogs were
   promised and two were written, and nothing anywhere asks the question. The promise is written on
   the client once, in the words the team already uses, and counted off as the month goes. */
const MONTH_NAME = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const perNow = () => String(today()).slice(0, 7);
const perName = p => { const [y, m] = String(p).split("-").map(Number); return (MONTH_NAME[m-1] || p) + " " + y; };
const perList = () => { const out = [], d = new Date();
  for(let i = 0; i < 4; i++){ out.push(d.toISOString().slice(0, 7)); d.setUTCMonth(d.getUTCMonth() - 1); } return out; };
const perEnded = p => p < perNow();
// Days gone in a month, as a fraction. Used only to decide when being behind is worth saying.
const perThrough = p => { if(perEnded(p)) return 1; if(p > perNow()) return 0;
  const [y, m] = p.split("-").map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Number(String(today()).slice(8, 10)) / last; };
// "Content strategy 10", "Backlinks - 20", "Guest posts: 5" all mean the same thing.
const parseScope = t => String(t || "").split(/[\n;]+/).map(l => {
  const m = String(l).match(/^\s*(.+?)[\s:\u2014\u2013-]*(\d{1,4})\s*$/); if(!m) return null;
  const name = m[1].trim().replace(/[\s:\u2014\u2013-]+$/, "");
  return name.length >= 2 && Number(m[2]) > 0 ? {name, target:Number(m[2])} : null; }).filter(Boolean).slice(0, 15);
const owedOf = client => parseScope(brandOf(client).scope);
const scopeDone = (client, period) => (brandOf(client).done || {})[period] || {};
// Where a client stands this month: every promised thing, how much of it is there, what is short.
function scopeState(client, period){ const items = owedOf(client), done = scopeDone(client, period);
  const rows = items.map(x => { const n = Number(done[x.name]) || 0;
    return {name:x.name, target:x.target, done:n, left:Math.max(0, x.target - n)}; });
  const short = rows.filter(r => r.left > 0);
  return {rows, short, complete:rows.length - short.length,
    // Behind only counts once enough of the month has gone that it could have been done.
    behind: short.filter(r => r.done / r.target < perThrough(period) - 0.15)}; }
async function setScopeDone(client, period, name, n){ const id = S.clientIds[client]; if(!id) return;
  const b = Object.assign({}, brandOf(client)), done = Object.assign({}, b.done || {});
  const m = Object.assign({}, done[period] || {});
  if(Number(n) > 0) m[name] = Number(n); else delete m[name];
  done[period] = m; b.done = done; S.brands = S.brands || {}; S.brands[client] = b; renderSoon();
  try{ await api.update("clients", id, {brand:b}); }
  catch(e){ setStatus("#hubStatus", /column|schema|brand/i.test(e.message) ? COLUMNS_MISSING : "Could not save: " + e.message); } }
function scopeHtml(client){ const items = owedOf(client);
  const period = S.scopePer && perList().indexOf(S.scopePer) >= 0 ? S.scopePer : perNow();
  if(!items.length) return `<div class="card"><div class="stack" style="gap:4px"><h2>What ${esc(client)} is owed each month</h2>
    <p class="small muted" style="max-width:76ch">Nothing is written down yet, so the tool cannot tell you what is missing \u2014 only whether what arrived was any good. Put the month's promise in the box below the brand, one line each: <span class="mono">Content strategy 10</span>, <span class="mono">Backlinks 20</span>, <span class="mono">Guest posts 5</span>.</p></div></div>`;
  const st = scopeState(client, period), ended = perEnded(period);
  return `<div class="card"><div class="stack" style="gap:4px">
    <div class="row"><h2>${esc(perName(period))}</h2>
      <label class="small" style="min-width:170px">Month<select id="scopePer">${perList().map(p => `<option value="${p}" ${p === period ? "selected" : ""}>${esc(perName(p))}</option>`).join("")}</select></label></div>
    <p class="small muted">${st.short.length
      ? ended ? `${esc(perName(period))} is over and ${plural(st.short.length, "thing was", "things were")} short of what was promised.`
        : `${st.complete} of ${items.length} done. Type the number as the work goes out.`
      : `Everything promised for ${esc(perName(period))} is there.`}</p>
    <div class="stack" style="gap:0;margin-top:6px">${st.rows.map(r => { const pc = Math.min(100, Math.round(r.done / r.target * 100));
      const late = ended ? r.left > 0 : st.behind.some(x => x.name === r.name);
      return `<div class="srcrow" style="cursor:default;align-items:center">
        <input type="number" min="0" max="9999" value="${r.done}" data-act="scopeSet" data-id="${esc(r.name)}" aria-label="${esc(r.name)} done" style="width:84px;flex:none">
        <span class="what"><span class="nm"><b>${esc(r.name)}</b>
          <span class="pill ${r.left ? (late ? "crit" : "neutral") : "good"}">${r.done} of ${r.target}</span>
          ${r.left ? `<span class="small muted">${r.left} ${ended ? "never came" : "to go"}</span>` : ""}</span>
        <span style="height:6px;border-radius:999px;background:var(--line);overflow:hidden;max-width:360px">
          <span style="display:block;height:6px;width:${pc}%;background:var(--${r.left ? (late ? "crit" : "violet") : "good"})"></span></span></span></div>`; }).join("")}</div>
    </div></div>`; }
// The same question across every client, for the dashboard: who is short, and by how much.
function scopeAll(){ const period = perNow();
  return (S.clients || []).map(c => ({client:c, period, st:scopeState(c, period)}))
    .filter(x => x.st.rows.length).sort((a, b) => b.st.behind.length - a.st.behind.length); }
function scopeBoardHtml(){ const all = scopeAll(); if(!all.length) return "";
  const behind = all.filter(x => x.st.behind.length);
  return `<div class="card"${behind.length ? ' style="border-left:4px solid var(--crit)"' : ""}><div class="stack" style="gap:4px">
    <h2>What clients are owed this month</h2>
    <p class="small muted">${behind.length ? `${plural(behind.length, "client is", "clients are")} behind on what was promised for ${esc(perName(perNow()))}.`
      : `Every client is on track for ${esc(perName(perNow()))}.`}</p>
    <div class="scroll" style="margin-top:8px"><table><thead><tr><th>Client</th><th>Done</th><th>Short of the promise</th></tr></thead><tbody>
      ${all.map(x => `<tr><td><b>${esc(x.client)}</b></td>
        <td class="small">${x.st.complete} of ${x.st.rows.length}</td>
        <td class="small">${x.st.short.length
          ? x.st.short.map(r => `${esc(r.name)} <b>${r.left} to go</b>`).join(" \u00b7 ")
          : "<span class=\"muted\">Nothing</span>"}</td></tr>`).join("")}
    </tbody></table></div></div></div>`; }

/* ---------- the client, in one place ----------
   Three tools shared a login and nothing else: one knew the files, one the months, one the invoices,
   and none of them knew the client. What was missing was not another module but the record they all
   point at. Brand facts are kept once, and everything that needed them reads them from here: the AI
   that checks a file, and the Search Console check that could not tell branded from the rest. */
const BRAND_FIELDS = [
  {k:"site", label:"Website", ph:"https://www.mgmotor.co.in", what:"The address the work is for. Search Console looks for its property here."},
  {k:"location", label:"Market", ph:"India", what:"Where the client sells. A ranking means nothing without it."},
  {k:"sells", label:"What they sell", ph:"Cars and EVs, sold through dealerships", area:true, what:""},
  {k:"terms", label:"Brand terms", ph:"MG, MG Motor, MG Motors, एमजी", what:"Every way people search for this brand, separated by commas. The Search Console check uses these to tell branded from non-branded."},
  {k:"rivals", label:"Competitors", ph:"Tata, Hyundai, Mahindra", what:"Named in a deliverable, these are flagged \u2014 except in a competitor analysis, where naming them is the job."},
  {k:"banned", label:"Words never to use", ph:"cheap, guaranteed, best in India, world-class", area:true, what:"Words this client has asked the team not to use. Any of them in a file is a Major problem."},
  {rows:5, max:800, k:"scope", label:"Owed every month", ph:"Content strategy 10\nBacklinks 20\nGuest posts 5\nReddit threads 5\nComments 20", area:true, what:"One line each: what it is, then how many. This is what the month is counted against."},
  {rows:5, max:800, k:"must", label:"Every deliverable must contain", ph:"Quick Answer\nKey Takeaways\nFAQs\nInternal linking URIs", area:true, what:"One per line, in the words they appear in. Each is looked for literally in every file, so keep them to things that belong in all of this client's work."},
  {rows:4, max:1200, k:"pagetypes", label:"Page types for the MoM report", ph:"/stay/home = Home page\n^/stay/[^/]+$ = Destination\n/itinerary/ = Itinerary", area:true, what:"One rule per line: a part of the address, then = and the type. Blog and home pages are found without a rule."},
  {k:"reportTo", label:"Who gets the MoM report", ph:"client@brand.com, am@agency.com", max:400, what:"Email addresses, separated by commas. The SEO pulse page sends the month-on-month analysis here."},
  {k:"qc2", label:"Who does the second QC", ph:"Priya Nair <priya@opositive.io>", what:"Name and email. Once the first sign-off is done, the handover mail to them writes itself."},
  {k:"qc3", label:"Who approves it for the client", ph:"Sahil Talreja <sahil@opositive.io>", what:"The last sign-off. Theirs is the name the client's work goes out under."},
  {k:"alert", label:"Team channel for alerts", ph:"https://hooks.slack.com/services/… or a Teams webhook address", max:600, private:true, what:"A Slack, Microsoft Teams or Google Chat incoming-webhook address. The tool posts there when a file is blocked, when it is the next person's turn to sign, and when a file is approved."},
  {rows:8, max:4000, wide:true, k:"brief", label:"The standard for this client", ph:"What good looks like here: the angle, the depth, what the client has rejected before, what a strategy must argue for. Paste the strategy doc's own words if you have them.", area:true, what:"Read by the AI on every check for this client, alongside the file. This is what turns a format check into a check against what was promised."}];
let soonPending = 0;
const renderSoon = () => { if(soonPending) return;
  soonPending = setTimeout(() => { soonPending = 0; render(); }, 0); };
const cMeta = client => (S.clientMeta||{})[client] || {};
const brandOf = client => { const b = (S.brands||{})[client]; return b && typeof b === "object" ? b : {}; };
const brandTerms = client => String(brandOf(client).terms || "").split(/\s*,\s*/).map(x => x.trim()).filter(x => x.length > 1).slice(0, 6);
const ACCOUNT_FIELDS = [
  {k:"account_manager", label:"Account manager", ph:"Ajaypal Singh Rathore"},
  {k:"finance_email", label:"Finance contact", ph:"accounts@client.com"},
  {k:"payment_terms", label:"Payment terms, in days", ph:"30", num:true},
  {k:"currency", label:"Currency", ph:"INR"}];
// The standard usually already exists, as a strategy doc nobody opens while writing. This pulls its
// words in rather than asking anyone to retype them, using the same reader the Check a file page uses.
// A Word, PowerPoint, Excel or PDF file on SharePoint or OneDrive, read in the browser the same way a dropped file is.
async function msText(url){ const x = await api.fn("fetch-sheet", {url}), bin = atob(x.base64), bytes = new Uint8Array(bin.length);
  for(let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const o = await anyDoc(bytes, x.name || ""); if(o && o.text) return {text:o.text};
  if(window.XLSX){ try{ const wb = XLSX.read(bytes, {type:"array"});
    return {text: wb.SheetNames.map(n => n + "\n" + XLSX.utils.sheet_to_csv(wb.Sheets[n])).join("\n\n")}; }catch(e){ /* not a workbook */ } }
  throw new Error("This file could not be read. Download it and drop it on the Check a file page instead."); }
async function briefLoad(btn){ const client = S.histClient, el = $("#briefLink"), url = el ? el.value.trim() : "";
  if(!client) return;
  const MS = /^https:\/\/([a-z0-9-]+\.sharepoint\.com|1drv\.ms|onedrive\.live\.com)\//i.test(url);
  if(!MS && !/^https:\/\/docs\.google\.com\/(document|presentation)\//i.test(url))
    return setStatus("#hubStatus", "Paste the link to a Google Doc or Slides file, or a Word, PowerPoint, Excel or PDF file on SharePoint or OneDrive. It must be shared as \u201cAnyone with the link can view\u201d.");
  if(btn){ btn.disabled = true; btn.textContent = "Reading\u2026"; }
  setStatus("#hubStatus", "Reading the document.");
  try{ const d = MS ? await msText(url) : await api.fn("qc", {step:"read", url});
    const text = String((d && d.text) || "").trim();
    if(!text) throw new Error("Nothing could be read from that document.");
    const cut = text.length > 4000;
    const b = Object.assign({}, brandOf(client), {brief:text.slice(0, 4000), briefLink:url});
    S.brands = S.brands || {}; S.brands[client] = b;
    await api.update("clients", S.clientIds[client], {brand:b});
    setStatus("#hubStatus", "");
    toast(cut ? "Standard loaded. It was long, so the first 4,000 characters were kept." : "Standard loaded from the document.");
    renderSoon(); }
  catch(e){ setStatus("#hubStatus", /not shared|permission|403|404/i.test(e.message)
    ? "That document could not be opened. It has to be shared as \u201cAnyone with the link can view\u201d."
    : "Could not read it: " + e.message); }
  if(btn){ btn.disabled = false; btn.textContent = "Load it"; } }
async function saveBrand(client, k, v){ const id = S.clientIds[client]; if(!id) return;
  const b = Object.assign({}, brandOf(client)); b[k] = v;
  S.brands = S.brands || {}; S.brands[client] = b; renderSoon();
  try{ await api.update("clients", id, {brand:b}); setStatus("#hubStatus", ""); }
  catch(e){ setStatus("#hubStatus", /column|schema|brand/i.test(e.message) ? COLUMNS_MISSING : "Could not save: " + e.message); } }
async function saveAccount(client, k, v){ const id = S.clientIds[client]; if(!id) return;
  const val = k === "payment_terms" ? (v === "" ? null : Number(v)) : v;
  S.clientMeta[client] = Object.assign({}, cMeta(client), {[k]:val}); renderSoon();
  try{ await api.update("clients", id, {[k]:val}); setStatus("#hubStatus", ""); }
  catch(e){ setStatus("#hubStatus", /column|schema/i.test(e.message) ? COLUMNS_MISSING : "Could not save: " + e.message); } }
// What this client looks like right now, from the files the tool has actually seen.
function hubGlance(client){ const m = String(today()).slice(0, 7);
  const mine = S.runs.filter(r => r.client === client);
  const thisMonth = mine.filter(r => String(r.date).slice(0, 7) === m);
  const open = mine.filter(r => !r.cleared);
  const toFix = open.reduce((n, r) => n + (r.meta ? r.meta.c + r.meta.m + r.meta.n + r.meta.v : 0), 0);
  const last = mine.length ? mine[mine.length - 1] : null;
  return [
    {l:"Files checked this month", n:thisMonth.length, s:thisMonth.length ? `${thisMonth.filter(r => r.cleared).length} signed off` : "Nothing yet"},
    {l:"Waiting on a fix", n:open.length, s:toFix ? plural(toFix, "problem open", "problems open") : "Nothing open"},
    {l:"Signed off", n:mine.filter(r => r.cleared).length, s:"Ready to send"},
    {l:"Last check", n:last ? fmtD(last.date, true) : "—", s:last ? last.name.slice(0, 40) : "No file checked yet"}]; }
function hubHtml(c){ if(!c) return "";
  const b = brandOf(c), m = cMeta(c), g = hubGlance(c);
  const field = (f, val, act) => `<label${f.wide ? ' style="grid-column:1/-1"' : ""}>${esc(f.label)}
    ${f.area ? `<textarea rows="${f.rows || 2}" data-act="${act}" data-id="${f.k}" placeholder="${esc(f.ph)}" maxlength="${f.max || 400}">${esc(val)}</textarea>`
      : `<input type="${f.num ? "number" : "text"}" data-act="${act}" data-id="${f.k}" value="${esc(val)}" placeholder="${esc(f.ph)}" maxlength="${f.max || 200}">${f.k==="alert" && val ? `<button type="button" data-act="alertTest" style="margin-top:6px;justify-self:start">Send a test message</button>` : ""}`}
    ${f.what ? `<span class="small muted">${esc(f.what)}</span>` : ""}</label>`;
  return `
  <div class="grid g4">${g.map(x => `<div class="card tile"><span class="l">${esc(x.l)}</span>
    <div class="row"><span class="n">${esc(String(x.n))}</span></div><span class="small muted">${esc(x.s)}</span></div>`).join("")}</div>

  <div class="card"><div class="stack" style="gap:4px"><h2>${esc(c)}: the brand</h2>
    <p class="small muted" style="max-width:78ch">Written once, used everywhere. The AI reads it on every check for this client, and the Search Console check reads the brand terms to tell branded searches from the rest.</p>
    <div class="grid g2" style="margin-top:10px">${BRAND_FIELDS.map(f => field(f, b[f.k] || "", "brandSet")).join("")}</div>
    <form id="briefForm" class="linkrow" style="margin-top:4px" onsubmit="return false">
      <input id="briefLink" type="url" inputmode="url" autocomplete="off" value="${esc(b.briefLink||"")}"
        placeholder="Or paste the strategy doc's link: Google Docs, Slides, SharePoint or OneDrive" aria-label="Link to the standard">
      <button type="button" data-act="briefLoad">Load it</button></form>
    <p class="small muted">The document has to be shared as “Anyone with the link can view”. Its words are copied in here, so later edits to the document do not follow.</p>
    <h3 style="margin:16px 0 0">The account</h3>
    <div class="grid g2" style="margin-top:6px">${ACCOUNT_FIELDS.map(f => field(f, m[f.k] == null ? "" : m[f.k], "acctSet")).join("")}</div>
    <span class="small mono" id="hubStatus" role="status" style="color:var(--crit);white-space:pre-wrap"></span>
    <p class="small muted">Saved as you type, when you click away from a box.</p></div></div>`; }

/* ---------- agency QC checklist, severity and sign-off ---------- */
const SEV = {X1:"Critical",C1:"Critical",C2:"Critical",C3:"Major",C4:"Major",C5:"Major",C6:"Critical",C7:"Major",C8:"Major",C9:"Minor",C10:"Major",C11:"Minor"};
const sev = id => SEV[id] || "Major";
// Checks for any deliverable (universal QC): [code, name, severity].
// The server runs them (supabase/functions/_shared/qc.js). Codes and names must match that file.
const ANY_CHECKS = [["Q1","Brand and client details are right","Critical"],["Q2","Facts, numbers and data are right","Critical"],["Q3","Matches the live page","Critical"],["Q4","SEO work is correct","Major"],["Q5","Follows the brief","Major"],["Q6","Recommendations are safe and specific","Major"],["Q7","Nothing is missing","Major"],["Q8","Language and formatting are clean","Minor"],
  ["R1","Every linked document opens","Major"],["R2","Target keywords are used","Major"],["R3","No placeholder text is left","Major"],["R4","Word count matches the brief","Major"],["R5","Title and description lengths are right","Minor"],["R6","Logo is on the file","Major"],["R7","Fonts are consistent","Minor"]];
const XC = {
  X1:{id:"X1",name:"A keyword is given to one page only",how:"The primary keyword of this page has not already been given to another page of the same client in an earlier file.",type:"rule",origin:"Core",on:true},
  X2:{id:"X2",name:"Every page named in the file opens",how:"Each address on the client's own site returns the page itself, not a 404 and not a redirect to somewhere else.",type:"rule",origin:"Core",on:true},
  X3:{id:"X3",name:"The page can be indexed",how:"No page the file is written for is set to noindex.",type:"rule",origin:"Core",on:true},
  X12:{id:"X12",name:"Design and branding look right",how:"The AI looks at pictures of the pages for a missing or wrong logo, cut-off or overlapping text, unreadable charts, placeholders and mixed fonts.",type:"ai",origin:"Core",on:true},
  X11:{id:"X11",name:"Totals add up",how:"Every row labelled Total, Subtotal or Grand total equals the sum of the rows it covers, checked by code column by column.",type:"rule",origin:"Core",on:true},
  X10:{id:"X10",name:"The deliverable holds what this client's standard asks for",how:"Everything on the client's must-contain list is somewhere in the file, looked for literally.",type:"rule",origin:"Core",on:true},
  X8:{id:"X8",name:"No word the client has banned is used",how:"None of the words on this client's words-never-to-use list appears anywhere in the file.",type:"rule",origin:"Core",on:true},
  X9:{id:"X9",name:"No competitor is named by accident",how:"No company listed as a competitor of this client is named in the file, except in a competitor analysis, where naming them is the point.",type:"rule",origin:"Core",on:true},
  X7:{id:"X7",name:"The report's figures match Search Console",how:"Every clicks, impressions, CTR and average-position figure in the file is read back from Search Console for the same days, on the client's own property, and compared. Branded plus non-branded must also add up to the stated total.",type:"rule",origin:"Core"},
  X6:{id:"X6",name:"A figure has not moved further than it can",how:"A metric is compared with the periods beside it in the same sheet. Domain Rating, referring domains, average position, CTR and the counts each have a limit on how far they can move in one period.",type:"rule",origin:"Core",on:true},
  X5:{id:"X5",name:"Schema is valid and complete",how:"Every JSON-LD block in the file parses, names its @type and @context, and carries the properties Google asks for on that type.",type:"rule",origin:"Core",on:true},
  X4:{id:"X4",name:"The page's canonical points at itself",how:"A page whose canonical names another page cannot rank on its own, so the work on it is wasted.",type:"rule",origin:"Core",on:true}};
const ANYC = {}; ANY_CHECKS.forEach(c => { ANYC[c[0]] = {id:c[0],name:c[1],how:"",type:c[0][0]==="R"?"rule":"ai",origin:"Core",on:true}; SEV[c[0]] = c[2]; });
/* ---------- what each kind of deliverable has to get right ----------
   One playbook per kind of file the team sends a client. Its checks go to the AI on every run,
   beside the universal ones, and they are named in the report like any other check.
   tests: [code, name, severity, what the AI has to verify]. The code must not start with Q or R. */
const PLAYBOOKS = {
  technical_audit: { label:"Technical SEO suggestions", type:"technical_audit", pick:"A technical audit or suggestions sheet",
    what:"A technical SEO audit. Each row is one finding on one page: what is there now, what it should be, and a remark.",
    tests:[
      ["T1","Every finding names the page it is on","Major","The row says which page or URL the finding is about. A finding with no page named cannot be acted on."],
      ["T2","What is on the page now is recorded","Major","The row records the current value or state, not only the suggestion, so the developer can see what is changing."],
      ["T3","Every finding has a fix that can be carried out","Critical","The suggestion is a specific action on a named element. Flag anything that only restates the problem or says to “optimise” or “improve” something."],
      ["T4","The technical advice is right","Critical","The finding and its fix match how search engines actually work. Flag advice that is wrong, out of date, or would hurt the page if done."],
      ["T5","Suggested titles, headings and tags obey their own rules","Major","A suggested meta title, description, H1 or canonical obeys length, one H1 per page, and uniqueness. Check the suggestion against the rule the sheet itself is enforcing elsewhere."],
      ["T6","No two findings contradict each other","Major","Two rows do not ask for opposite things on the same page or the same element."],
      ["T7","Findings are ordered by what matters","Minor","A priority, severity or order is given, and it matches how much each finding affects search."]] },
  keyword_research: { label:"Keyword research", type:"keyword_research", pick:"Keyword research or a topic bank",
    what:"Keyword research. Each row is one keyword with its search volume and, usually, the page or topic it belongs to.",
    tests:[
      ["K1","Every keyword carries a search volume","Major","Each row has a volume, and the number is plausible for that term in that market. Flag blanks, zeros and numbers that look copied from another row."],
      ["K2","The keywords fit this client","Critical","No competitor brand, no model or service the client does not sell, no term for another market. Flag anything off-brand."],
      ["K3","No duplicates and no two rows chasing one intent","Major","The same keyword is not listed twice, and two rows do not mean the same thing in different words."],
      ["K4","Every keyword is mapped to a page or a topic","Major","Each row says where the keyword is meant to be used. An unmapped keyword cannot be acted on."],
      ["K5","The source and the date of the data are stated","Minor","The sheet says which tool the volumes came from and when they were pulled."],
      ["K6","The list covers the topic","Major","There is no obvious gap: the main ways a buyer would search for this are present."]] },
  meta_tags: { label:"Meta tags", type:"meta_tags", pick:"Meta titles and descriptions",
    what:"Meta tags. Each row is one page with the meta title and meta description written for it.",
    tests:[
      ["M1","Meta titles fit their length","Major","A meta title runs about 50 to 60 characters. Flag anything over 60, which Google cuts, and anything under 30, which wastes the space. Count the characters yourself."],
      ["M2","Meta descriptions fit their length","Major","A meta description runs about 140 to 160 characters. Flag anything over 160 and anything under 70. Count the characters yourself."],
      ["M3","Nothing is cut off mid-word or mid-sentence","Major","A title or description that is too long must still be a whole phrase, not a sentence that stops in the middle."],
      ["M4","Every row names the page it is for","Major","The row carries the URL or the page name the tag belongs to."],
      ["M5","The brand name is there and written one way","Major","The brand appears in the title where the format calls for it, spelt the same way in every row."],
      ["M6","The page's main keyword is in the title","Major","The target keyword for that page appears in the meta title, near the front where it can be read."],
      ["M7","No two pages share a title or a description","Critical","Duplicate meta tags make pages compete with each other."],
      ["M8","They read as a sentence, not a list of keywords","Minor","A person should want to click it. Flag keyword stuffing and pipes used as filler."]] },
  content_strategy: { label:"Content strategy", type:"content_strategy", pick:"A content strategy or writer brief",
    what:"A content strategy for one blog: the title, keywords, the URL, meta tags, the heading outline, internal links and reference links.",
    tests:[
      ["S1","The URL or slug is there and well formed","Major","A slug is present, lower case, hyphenated, with no spaces, no full link pasted inside it and no trailing slash where the client's pages have none."],
      ["S2","Meta title and description are there and the right length","Major","Both are written, about 50 to 60 and 140 to 160 characters, and they match the blog's own title and angle."],
      ["S3","The outline runs H1, H2, H3 in order","Major","No level is skipped, no heading repeats another, and every H3 belongs under the H2 above it."],
      ["S4","The outline answers the title and the primary keyword","Critical","Somebody who searched that keyword gets their answer from these headings. Flag an outline that wanders or misses the main question."],
      ["S5","Reference links are there and point at something real","Major","The references are present, relevant to the topic, and are not the client's own competitors."],
      ["S6","The word count or brief is stated","Minor","A word limit or length guide is given, so the writer knows the size."],
      ["S7","Internal links to the client's own pages are named","Major","The strategy names which of the client's pages the blog should link to."],
      ["S8","Every block the format asks for is present","Major","Quick answer, key takeaways, FAQs, SEO inputs: whatever this client's own format carries, no block is left out or left blank."]] },
  content: { label:"Written content", type:"content", pick:"A written blog or page",
    what:"Written content for a client: the article or page copy, with its meta tags and headings.",
    tests:[
      ["D1","Meta title and description are present and the right length","Major","Both are written, about 50 to 60 and 140 to 160 characters."],
      ["D2","The headings follow the strategy, in order","Major","The headings match the brief, run H1, H2, H3 without skipping, and nothing is renamed beyond recognition."],
      ["D3","Internal links are there and go to the right pages","Major","The links the brief asked for are in the body, and each points at a page that fits the sentence it sits in."],
      ["D4","Everything the brief asked for is covered","Critical","Every section, question and instruction in the brief is answered somewhere in the content."],
      ["D5","Image alt text, FAQs and schema notes are not missing","Minor","Whatever the format carries beside the body is filled in, not left for later."],
      ["D6","Facts, prices and specifications are right","Critical","Numbers, prices, dates, model names and claims are correct and consistent through the piece."],
      ["D7","It reads as one piece","Minor","The sections join up. Flag repeated paragraphs, sudden changes of voice and copy pasted in from another page."]] },
  performance_report: { label:"KPI or performance report", type:"performance_report", pick:"A weekly or monthly KPI report",
    what:"A performance report for a client: numbers from Search Console, analytics and ranking tools for a period, usually against the period before.",
    tests:[
      ["W1","Every number names its period","Major","Each figure says which week or month it is for. A number with no period cannot be checked."],
      ["W2","Every number names where it came from","Major","The sheet says which tool each figure came from: Search Console, GA4, Ahrefs, the rank tracker."],
      ["W3","The arithmetic is right","Critical","Totals, shares, averages and change columns add up and agree with the rows above them. Work the sums out yourself and flag any that do not match."],
      ["W4","The comparison period is the same everywhere","Major","Every change column compares against the same earlier period. Flag a sheet that mixes week-on-week with month-on-month."],
      ["W5","No reported cell is blank or a placeholder","Major","A metric the report promises is filled in, not left empty, zero or marked TBD."],
      ["W6","A sharp move has a reason beside it","Major","Where a number has jumped or fallen hard, the sheet says why. An unexplained swing is the first thing the client asks about."],
      ["W7","The numbers agree with the rest of the file","Critical","The same metric has the same value wherever it appears, and the summary matches the tabs it is drawn from."]] },
  rca: { label:"Root cause analysis", type:"performance_report", pick:"A root cause analysis",
    what:"A root cause analysis: something moved, and this document says what happened, why, and what is being done about it.",
    tests:[
      ["A1","The problem is stated with its number and period","Major","The document says what changed, by how much, and between which dates."],
      ["A2","The cause is shown with evidence, not guessed","Critical","Each cause is backed by data in the document. Flag a cause offered with nothing behind it."],
      ["A3","Each cause has an action, an owner and a date","Major","Every cause leads to a named action, a person and a date. A cause with no action is not an analysis."],
      ["A4","The data shown supports the conclusion","Critical","Read the tables and charts and check they actually say what the text claims. Flag a conclusion the data does not carry."],
      ["A5","What stops it happening again is written","Major","The document says what changes in the process, not only what will be fixed this time."]] },
  weekly_kpi: { label:"Weekly or monthly KPI tracker", type:"performance_report", pick:"A weekly or monthly KPI tracker tab",
    what:"The client's KPI grid: one row per metric, one column per week or month. Clicks, impressions, CTR and position, split into overall, branded and non-branded, often by city or page type, plus ranking counts and authority.",
    tests:[
      ["P1","Branded and non-branded add up to the overall","Critical","For each period, branded clicks plus non-branded clicks should come close to the overall clicks, and the same for impressions. Add them up yourself. A gap of more than a few per cent means a filter was wrong when the data was pulled."],
      ["P2","CTR matches its own clicks and impressions","Critical","Work out clicks divided by impressions for every period and compare it with the CTR cell on that row. Flag any that do not match."],
      ["P3","Ranking counts climb with the bucket, on the same base","Major","Keywords in the top 3 can never be more than the top 5, the top 5 never more than the top 10, and so on. The number after the slash is the keyword base: it should be the same across every period unless the sheet says the base changed. Flag a base that moves from one week to the next."],
      ["P4","Every column names its period, and the periods run on","Major","Each week or month column carries its date range. The ranges should follow one another with no gap and no overlap, and should not run past today."],
      ["P5","The month column matches the weeks inside it","Major","Clicks, impressions and traffic for a month should be close to its weeks added together. CTR and average position are averages, not sums: flag a month cell that looks like the weeks were added up instead."],
      ["P6","The newest period is filled in","Major","The latest column has every metric the earlier columns have. A blank row in the newest week is the thing a client notices first."],
      ["P7","Average position reads like a position","Minor","Position should be a number of 1 or more. A 0 or an empty cell means the keyword did not rank: say so, and never let it count as the best position."],
      ["P8","Units and direction stay the same down a row","Minor","A percentage stays a percentage, a count stays a count, and a fall is not written in a way that reads like a rise."]] },
  task_tracker: { label:"Task or delivery tracker", type:"other", pick:"A task tracker or delivery sheet",
    what:"The running list of what the agency delivered to the client: a date, the task, the document link, a status on each side and a remark.",
    tests:[
      ["G1","Every row has its delivery date","Major","Each task says the day it was delivered. A row with no date cannot be billed or reported."],
      ["G2","A task that named a document has its link","Critical","Where the task says a sheet, strategy, audit, report or document was shared, the link column has a working link, not an empty cell or the bare word Link."],
      ["G3","Every row has a status","Major","Both status columns are filled: ours and the client's. A row left blank reads as not done."],
      ["G4","A pending row says who it waits on and for what","Major","Pending, awaiting or on-hold rows name the side it is pending on and the thing that is awaited, such as content, publishing or approval."],
      ["G5","The task name says what was delivered","Minor","A row reading only Done, Shared, Update or Call tells the client nothing. The name should say the deliverable and the page or brand it was for."],
      ["G6","Dates run in order and sit in their month","Minor","Dates go forward down the sheet, and a row filed under a month carries a date in that month."],
      ["G7","Nothing is listed twice","Minor","The same deliverable on the same date is not entered twice, and a revision is marked as a revision."]] },
  content_tracker: { label:"Content tracker", type:"other", pick:"A content tracker sheet",
    what:"The sheet that follows each page or blog from strategy to publishing: the page, its strategy link, who is writing, the content link, and the content and SEO QC columns.",
    tests:[
      ["N1","Every row names its page and its strategy","Critical","Each row has the page or blog name and the link to the strategy it was written from. Without the strategy there is nothing to QC the content against."],
      ["N2","An assigned row has its content link","Major","Where a row says content is assigned, written or delivered, the content document link is there."],
      ["N3","Both QC columns are filled before a row is called done","Critical","Content QC and SEO QC both have an answer on any row marked done, approved or good to go."],
      ["N4","A row marked good to go has no open remark","Major","A remark asking for a change sitting on a row already approved means the change was never made. Flag the row."],
      ["N5","Every row has a shared date in the right month","Minor","The date is filled and falls inside the month the row is listed under."],
      ["N6","No page appears twice","Minor","The same page or blog is not tracked on two rows unless one is clearly marked a re-optimisation."]] },
  offpage: { label:"Off-page, Reddit or PR tracker", type:"link_building", pick:"An off-page, Reddit or PR link sheet",
    what:"The off-page sheet: threads, comments, guest posts or PR placements, with the live link, proof and status for each.",
    tests:[
      ["L1","Every live row has its live link","Critical","A row marked live, posted or done carries the actual link to the thread, comment or article. No link means it cannot be counted."],
      ["L2","Every live row has its proof","Major","The screenshot or proof column is filled on live rows, so a removed comment can still be shown."],
      ["L3","The count matches the comments written","Major","Where the row says how many comments were planned, that many are actually written out in the sheet."],
      ["L4","Comments read like a person, not an advert","Major","Each comment answers the thread, mentions the brand the way a user would, and does not repeat the same sentence as another row. A comment that reads as a pitch gets the thread removed."],
      ["L5","Each row names where it goes and where it stands","Major","The subreddit, site or publication is named, and the status says live, pending or rejected."],
      ["L6","Nothing is repeated","Minor","The same thread, link or comment text is not used on two rows."]] },
  backlinks: { label:"Backlink tracker", type:"link_building", pick:"A backlink or link-building sheet",
    what:"The backlink sheet: each row is one link built for the client, with the page it sits on, the client page it points to, the anchor text, where it is placed, the date and the status.",
    ruleOnly: window.LinkCore ? LinkCore.RULE_ONLY : new Set(),
    tests: window.LinkCore ? LinkCore.CHECKS : [] },
  competitor: { label:"Competitor analysis", type:"other", pick:"A competitor analysis",
    what:"A competitor analysis: the client measured against named rivals on authority, keywords, content and share of voice.",
    tests:[
      ["V1","The same measure is used for every competitor","Major","Each brand is measured the same way, from the same tool, for the same period. Flag a row filled from a different source."],
      ["V2","Every number names its tool and date","Major","Authority, traffic and ranking figures say where they came from and when."],
      ["V3","The competitor set is the right one","Major","The brands compared are the ones this client actually competes with for these searches. Flag a rival that does not belong, or an obvious one left out."],
      ["V4","The conclusion follows from the table above it","Critical","Read the numbers, then the summary. Flag any claim the table does not support."],
      ["V5","Each finding ends in something the client can do","Major","An observation about a competitor is followed by what this client should do about it."]] }
};
const PLAYC = {}; Object.values(PLAYBOOKS).forEach(p => p.tests.forEach(t => { PLAYC[t[0]] = {id:t[0],name:t[1],how:t[3],type:"ai",origin:"Core",on:true}; SEV[t[0]] = t[2]; }));
// What kind of deliverable this is, from the file's own words. The most telling words win.
const PLAY_SIGNS = [
  ["weekly_kpi", /non.?branded|avg\.? ?(ctr|position)|average (ctr|position)|referring domains|domain rating|organic traffic|keywords in top|impressions.{0,12}(overall|branded)/i],
  ["task_tracker", /delivered on|task completion|task tracker|status\s*-\s*\w+|doc link|gostops required|client required/i],
  ["content_tracker", /content tracker|cs link|content doc link|content qc|seo qc|content assigned|good to go/i],
  ["backlinks", /anchor text|target url|referring (page|url|domain)|backlink|do.?follow|no.?follow|link type|link placement|placement url|destination url/i],
  ["offpage", /subreddit|reddit|thread title|ss link|profile links|guest post|editorial link|referring page/i],
  ["rca", /root cause|\brca\b|why did .{0,30}(drop|fall)|traffic drop analysis|incident report/i],
  ["performance_report", /weekly kpi|monthly kpi|week on week|month on month|\bwow\b|\bmom\b|performance summary|kpi tracker/i],
  ["competitor", /competitor analysis|share of voice|competitor set|domain rating|benchmark against|\bcompetitors?\b.{0,40}\b(analysis|comparison)\b/i],
  ["technical_audit", /technical (seo )?(suggestion|audit|recommendation|fix)|existing\s*[,|].{0,20}suggested|status code|canonical|hreflang|robots\.txt|crawl (budget|depth|error)|indexab|core web vital|broken link|redirect chain|schema markup|structured data|json.?ld|og:image|open graph|twitter card|alt text/i],
  ["content_strategy", /content strategy|content outline|writer brief|word limit|seo inputs|key takeaway|quick answer|outline matrix/i],
  ["meta_tags", /meta title/i],
  ["keyword_research", /search volume|keyword difficulty|\bkd\b|topic bank|keyword research|seed keyword|s\/v\b|keyword planner|sub ?category \(cluster\)/i],
  ["content", /meta description|\bh2\b|word count|internal link/i]
];
// One passing mention is not what a file is about: each kind is scored by how often its words
// turn up, and a word in the file's own name or headings counts for more. A thin winner claims nothing.
// A tab or a file usually says what it is in its own name, and that beats anything counted in the body.
const PLAY_NAMES = [
  ["content_tracker", /content tracker/i],
  ["task_tracker", /task tracker|delivery tracker|deliverables?\b|task list/i],
  ["weekly_kpi", /\bkpis?\b|week on week|month on month|\bwow\b|weekly report/i],
  ["backlinks", /backlinks?|link.?building|link tracker|links built/i],
  ["offpage", /off\s*-?\s*page|outreach|reddit|guest post|editorial link|pr link/i],
  ["competitor", /competitor|share of voice/i],
  ["keyword_research", /keyword (research|ranking|tracking|analysis)|\bkw\b|search volume/i],
  ["content_strategy", /content strateg|\bcs sheet\b|outline/i],
  ["meta_tags", /meta tag/i],
  ["rca", /\brca\b|root cause/i],
  ["technical_audit", /technical (seo )?(audit|suggestion|recommendation)|tech audit|site audit/i],
  ["content", /\bblog qc\b|content qc/i]
];
// Tabs that are background, not a deliverable to judge: the usual checks are enough for these.
const PLAY_NONE = /brand info|brand brief|questionnaire|nap details|^sitemaps?$|plan of action|roadmap|important doc|ppt bank|prompts? to track/i;
// A name like "Sheet1" says nothing: read the rows instead of trusting it.
const PLAY_BLAND = /^(sheet|tab|page|copy of sheet)\s*\d*$/i;
function guessPlay(text, name){ const t = String(text||"").slice(0, 40000), head = t.slice(0, 1500);
  if(name !== undefined && !PLAY_BLAND.test(String(name||"").trim())){ const nm = String(name||"").trim();
    if(PLAY_NONE.test(nm)) return "";
    const hit = PLAY_NAMES.find(p => p[1].test(nm)); if(hit) return hit[0]; }
  if(/meta\s*title/i.test(head) && /meta\s*desc/i.test(head) && /character|length|count/i.test(head) && !/content strategy|outline/i.test(t)) return "meta_tags";
  const count = (where, re) => (where.match(new RegExp(re.source, "gi")) || []).length;
  let best = "", top = 0;
  PLAY_SIGNS.forEach(sign => { const n = Math.min(20, count(t, sign[1])) + 3 * Math.min(3, count(head, sign[1])); if(n > top){ top = n; best = sign[0]; } });
  return top >= 3 ? best : ""; }

// Checks that ride alongside a deliverable's own checklist.
// AEO: whether the page is built to be quoted by an AI answer, not only to rank.
// Money and health: a claim about someone's money or health carries a risk the rest of the checklist does not look for.
const AEO_TESTS = [
  ["E1","The opening answers the question outright","Critical","The first block of the piece (the Quick Answer, the summary, or the first paragraph) answers the title's question in 40 to 60 words, in plain sentences, with no run-up. An opening that sets the scene before answering cannot be lifted into an AI answer."],
  ["E2","At least three headings are questions people really ask","Major","Three or more headings are written the way a person types or speaks the question, not as a keyword stuffed into a phrase. \u201cHow much does X cost in India?\u201d works; \u201cX cost India price\u201d does not."],
  ["E3","There is a fact an answer engine can quote","Major","Somewhere in the piece is at least one sentence a machine can lift and attribute: a number, a date, a measured figure or a named source, inside a full sentence. A page of adjectives gives an AI nothing to cite."],
  ["E4","The brand's own facts are written as sentences","Major","Price, location, timing, what is included, the policy \u2014 the facts only this brand can state are in plain text sentences, not only inside an image, a table of codes or a download. An AI reads the sentences."]];
const YMYL_TESTS = [
  ["Y1","Every money or health claim names its source","Critical","Any statement about returns, growth, tax, safety, dosage, symptoms or treatment carries a named source and a link, or is removed. An unsourced claim in this kind of content is the one that costs the client in a core update."],
  ["Y2","No promise the client cannot keep","Critical","Nothing says or implies guaranteed returns, assured growth, a cure, or that something is risk-free or safe for everyone. Flag the exact wording."],
  ["Y3","The reader is told who wrote it and when","Major","The piece names an author or the brand as the author, and carries a published or updated date. For money and health content, who is speaking matters as much as what is said."]];
const EXTRAC = {}; AEO_TESTS.concat(YMYL_TESTS).forEach(t => { EXTRAC[t[0]] = {id:t[0],name:t[1],how:t[3],type:"ai",origin:"Core",on:true}; SEV[t[0]] = t[2]; });
const YMYL_RE = /\b(invest|investing|investment|mutual fund|smallcase|stock|stocks|equity|portfolio|returns?|sip\b|tax|insurance|loan|emi|credit score|health|symptom|dosage|medicine|medication|treatment|diagnos|vet |veterinar|nutrition|supplement|side effect)\b/i;
// AEO applies to anything written to be read; the money and health checks only when the text is about one of those.
const extraFor = (key, text) => (key === "content" || key === "content_strategy")
  ? AEO_TESTS.concat(YMYL_RE.test(String(text||"").slice(0, 30000)) ? YMYL_TESTS : []).map(t=>({code:t[0],name:t[1],how:t[3]}))
  : [];
const playOf = () => PLAYBOOKS[S.sheet.play] || null;
const playTests = key => { const p = key === undefined ? playOf() : PLAYBOOKS[key]; return p ? p.tests.filter(t=>!(p.ruleOnly && p.ruleOnly.has(t[0]))).slice(0,8).map(t=>({code:t[0],name:t[1],how:t[3]})) : []; };
// What the tool will tell the AI this file is, offered to the user to correct before the run.
function playPicker(){ const p = S.sheet.play || "", book = S.sheet.kind === "book";
  return `<label class="small" style="max-width:420px">What kind of deliverable is this?
    <select id="playPick" data-act="playPick">${[["","Let the tool decide"]].concat(Object.entries(PLAYBOOKS).map(([k,v])=>[k,v.pick])).map(o=>`<option value="${o[0]}" ${p===o[0]?"selected":""}>${esc(o[1])}</option>`).join("")}</select>
    <span class="small muted">${p ? `${plural(PLAYBOOKS[p].tests.length,"extra check runs","extra checks run")} for ${esc(PLAYBOOKS[p].label)}${book ? ", on every tab" : ""}, on top of the usual ones.` : book ? "Each tab is judged on its own: a task tracker by the tracker checks, a KPI tab by the KPI checks. Pick one to use the same checklist for every tab." : "The tool reads the file and picks the checklist that fits."}</span></label>`; }
const SEVP = {Critical:"crit",Major:"warn",Minor:"neutral"};
// Where each built-in check sits in the agency's QC rule list.
const RULE = {C1:"SE02",C2:"SE20",C3:"SE21",C4:"EV08",C5:"ST14",C6:"SE14",C7:"EV01",C8:"SE23",C9:"ST02",C10:"DT03",C11:"SE19"};
// Where a finding came from: a fact read from the live page, a fixed rule, or the AI reviewer.
const SRC = {page:"Verified on the live page",rule:"Rule",ai:"AI review"};
const srcOf = (id,r) => r.src || ((chk(id)||{}).type === "rule" ? "rule" : "ai");
// Built-in checks added after the first release. They are created on first load if the workspace does not have them yet.
const EXTRA_CORE = [
  {code:"C8",name:"Recommendation is not already done",how:"Fail if the live page or the evidence shows that what the recommendation asks for is already in place.",type:"ai"},
  {code:"C9",name:"Recommendation is specific to this page",how:"Fail if the recommendation is generic and could be pasted onto any page without change.",type:"ai"},
  {code:"C10",name:"No duplicate rows",how:"Fail if another row has the same URL and the same flag.",type:"rule"},
  {code:"C11",name:"URL is the final address",how:"Fail if the URL redirects to a different address.",type:"rule"}
];
const WEIGHT = {Critical:3,Major:2,Minor:1};
// QC score for a list, a document or a flag sheet: every open problem takes its weight off the checks that were decided on its row.
function qcScore(){ const res = S.sheet.results || []; let lost = 0, possible = 0, verify = 0; const open = {Critical:0,Major:0,Minor:0};
  res.forEach(x => { const ff = x.res.C1 && x.res.C1.s === "fail"; let can = 0, cost = 0;
    Object.entries(x.res).forEach(([id,r]) => { if(r.s !== "skip" && !(ff && id !== "C1")) can += WEIGHT[sev(id)]; });
    rowItems(x).forEach(i => { if(i.done || x.done) return; if(i.sev === "Verify"){ verify++; return; } open[i.sev]++; cost += WEIGHT[i.sev]; });
    possible += can; lost += Math.min(can, cost); });
  (S.sheet.kwExtra || []).forEach(f => { if(f.done) return;
    if(f.sev === "Verify"){ verify++; return; }
    const w = WEIGHT[f.sev]; if(!w) return;
    if(open[f.sev] != null) open[f.sev]++;
    possible += w; lost += w; });
  return {score: possible ? Math.round((1 - lost/possible)*100) : null, open, verify}; }
const QC = [
  ["Brand and client identity",["Correct client and brand name","Client logo is present and correct","Agency logo is present wherever required","Logo quality, size and positioning are correct","Brand colours and guidelines are followed","Correct product and service names are used","No other client's name, logo or data is present","Correct website, domain and target market are mentioned"]],
  ["Design and formatting",["Consistent font family throughout the document","Consistent font sizes and heading hierarchy","Proper alignment and spacing","Consistent colours, tables and borders","No overlapping text or images","No unnecessary blank pages or sections","Screenshots are clear, readable and properly cropped","Page numbers, headers and footers are correct","Consistent date, currency and number formats","Document is readable in its final exported format"]],
  ["Content and language",["No spelling or grammatical errors","No duplicate content, paragraphs or recommendations","No incomplete sentences or placeholder text","No unnecessary AI-generated or generic statements","Professional and client-appropriate language","Correct product specifications and brand information","No contradictory statements across sections","All claims are supported by evidence","Executive summary accurately reflects the detailed report"]],
  ["Data accuracy and validation",["Data matches the original source","Correct reporting period and comparison period","No duplicate rows, URLs or keywords","Percentage growth and decline calculations are correct","Totals, averages and formulas are verified","Previous month and current month data are correctly labelled","No incorrect or misleading metrics","Data sources are clearly mentioned","Charts and graphs match the actual data","Missing data is marked N/A rather than assumed to be zero","No outdated screenshots or historical data presented as current","Correct property, domain, country and device filters are applied"]],
  ["SEO and technical audit",["Correct URLs and website versions are audited","SEO issues are manually validated before reporting","Title tags, meta descriptions and H1 findings are accurate","Indexing and crawlability findings are verified","Canonical and robots.txt recommendations are correct","Sitemap recommendations are validated","HTTP status codes and redirect findings are correct","Core Web Vitals data and its source are verified","Search intent and keyword mapping are relevant","Keyword cannibalisation findings are validated","Traffic, ranking and backlink data are accurate","Technical recommendations are practically implementable","No recommendation risks existing traffic without impact assessment","Issue priority and affected URL counts are correct","False-positive audit findings are removed"]],
  ["AI SEO, GEO and AEO",["Correct AI platforms and models are mentioned","Prompts are relevant to the client's business","Brand mentions and citations are correctly identified","AI visibility calculations use a defined methodology","Brand mentions, citations and clicks are not treated as the same metric","Competitor comparisons use comparable prompts and conditions","AI-generated responses and claims are verified","Screenshots include relevant prompt, platform and date","No unsupported AI visibility or growth claims","Recommendations are specific to the brand","Reporting methodology is consistent across comparison periods"]],
  ["Strategy and recommendations",["Recommendations are aligned with client objectives","Recommendations are based on actual findings","Business impact is clearly explained","Recommendations are not generic or repetitive","Correct priority is assigned: P0, P1 or P2","Actionables have clear ownership and timelines","Dependencies and implementation risks are mentioned","Previously completed activities are not recommended again","Recommendations align with the approved project scope","Projected outcomes are not presented as guaranteed results"]],
  ["Reporting and performance",["Key highlights and wins are clearly mentioned","Negative performance and challenges are explained","Month-on-month comparisons are accurate","Completed, ongoing and pending activities are separated","Deliverables match the committed scope","Activity counts match the execution tracker","Efforts and actual outcomes are clearly differentiated","Client-side dependencies are highlighted","Next steps and upcoming actionables are included","Report demonstrates business value, not just activity counts"]],
  ["Links, screenshots and supporting evidence",["All hyperlinks are working","Links point to the correct pages","Screenshots belong to the correct client","Screenshots support the respective findings","All referenced documents are accessible","No broken or deleted URLs are included as live deliverables","Client has appropriate viewing permissions","Confidential information and credentials are removed"]],
  ["Final delivery and approval",["File name follows the standard naming convention","Correct and latest document version is attached","Internal remarks, comments and suggestions are removed","Hidden sheets and internal costing data are checked","No draft watermark or placeholder remains","Final PDF, PPT or spreadsheet is opened and reviewed","All previously raised QC corrections are resolved","Document is reviewed by someone other than its creator","Correct client email or communication group is selected","Final approval is received before sharing"]]
];
const QC_TOTAL = QC.reduce((s,q)=>s+q[1].length,0);
// Checklist items the gate verifies by itself: item id -> check code.
const QC_AUTO = {"3.8":"C4","5.10":"C6","5.13":"C2","5.15":"C1","9.6":"C7"};
const LEVELS = [["L1","Self QC","Document creator: content, formatting, data, links and basic accuracy."],["L2","Technical and data QC","Subject matter expert: SEO findings, calculations, evidence and recommendations."],["L3","Final business QC","Strategy lead or project owner: brand alignment, client expectations and business value."]];
function qcAuto(id){ const code = QC_AUTO[id], res = S.sheet.results; if(!code || !res || !res.length || !res[0].res[code]) return null;
  return res.every(x => x.done || (x.res[code] && x.res[code].s === "pass")); }
function qcTicked(id){ const a = qcAuto(id); return a == null ? Boolean((S.sheet.qc||{})[id]) : a; }
function qcCount(){ let n = 0; QC.forEach((q,si)=>q[1].forEach((_,ii)=>{ if(qcTicked(`${si+1}.${ii+1}`)) n++; })); return n; }
const SIGN_SAY = {L1:"The person who made the file", L2:"A second person checks the SEO work and the data", L3:"The project owner approves it for the client"};
/* ---------- handing the file to the next person ----------
   The three sign-offs were already there and the handover between them was not: somebody finished
   their part and then told the next person on Teams, or forgot to. The next person is now named on
   the client, and the mail that moves it along is written for them. It opens in the person's own
   mail client rather than being sent by the tool, so it comes from a colleague, lands in the thread
   the team already uses, and can have a line added to it before it goes. */
// Team channel alerts. Sent from the server to the client's Slack, Teams or Google Chat webhook, if one is set.
// A failed alert never stops the work: it shows once as a note.
function teamAlert(client, title, lines){ const url = String(brandOf(client).alert || "").trim(); if(!url || api.kind === "demo") return Promise.resolve(false);
  return api.fn("notify", {url, title, lines, link: location.origin + "/app#history"}).then(() => true, e => { toast("The team channel alert was not sent: " + e.message); return false; }); }
function openLeft(){ const o = {Critical:0, Major:0, Verify:0, Minor:0}; reportItems().filter(i=>!i.done).forEach(i => { if(o[i.sev] != null) o[i.sev]++; });
  return Object.entries(o).filter(([,n])=>n).map(([k,n]) => `${n} ${k==="Verify"?"to verify":k.toLowerCase()}`).join(", "); }
function runAlert(){ const sh = S.sheet, d = decision(); if(d.state !== "blocked") return;
  teamAlert(sh.client, `Blocked: ${sh.name} for ${sh.client}`, [`${plural(d.counts.Critical,"critical problem","critical problems")} open${d.counts.Major ? `, and ${plural(d.counts.Major,"major one","major ones")}` : ""}. Do not send it yet.`, `Score ${d.score == null ? "—" : d.score + " out of 100"} · checked by ${S.user ? S.user.name : "someone"}`]); }
function signAlert(level){ const sh = S.sheet, d = decision(), at = LEVELS.findIndex(l=>l[0]===level), next = LEVELS[at+1], who = S.user ? S.user.name : "Someone";
  if(!next) return teamAlert(sh.client, `Approved to send: ${sh.name} for ${sh.client}`, [`All three sign-offs are done. ${who} gave the final approval.`, `Score ${d.score == null ? "—" : d.score + " out of 100"}`]);
  const to = nameOf(whoNext(sh.client, level)), left = openLeft();
  return teamAlert(sh.client, `${to ? to + ", your" : "Next"} turn: ${next[1]} for ${sh.name}`, [`${who} signed ${LEVELS[at][1]} for ${sh.client}.`, left ? `Still open: ${left}.` : "Nothing is left open.", `Score ${d.score == null ? "—" : d.score + " out of 100"}`]); }
const SIGN_NEXT = {L1:"qc2", L2:"qc3"};
const whoNext = (client, level) => String(brandOf(client)[SIGN_NEXT[level]] || "").trim();
const mailOf = t => (String(t).match(/[^\s<>,;]+@[^\s<>,;]+\.[^\s<>,;]+/) || [])[0] || "";
const nameOf = t => String(t).replace(/<[^>]*>/g, "").replace(/[^\s<>,;]+@[^\s<>,;]+/g, "").replace(/[,;]/g, "").trim();
// What the next person needs to know before opening anything: which file, for whom, and what is left.
function handoverMail(level){ const sh = S.sheet, to = whoNext(sh.client, level), addr = mailOf(to);
  const next = LEVELS[LEVELS.findIndex(l => l[0] === level) + 1];
  const d = decision(), items = reportItems().filter(i => !i.done);
  const open = {Critical:0, Major:0, Verify:0, Minor:0};
  items.forEach(i => { if(open[i.sev] != null) open[i.sev]++; });
  const left = Object.entries(open).filter(([, n]) => n).map(([k, n]) => `${n} ${k.toLowerCase()}`).join(", ");
  const subject = `${sh.client}: ${sh.name || "a file"} is ready for ${next ? next[1].toLowerCase() : "the next check"}`;
  const body = [
    `${nameOf(to) ? "Hi " + nameOf(to) + "," : "Hi,"}`, "",
    `${sh.name || "This file"} for ${sh.client} has passed ${LEVELS.find(l => l[0] === level)[1]} and is with you for ${next ? next[1] : "the next step"}.`,
    "",
    `Score: ${d.score == null ? "—" : d.score + " out of 100"}.`,
    left ? `Still open: ${left}. None of them is critical or major, or it would not have reached you.` : "Nothing is left open.",
    "",
    `It is in GARUD under Clients → ${sh.client}. Open it there to see every finding and to sign off.`,
    "", `— ${S.user ? S.user.name : ""}`].join("\n");
  return {addr, to, subject, body,
    href:`mailto:${encodeURIComponent(addr)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}; }
function handoverHtml(level){ const sh = S.sheet; if(!sh || !sh.client || !SIGN_NEXT[level]) return "";
  const ap = sh.approvals || {}; if(!ap[level]) return "";          // nothing to hand over until it is signed
  const nextLevel = LEVELS[LEVELS.findIndex(l => l[0] === level) + 1];
  if(nextLevel && ap[nextLevel[0]]) return "";                       // they have already taken it
  const to = whoNext(sh.client, level);
  if(!to) return `<span class="small muted">Nobody is named for ${esc(nextLevel ? nextLevel[1] : "the next step")} on this client. <button type="button" class="link" data-act="toClient" data-client="${esc(sh.client)}">Name them on ${esc(sh.client)}</button> and this mail writes itself.</span>`;
  const m = handoverMail(level);
  if(!m.addr) return `<span class="small muted">${esc(nameOf(to) || to)} is named for this, but without an email address. <button type="button" class="link" data-act="toClient" data-client="${esc(sh.client)}">Add one on ${esc(sh.client)}</button>.</span>`;
  return `<a class="btn small" href="${esc(m.href)}">Hand it to ${esc(nameOf(to) || m.addr)}</a>`; }

function signBlock(level){ const ap = S.sheet.approvals || {}, i = LEVELS.findIndex(l=>l[0]===level);
  if(!decision().cleared) return "Opens when no critical or major problem is left.";
  if(i > 0 && !ap[LEVELS[i-1][0]]) return `${LEVELS[i-1][1]} has to sign first.`;
  if(level === "L2" && api.kind !== "demo" && ap.L1 && ap.L1.by === S.user.name) return "This has to be a different person from the first sign-off. Ask a teammate to open this file and sign.";
  return ""; }
// Three sign-offs in a row, each with a name and a date, and the manual checklist folded underneath.
function signHtml(){ const sh = S.sheet, ap = sh.approvals || {}, d = decision(), done = qcCount(), p = Math.round(done/QC_TOTAL*100);
  return `<div class="card" id="signoff"><div class="row" style="align-items:flex-start"><div class="stack" style="gap:4px"><h2>Sign-off</h2><p class="small muted">Three people approve a file before it goes to the client. Each name and date stays with the report.${d.cleared?"":" <b>It opens when no critical or major problem is left.</b>"}</p></div>${d.state==="approved"?`<span class="decide good">Approved for the client</span>`:`<span class="small muted num">${d.signed} of ${LEVELS.length} signed</span>`}</div>
      <div class="signrow">${LEVELS.map((l,i)=>{ const a = ap[l[0]], why = a ? "" : signBlock(l[0]);
        return `<div class="sign ${a?"done":why?"wait":"next"}"><span class="signn">${a?"&#10003;":i+1}</span><div class="stack" style="gap:3px;flex:1;min-width:0"><b>${l[1]}</b><span class="small muted">${SIGN_SAY[l[0]]}</span>
          ${a ? `<span class="small">Signed by <b>${esc(a.by)}</b> on ${esc(fmtD(a.at))}</span>${handoverHtml(l[0])?`<div style="margin-top:7px">${handoverHtml(l[0])}</div>`:""}` : why ? (d.cleared ? `<span class="small muted">${esc(why)}</span>` : "") : `<div class="noprint"><button type="button" class="primary" data-act="approve" data-id="${l[0]}">Sign as ${esc(S.user.name)}</button></div>`}</div></div>`; }).join("")}</div>
      <details ${done&&d.state!=="approved"?"open":""}><summary>Manual QC checklist: ${done} of ${QC_TOTAL} ticked</summary>
        <div class="stack" style="margin-top:10px"><div class="bar" role="img" aria-label="${p}%"><i class="good" style="width:${p}%"></i></div>
        <p class="small muted">The tool ticks what it can verify by itself. A person ticks the rest. Skip what does not apply to this kind of file.</p>
        ${QC.map((q,si)=>{ const ids = q[1].map((_,ii)=>`${si+1}.${ii+1}`), n = ids.filter(qcTicked).length;
          return `<details><summary>${si+1}. ${q[0]} <span class="muted num">(${n}/${ids.length})</span></summary><div class="stack" style="gap:6px;margin:8px 0 4px 4px">
            ${q[1].map((t,ii)=>{ const id = ids[ii], auto = qcAuto(id);
              return `<label style="flex-direction:row;align-items:flex-start;gap:8px;font-size:14px;color:var(--ink)"><input type="checkbox" id="qc-${si+1}-${ii+1}" style="width:auto;margin-top:4px" ${auto==null?`data-qc="${id}"`:"disabled"} ${qcTicked(id)?"checked":""}><span>${esc(t)}${auto==null?"":` <span class="pill ${auto?"good":"crit"}">${auto?"Checked by the tool":"The tool found a problem"}</span>`}</span></label>`; }).join("")}</div></details>`; }).join("")}</div></details></div>`; }

/* ---------- the report: one top, one list of problems, for every kind of file ---------- */
// Counts by seriousness. Each tile shows that slice of the list.
function tilesHtml(d, clean, link){ const c = d.counts, tot = c.Critical + c.Major + c.Verify + c.Minor;
  const t = (cls, n, label, hint, id) => link ? `<button type="button" class="sevt ${cls}" data-act="filter" data-id="${id}" ${n?"":"disabled"}><b class="num">${n}</b><span>${label}</span><small>${hint}</small></button>`
    : `<div class="sevt ${cls}"><b class="num">${n}</b><span>${label}</span><small>${hint}</small></div>`;
  const seg = (n, cls) => n ? `<i class="${cls}" style="flex:${n}"></i>` : "";
  return `<div class="sev">${t("crit",c.Critical,"Critical","Stops the file","Critical")}${t("warn",c.Major,"Major","Fix before sending","Major")}${c.Verify?t("verify",c.Verify,"To verify","A person has to check","Verify"):""}${t("minor",c.Minor,"Minor","Good to fix","Minor")}
      ${clean && clean[1] > 1?`<div class="sevt clean${clean[0]===clean[1]?" all":""}"><b class="num">${clean[0]}<small> of ${clean[1]}</small></b><span>Clean</span><small>${clean[2]}</small></div>`:""}</div>
    ${tot?`<div class="sevbar" role="img" aria-label="Open problems: ${c.Critical} critical, ${c.Major} major, ${c.Verify} to verify, ${c.Minor} minor">${seg(c.Critical,"crit")}${seg(c.Major,"warn")}${seg(c.Verify,"verify")}${seg(c.Minor,"minor")}</div>`:""}`; }
// Where the open problems are: the checks that failed most.
function whereHtml(items){ const by = new Map();
  items.forEach(i => { if(i.done) return; const name = i.check ? ckName(i.check) : i.sev==="Verify" ? "Not checked yet" : "Other remarks", o = by.get(name) || {name, n:0, rank:9}; o.n++; o.rank = Math.min(o.rank, SEV_RANK[i.sev]); by.set(name, o); });
  const rows = [...by.values()].sort((a,b)=>(b.n-a.n) || (a.rank-b.rank)).slice(0,5), mx = rows.length ? rows[0].n : 1, cls = ["crit","warn","verify","minor"]; if(rows.length < 2) return "";
  return `<div class="where"><h3>Checks that failed most</h3>${rows.map(r=>`<div class="whrow"><span>${esc(r.name)}</span><div class="bar"><i class="${cls[r.rank]}" style="width:${Math.max(5,Math.round(r.n/mx*100))}%"></i></div><b class="num">${r.n}</b></div>`).join("")}</div>`; }
// The same file checked again: how many problems each check found. Checks saved before problems were counted this way are left out.
const checkNo = sh => { const all = fileRuns(sh), at = all.findIndex(r=>r.id===sh.runId); return at >= 0 ? at+1 : all.length; };
function revisionHtml(){ const sh = S.sheet, all = fileRuns(sh), at = all.findIndex(r=>r.id===sh.runId), upTo = at >= 0 ? all.slice(0,at+1) : all;
  const rs = upTo.map((r,i)=>({r,k:i+1})).filter(o=>o.r.meta).slice(-6); if(rs.length < 2) return "";
  const vals = rs.map(o=>o.r.meta.f), mx = Math.max(1,...vals), first = vals[0], last = vals[vals.length-1];
  const say = last < first ? `Problems found went down from ${first} to ${last}.` : last > first ? `Problems found went up from ${first} to ${last}.` : `Problems found stayed at ${last}.`;
  return `<div class="where"><h3>Check ${upTo.length} of this file</h3><p class="small muted">${say}</p>
    <div class="revbars" role="img" aria-label="Problems found at each check: ${vals.join(", ")}">${rs.map((o,i)=>`<div class="${i===rs.length-1?"now":""}" title="${esc(fmtD(o.r.date))}"><b class="num">${vals[i]}</b><div class="trk"><i style="height:${Math.max(6,Math.round(vals[i]/mx*100))}%"></i></div><span>Check ${o.k}</span></div>`).join("")}</div></div>`; }
// "Share with client": a signed, read-only summary page. Only what the client should see goes in it.
function shareSummary(){ const sh = S.sheet, d = decision(), run = S.runs.find(r=>r.id===sh.runId), ap = sh.approvals||{}, items = reportItems();
  const codes = new Set(); (sh.results||[]).forEach(x => Object.entries(x.res||{}).forEach(([id,v]) => { if(v && v.s !== "skip") codes.add(id); }));
  items.forEach(i => { if(i.check) codes.add(i.check); });
  const names = [...codes].map(id => (chk(id)||{}).name).filter(Boolean).filter((n,i,a)=>a.indexOf(n)===i);
  const kind = sh.kind==="book" ? `Workbook of ${plural((sh.tabs||[]).length,"tab","tabs")}` : (sh.plan && sh.plan.label) || "";
  return {client:sh.client, file:sh.name, kind, date: run ? run.date : today(), by: run && run.by || (S.user && S.user.name) || "", state:d.state, score:d.score, counts:d.counts,
    fixed: items.filter(i=>i.done).length, checks:names, signs: LEVELS.map(l => ({step:l[1], by: ap[l[0]] ? ap[l[0]].by : "", at: ap[l[0]] ? String(ap[l[0]].at||"").slice(0,10) : ""}))}; }
function sharePanel(){ const u = S.sheet.shareUrl; if(!u) return "";
  return `<div class="sharebox" role="status"><p class="small"><b>Client link ready.</b> Anyone with this link can see the summary page, without signing in, until ${esc(fmtD(S.sheet.shareExp||""))}. It shows the score, what was checked and the sign-offs, not the findings.</p>
    <div class="linkrow"><input type="text" readonly value="${esc(u)}" aria-label="Client link" id="shareUrl"><button type="button" class="primary" data-act="copyShare">Copy link</button><a class="btnlike" href="${esc(u)}" target="_blank" rel="noopener">Open</a></div></div>`; }
// What can be done with the result. The same buttons on every report.
function actionsHtml(){ const sh = S.sheet, demo = api.kind==="demo", book = sh.kind==="book", any = sh.kind==="any", gate = !book && !any;
  const ff = gate && sh.results.some(x=>verdict(x)==="false_flag" && !x.done), cleared = gate && sh.results.some(x=>verdict(x)==="pass" || x.done);
  const fixed = demo ? "" : book ? `<button type="button" data-act="revisedBook" ${BOOK?"":`disabled title="Load the file again to build a corrected copy"`}>Download corrected Excel</button>` : any && isParts(sh) ? `<button type="button" data-act="revisedDoc">Download corrected Word file</button>` : "";
  const d = decision(), canShare = d.state==="ready" || d.state==="approved";
  const share = demo ? "" : `<button type="button" data-act="makeShare" ${canShare?"":`disabled title="A client link can be made once no critical, major or to-verify point is open"`}>Share with client</button>`;
  return `${ff?`<button class="primary" type="button" data-act="dropFalse">Remove the false flags</button>`:""}<button type="button" class="${ff?"":"primary"}" data-act="downloadPdf">Download PDF report</button>${fixed}${gate||demo?"":`<button type="button" data-act="reportXlsx">Download Excel report</button>`}${share}
    <details class="more"><summary>More</summary><div class="acts2" style="margin-top:8px"><button type="button" data-act="downloadCsv">${demo?"Copy remarks as CSV":"Download remarks (CSV)"}</button><button type="button" data-act="copyReport">Copy all remarks</button>${gate?`<button type="button" data-act="downloadClean" ${cleared?"":"disabled"}>${demo?"Copy cleared rows":"Download cleared rows"}</button>`:""}${gate||demo?"":`<button type="button" data-act="askClient">${sh.questions&&sh.questions.length?"Ask the client's questions again":"What will the client ask?"}</button>`}<button type="button" data-act="printReport">Print</button></div></details>${sharePanel()}`; }
// The top of every report: the decision in words, the score, the counts, and the buttons.
function headHtml(o){ const sh = S.sheet, d = o.d, run = S.runs.find(r=>r.id===sh.runId), ring = {blocked:"false_flag",revise:"fix",ready:"pass",approved:"pass"}[d.state], glance = whereHtml(o.items) + revisionHtml();
  return `<div class="card report ${d.state}" id="report">
      <div class="row rhead"><div class="stack" style="gap:8px;flex:1;min-width:260px">
        <p class="small muted">QC report for <b>${esc(sh.client)}</b> · ${esc(sh.name)} · ${esc(fmtD(run ? run.date : today()))}${run&&run.by?` · checked by ${esc(run.by)}`:""}${checkNo(sh) > 1?` · check ${checkNo(sh)} of this file`:""}</p>
        <p class="headline"><span class="hi">${d.headline}</span></p>
        <p class="row" style="justify-content:flex-start;gap:10px"><span class="decide ${d.tone}">${d.label}</span><span>${esc(d.why)}</span></p>
        ${o.line?`<p class="small muted">${o.line}</p>`:""}</div>
        <div class="stack" style="gap:4px;align-items:center">${scoreRing(d.score, ring)}<span class="small muted">QC score</span></div></div>
      ${tilesHtml(d, o.clean, !o.gate)}
      ${glance?`<div class="glance">${glance}</div>`:""}
      ${sh.aiError?`<p class="note warn">${sh.mode==="ai"?"":"The AI review did not run: "}${esc(sh.aiError)}</p>`:""}
      <div class="acts2 noprint">${o.actions}</div>
      <span class="small muted" id="reportStatus" role="status"></span>
    </div>`; }
// One problem: where it is, what is wrong, what to do. Nothing else.
function itemCard(it, n){ const tone = it.sev==="Verify" ? "verify" : SEVP[it.sev] || "warn";
  return `<article class="finding ${tone}${it.done?" done":""}"><p class="small"><span class="fnum">${n}</span><span class="pill ${tone==="verify"?"neutral":tone}">${it.sev==="Verify"?"To verify":esc(it.sev)}</span> <b>${esc(it.group)}</b>${it.where?` <span class="muted">· ${esc(it.where)}</span>`:""} <span class="src ${it.src}" title="${esc(ckName(it.check))}">${it.src==="rule"?"Rule":"AI"}</span>${it.done?` <span class="pill good">Resolved</span>`:""}</p>
      <p class="fprob">${esc(it.problem)}</p><div class="fixbox row"><span>${it.fix?`<b>Do this:</b> ${esc(it.fix)}`:""}</span>${it.done?"":`<button type="button" class="noprint" data-act="itemDone" data-id="${esc(it.key)}">Mark resolved</button>`}</div></article>`; }
const FLT_SAY = {Critical:"Critical problems", Major:"Major problems", Verify:"Points a person has to check", Minor:"Minor notes"};
// The list of problems. With no filter: the five most serious, then the rest folded away. With a filter: everything that matches.
function findingsHtml(items, parts){ const flt = S.reportFilter || "all", match = i => i.sev===flt || i.part===flt, on = flt !== "all" && items.some(match);
  const first = on ? [] : items.filter(i=>!i.done && i.sev!=="Minor").slice(0,5), keys = new Set(first.map(i=>i.key)), rest = on ? items.filter(match) : items.filter(i=>!keys.has(i.key));
  const count = t => items.filter(t).length, chips = [["all","All",items.length],["Critical","Critical",count(i=>i.sev==="Critical")],["Major","Major",count(i=>i.sev==="Major")],["Verify","To verify",count(i=>i.sev==="Verify")],["Minor","Minor",count(i=>i.sev==="Minor")]].concat((parts||[]).map(p=>[p[0],p[1],count(i=>i.part===p[0])])).filter(ch=>ch[0]==="all" || ch[2]);
  const chipRow = `<div class="chips noprint" role="group" aria-label="Show">${chips.map(ch=>`<button type="button" class="${(on?flt:"all")===ch[0]?"on":""}" data-act="filter" data-id="${ch[0]}">${ch[1]} <span class="num">${ch[2]}</span></button>`).join("")}</div>`;
  let num = first.length; const cards = rest.map(it=>itemCard(it, ++num)).join(""), title = FLT_SAY[flt] || (parts||[]).filter(p=>p[0]===flt).map(p=>p[1])[0] || "Problems";
  return { on,
    first: first.length ? `<section class="group" id="fixFirst"><header><h2>Fix these first</h2><span class="small muted">${first.length===1?"The most serious problem.":`The ${first.length} most serious problems.`} Each says where it is and what to do.</span></header>${first.map((it,k)=>itemCard(it,k+1)).join("")}</section>` : "",
    rest: on ? `<section class="group" id="allFind"><header><h2>${esc(title)} <span class="muted num">(${rest.length})</span></h2></header>${chipRow}${cards}</section>`
      : rest.length ? `<details class="group safe" id="allFind" ${S.allOpen || !first.length?"open":""}><summary>${first.length?`Show the other ${plural(rest.length,"problem","problems")}`:`Show all ${plural(rest.length,"problem","problems")}`}</summary><div class="group" style="margin-top:10px">${chipRow}${cards}</div></details>` : "" }; }
const howHtml = text => `<details class="group safe"><summary>How this was checked</summary><div class="card" style="margin-top:10px"><p class="small">${text}</p>
      <p class="small muted">A problem marked “Rule” comes from a fixed check and is the same every time. One marked “AI” is a reviewer's judgement: check it if you disagree. Hover over the mark to see which check it was.</p></div></details>`;
// Everything below the top of a report, in the same order for every kind of file.
function reportBody(o){ const sh = S.sheet, fl = findingsHtml(o.items, o.parts), d = o.d;
  return headHtml(o) + (d.cleared ? signHtml() : "") + (fl.on ? fl.rest : fl.first) + briefHtml() + questionsHtml() + (fl.on ? "" : fl.rest) + (o.rows||"") + howHtml(o.how)
    + (d.cleared ? "" : signHtml()) + (sh.client ? feedbackHtml(sh.client, sh.name) : ""); }

V.guide = () => `
  <div class="card"><h2 style="font-size:24px">Before a file goes to the client, GARUD <span class="hi">checks it the way the client would.</span></h2>
    <p class="muted" style="max-width:70ch">Give it anything your team is about to send: a blog list, a content strategy, meta tags, an audit, a report, a tracker with many tabs. You do not say what it is and you do not need a template. The tool reads the file in your own layout, opens the documents and pages it links to, and tells you what a strict client would catch.</p></div>
  <div class="grid g3">
    <div class="card"><span class="stepn">1</span><h3>Add the file</h3><p>On <a href="#gate">Check a file</a>, type the client name. Paste a Google, SharePoint or OneDrive link, or drop an Excel, Word, PowerPoint or PDF file. The tool tells you what it understood the file to be.</p></div>
    <div class="card"><span class="stepn">2</span><h3>Run the QC</h3><p>Fixed rules check lengths, links, spelling, leftover text and the brand name. An AI reviewer then reads the work the way a strict client would, using everything saved about that client.</p></div>
    <div class="card"><span class="stepn">3</span><h3>Read the decision</h3><p>The top of the report says Blocked, Needs revision or Ready for sign-off, with a score and a count of problems. “Fix these first” lists the five most serious.</p></div>
    <div class="card"><span class="stepn">4</span><h3>Fix and check again</h3><p>Correct the file yourself, or download the corrected copy the tool builds. Mark problems resolved, or run the QC again. The report shows how the count changed from check to check.</p></div>
    <div class="card"><span class="stepn">5</span><h3>Sign off and send</h3><p>When no critical or major problem is left, three people sign. Download the PDF report and send that to the client.</p></div>
  </div>
  <div class="card"><h2>The decision on a file</h2>
    <div class="scroll"><table><thead><tr><th>Decision</th><th>When</th><th>What you do</th></tr></thead><tbody>
      <tr><td><span class="decide crit">Blocked</span></td><td>At least one critical problem is open.</td><td>Fix it. A file is never sent like this.</td></tr>
      <tr><td><span class="decide warn">Needs revision</span></td><td>A major problem is open, or a point needs a person to check.</td><td>Fix or check it, then mark it resolved.</td></tr>
      <tr><td><span class="decide good">Ready for sign-off</span></td><td>Nothing serious is open. Minor notes may be left.</td><td>Three people sign: the maker, a reviewer and the project owner.</td></tr>
      <tr><td><span class="decide good">Approved</span></td><td>All three have signed.</td><td>Send it to the client.</td></tr>
    </tbody></table></div></div>
  <div class="card"><h2>What you can take away from a report</h2><dl class="kv">
    <dt>PDF report</dt><dd>The decision, the score, every problem with what to do, the client's likely questions and the sign-offs. One click.</dd>
    <dt>Data sources</dt><dd>On the Clients page, each client has its own switches for the outside data the tool may spend a call on. Everything paid is off until you turn it on, and a source is used only when the file holds something it can check.</dd>
    <dt>Will it rank?</dt><dd>Beside the checklist, every file is checked for a keyword already given to another page of this client, pages that do not open, pages set to noindex, a canonical pointing elsewhere, and schema that does not parse. Written work also gets AEO checks, and money or health content gets three more.</dd>
    <dt>Corrected file</dt><dd>For a workbook, your own Excel file back with the corrected cells written into it. Screenshots, colours, formulas and every other tab stay exactly as they were. Two tabs are added: every change made, and every problem still left for a person. For a document, a Word copy with the remarks worked in.</dd>
    <dt>Excel report</dt><dd>Every problem in rows, to sort, filter or paste into your own QC sheet.</dd>
    <dt>The client's questions</dt><dd>What a sceptical client would ask about this file, with the answer to have ready.</dd>
    </dl></div>
  <div class="card"><h2>Words you will see</h2><dl class="kv">
    <dt>QC score</dt><dd>Out of 100. Every open problem lowers it, and a serious one lowers it more.</dd>
    <dt>Critical, Major, Minor</dt><dd>How serious a problem is. Critical stops the file. Major sends it back. Minor is good to fix but does not hold the file.</dd>
    <dt>To verify</dt><dd>The tool could not decide, for example because a link did not open. A person checks it.</dd>
    <dt>Rule and AI</dt><dd>A problem marked Rule comes from a fixed check and is the same every time. One marked AI is a reviewer's judgement: check it if you disagree.</dd>
    <dt>Clean</dt><dd>A row, blog or tab with no critical or major problem.</dd>
    <dt>Sign-off</dt><dd>Self QC by the person who made the file, Technical and data QC by a second person, Final business QC by the project owner. Each name and date stays with the report.</dd>
    <dt>Client notes and feedback</dt><dd>Under <a href="#history">Clients</a>, write the brand names, the right website and what the client complained about. The AI reads this on every check for that client.</dd>
    <dt>Repeat problem</dt><dd>The same check failed in three or more checks for one client. That points to a gap in the process, not one person's mistake.</dd>
    <dt>Your own checks</dt><dd>On <a href="#checks">Checklist</a>, add a rule in your own words. It runs on every file from then on.</dd></dl></div>
  <div class="card"><h2>A QC sheet of flags is checked differently</h2><p style="max-width:75ch">A sheet with a URL column and a Flag column lists problems your team found on a website. The tool opens each live page and tells you which flags are true. A wrong flag is marked “False flag” and can be removed in one click, before the client finds it.</p></div>
  <div class="card"><h2>What it cannot do yet</h2><ul class="clean"><li>It reads the text of PDF files, but not scanned PDFs that are only pictures. Open those in Google Docs first. The old .doc and .ppt formats are not read; save those as .docx or .pptx.</li><li>It cannot see your Search Console or GA4, so it cannot confirm that a traffic number is the real one.</li><li>For a logo, it checks that an image is there, not that it is the right logo. For fonts, it counts how many are used.</li><li>A file opened by link can be up to 3 MB. Drop a larger file on the page instead.</li><li>A list with linked documents is checked 40 rows at a time.</li><li>Pages that build their content with JavaScript may not be readable.</li><li>It can be wrong. A person makes the final call on every problem.</li></ul></div>`;

/* ---------- data ---------- */
const codeNum = c => Number(String(c).replace(/\D/g,"")) || 0;
async function loadAll(){ S.error = "";
  try{
    let [c,k,r,p] = await Promise.all([api.list("clients"),api.list("checks"),api.list("runs"),api.list("process_status")]);
    c = c.filter(x => !/^\[(merged|removed)\] /.test(x.name)); S.rawRuns = r.map(x=>({id:x.id,client_id:x.client_id}));
    const byId = {}; c.forEach(x => { byId[x.id] = x.name; });
    c.sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)) || a.name.localeCompare(b.name));
    S.clientMeta = {}; S.brands = {};
    c.forEach(x => { S.clientMeta[x.name] = {onboarded_on:x.onboarded_on||"", finance_told_on:x.finance_told_on||"", finance_told_by:x.finance_told_by||"",
      account_manager:x.account_manager||"", finance_email:x.finance_email||"", payment_terms:x.payment_terms==null?"":x.payment_terms, currency:x.currency||""};
      if(x.brand && typeof x.brand === "object") S.brands[x.name] = x.brand; });
    S.clients = c.map(x=>x.name); S.clientIds = {}; S.profiles = {}; S.sources = {}; c.forEach(x => { if(x.sources && typeof x.sources === "object") S.sources[x.name] = Object.assign(srcDefaults(), x.sources); }); c.forEach(x => { S.clientIds[x.name] = x.id; S.profiles[x.name] = x.profile || ""; });
    for(const e of EXTRA_CORE){ if(!k.some(x=>x.code===e.code)){ try{ k.push(await api.insert("checks", Object.assign({origin:"Core",active:true}, e))); }catch(err){ /* another person added it first, or the workspace is read-only */ } } }
    k = k.filter(x=>x.origin!=="Team"); // rows left behind by the Teams page that used to be here
    S.checks = k.map(x=>({id:x.code,dbid:x.id,name:x.name,how:x.how,type:x.type,origin:x.origin,on:x.active})).sort((a,b)=>codeNum(a.id)-codeNum(b.id));
    S.notes = r.filter(x=>byId[x.client_id] && x.mode === "feedback").map(x=>({id:x.id,client:byId[x.client_id],text:x.name,type:(x.fails||{}).type||"client",about:(x.fails||{}).about||"",date:String(x.run_date).slice(0,10),by:x.by_name||"",at:String(x.created_at||"")}));
    S.runs = r.filter(x=>byId[x.client_id] && !/^(feedback|removed|watch)/.test(x.mode||"")).map(x=>({id:x.id,client:byId[x.client_id],name:x.name,date:String(x.run_date).slice(0,10),rows:x.row_count,pass:x.pass_count,fails:cleanFails(x.fails),kw:(x.fails && Array.isArray(x.fails._kw) ? x.fails._kw : []),meta:metaOf(x.fails),cleared:x.cleared,mode:x.mode,by:x.by_name||"",at:String(x.created_at||"")}))
      .sort((a,b)=>(a.date+a.at).localeCompare(b.date+b.at));
    S.proc = {}; p.forEach(x => { if(byId[x.client_id]) S.proc[byId[x.client_id]+"|"+x.check_code] = x.status; });
    if(S.filter !== "all" && !S.clients.includes(S.filter)) S.filter = "all";
  }catch(e){ S.error = "Could not load the workspace: " + e.message; }
}
async function ensureClient(name){ if(S.clientIds[name]) return S.clientIds[name];
  const row = await api.insert("clients",{name}); S.clientIds[name] = row.id; if(!S.clients.includes(name)) S.clients.push(name); return row.id; }
function fail(e){ S.error = e && e.message ? e.message : String(e); render(); }

/* ---------- gate run ---------- */
function runState(){ const sh = S.sheet; return { cleared: decision().cleared, results: {rows: sh.rows, results: sh.results, qc: sh.qc||{}, approvals: sh.approvals||{}, baseUrl: sh.baseUrl||"", mode: sh.mode||"", aiError: sh.aiError||"", kind: sh.kind||"", plan: sh.plan||null, questions: sh.questions||[], brief: sh.brief||null} }; }
function syncRun(){ saveRun(); }
async function openRun(id, btn){ if(btn){ btn.disabled = true; btn.textContent = "Opening..."; }
  try{ const run = S.runs.find(r=>r.id===id), full = await api.getRun(id), d = full && full.results;
    if(run && d && d.kind === "book" && Array.isArray(d.findings)){ S.sheet = {client:run.client,name:run.name,baseUrl:"",link:"",sample:false,kind:"book",tabs:d.tabs||[],findings:d.findings,rows:[],results:null,mode:d.mode||"",aiError:d.aiError||"",runId:id,play:d.play||"",questions:d.questions||[],brief:d.brief||null,pageNote:d.pageNote||"",approvals:d.approvals||{},qc:d.qc||{}}; BOOK = null; S.reportFilter = "all"; S.view = "gate"; location.hash = "gate"; render(); return; }
    if(!run || !d || !Array.isArray(d.rows) || !Array.isArray(d.results)) throw new Error("This run has no saved detail to open. Runs made from now on can be reopened.");
    S.sheet = {client:run.client,name:run.name,baseUrl:d.baseUrl||"",link:"",sample:false,rows:d.rows,results:d.results,qc:d.qc||{},approvals:d.approvals||{},mode:d.mode||run.mode||"",aiError:d.aiError||"",runId:id,kind:d.kind||"",plan:d.plan||null,planState:"",note:"",questions:d.questions||[],brief:d.brief||null};
    S.importNote = ""; S.reportFilter = "all"; if(location.hash === "#gate") render(); else location.hash = "gate";
  }catch(e){ if(btn){ btn.disabled = false; btn.textContent = "Open"; } fail(e); } }
async function runGate(btn){ const sh = S.sheet, n = sh.rows.length; if(!n) return;
  const base = $("#impBase"); if(base) sh.baseUrl = base.value.trim();
  if(!sh.client){ setStatus("#gateStatus","Enter the client name at the top first, so the run is saved to the right client."); const c = $("#impClient"); if(c) c.focus(); return; }
  if(sh.baseUrl && !/^https?:\/\//i.test(sh.baseUrl)){ setStatus("#gateStatus","The website must start with https://"); return; }
  setStatus("#gateStatus","");
  const act = S.checks.filter(c=>c.on).map(c=>({code:c.id,name:c.name,how:c.how,type:c.type}));
  if(!act.length){ setStatus("#gateStatus","Turn on at least one check on the Checks page."); return; }
  const seen = {}; sh.rows.forEach(r => { const k = normPath(r.url) + "|" + r.flag.toLowerCase().replace(/\s+/g," ").trim(); r.dup = seen[k] || 0; if(!seen[k]) seen[k] = r.id; });
  btn.disabled = true; btn.textContent = "Running...";
  const batches = []; for(let i = 0; i < n; i += 6) batches.push(sh.rows.slice(i,i+6));
  const got = [], profile = (S.profiles||{})[sh.client] || ""; let mode = "ai", aiError = "", done = 0;
  const prog = $("#gateProg"), bar = $("#gateBar"); if(prog) prog.hidden = false;
  const show = () => { if(bar) bar.style.width = Math.round(done/n*100) + "%"; setStatus("#gateProgText", done < n ? `Opening pages and running checks: ${done} of ${n} rows done` : "Saving the report"); };
  // One retry per batch: a slow page or a busy AI call often succeeds the second time.
  const runBatch = async rows => { let last; for(let t = 0; t < 2; t++){ try{ const data = await api.fn("run-gate",{rows,baseUrl:sh.baseUrl,checks:act,clientProfile:profile});
      if(!data || !Array.isArray(data.results)) throw new Error("The server returned an unexpected reply."); return data; }catch(e){ last = e; if(/sign in|session/i.test(e.message)) break; } } throw last; };
  show();
  try{
    let next = 0; const worker = async () => { while(next < batches.length){ const b = batches[next++], data = await runBatch(b);
      got.push(...data.results); if(data.mode !== "ai"){ mode = "rules"; aiError = data.aiError || aiError; } done += b.length; show(); } };
    await Promise.all([worker(), worker()]);
    sh.results = sh.rows.map(r => { const o = got.find(x=>Number(x.id)===r.id);
      return o ? {id:r.id,res:o.res||{},objection:String(o.objection||""),evidence:String(o.evidence||""),page:o.page||null,done:false}
               : {id:r.id,res:{C0:{s:"skip",note:"No result came back for this row."}},objection:"",evidence:"",page:null,done:false}; });
    await finishRun(mode, aiError);
  }catch(e){ btn.disabled = false; btn.textContent = "Run the gate"; if(prog) prog.hidden = true; setStatus("#gateStatus","The gate could not run: " + e.message); }
}
// Saves a finished run to the client's history and shows the report.
async function finishRun(mode, aiError){ const sh = S.sheet, n = sh.rows.length;
  sh.mode = mode; sh.aiError = aiError; sh.qc = {}; sh.approvals = {}; sh.questions = []; sh.brief = null; S.reportFilter = "all"; S.allOpen = false;
  const fails = {}; sh.results.forEach(x => Object.entries(x.res).forEach(([id,v]) => { if(v.s==="fail") fails[id] = (fails[id]||0)+1; }));
  const client = sh.client || "Unnamed client", name = sh.name || "Untitled deliverable"; sh.client = client; sh.name = name;
  if(!sh.kwPairs){ const k = kwClashes(sh); sh.kwPairs = k.mine; sh.kwExtra = k.found.concat(schemaProblems(sh), jumpProblems(sh), wordProblems(sh), mustProblems(sh), totalsProblems(sh), backlinkProblems(sh)); }
  if(!sh.sample && api.kind !== "demo"){ try{ sh.kwExtra = (sh.kwExtra||[]).concat(await pageProblems(sh)); }catch(e){}
    try{ setStatus("#gateProgText","Opening the backlink pages"); sh.kwExtra = (sh.kwExtra||[]).concat(await backlinkLive(sh, p => setStatus("#gateProgText", p))); }catch(e){}
    try{ sh.kwExtra = (sh.kwExtra||[]).concat(await gscProblems(sh)); }catch(e){}
  }
  const cid = await ensureClient(client);
  if((S.sources||{})[client]) { try{ await api.update("clients", cid, {sources:S.sources[client]}); }catch(e){} }
  const st = runState(), pass = sh.results.filter(x=>verdict(x)==="pass").length, meta = runMeta(reportItems().length);
  const row = await api.insert("runs",{client_id:cid,name,run_date:today(),row_count:n,pass_count:pass,fails:Object.assign({}, fails, meta),cleared:st.cleared,mode,results:st.results,by_name:S.user.name});
  sh.runId = row.id; setTimeout(runAlert, 0); S.runs.push({id:row.id,client,name,date:today(),rows:n,pass,fails,kw:meta._kw||[],meta:metaOf(meta),cleared:st.cleared,mode,by:S.user.name,at:""});
  S.importNote = ""; goToReport(); render(); autoClient(); }

/* ---------- a whole workbook: every tab checked, one list of findings ---------- */
// S.sheet for this kind: kind "book", tabs [{name, kind, aoa, count}], findings [{sev, tab, where, problem, fix, check, src, done}].
const TYPOS = [["Anwer","Answer"],["Takeway","Takeaway"],["Conclution","Conclusion"],["Introdution","Introduction"],["Recieve","Receive"],["Accomodation","Accommodation"],["Itenary","Itinerary"],["Itinery","Itinerary"],["Seperate","Separate"],["Definately","Definitely"],["Occured","Occurred"],["Enviroment","Environment"],["Goverment","Government"],["Begining","Beginning"],["Untill","Until"]];
const BOOK_CHECKS = {B8:"Status in the sheet matches the findings",B9:"One keyword, one blog idea",B7:"Live page matches the sheet",B1:"Meta title and description fit the length",B2:"Published link goes to the right blog",B3:"URLs are clean and consistent",B4:"No duplicate blogs",B5:"No spelling mistakes in the strategies",B6:"Brand name is written one way"};
Object.keys(BOOK_CHECKS).forEach(id => { ANYC[id] = {id,name:BOOK_CHECKS[id],how:"",type:"rule",origin:"Core",on:true}; });
Object.assign(SEV, {B8:"Major",B9:"Minor",B7:"Major",B1:"Minor",B2:"Critical",B3:"Minor",B4:"Major",B5:"Major",B6:"Major"});
const KIND_SAY = {tracker:"Tracker",strategy:"Strategies",ideas:"Idea lists",other:"Other tabs"};
// What a workbook's own tabs are about, so the AI is briefed on the right kind of work.
const SHEET_TYPE = [[/status code|redirect|canonical|indexab|noindex|robots\.txt|sitemap|crawl|core web|hreflang|broken link|page speed/i,"technical_audit"],
  [/search volume|keyword difficulty|\bkd\b|seed keyword/i,"keyword_research"],
  [/impression|\bctr\b|avg\.? ?pos|average position|clicks|sessions|bounce/i,"performance_report"],
  [/schema|json.?ld|structured data|rich result/i,"schema"],
  [/backlink|referring domain|anchor text|guest post/i,"link_building"],
  [/meta title|meta desc/i,"meta_tags"]];
const sheetType = us => { const h = us.map(u=>u.tab + " " + u.text.slice(0,600)).join(" "); return (SHEET_TYPE.find(x=>x[0].test(h)) || [0,"other"])[1]; };
function tabKind(aoa){ const h = aoa.slice(0,3).map(r=>r.join(" | ")).join(" | ").toLowerCase();
  return /meta\s*title/.test(h) && /publish|url|slug/.test(h) ? "tracker" : /content outline|word limit|seo inputs/.test(h) ? "strategy" : /keyword/.test(h) && /idea|title|topic|cs link/.test(h) ? "ideas" : "other"; }
function bookTabs(bytes, base){ const wb = XLSX.read(bytes,{type:"array",cellStyles:true}), map = {};
  wb.SheetNames.forEach(n => { const rg = wb.Sheets[n]["!ref"] ? XLSX.utils.decode_range(wb.Sheets[n]["!ref"]) : {s:{r:0,c:0}}; map[n.trim()] = {sheet:n,r0:rg.s.r,c0:rg.s.c}; }); BOOK = {bytes, map};
  return wb.SheetNames.map(n => { const aoa = wsAoa(wb.Sheets[n], base).map(r=>r.map(c=>String(c==null?"":c))); return {name:n.trim(),aoa,kind:tabKind(aoa),count:0}; }).filter(t=>t.aoa.some(r=>r.some(c=>c.trim()))); }
function setBook(tabs, extra){ const sh = S.sheet;
  S.sheet = Object.assign({client:sh.client,name:sh.name,baseUrl:"",link:"",sample:false,kind:"book",tabs,findings:null,rows:[],results:null,mode:"",runId:null,playSet:false,play:""}, extra||{});
  trackerRows();
  S.sheet.play = ""; S.sheet.playSet = false; // each tab is matched to its own checklist when the QC runs
  S.importNote = ""; }
// The rows of each tracker tab, with the columns that say what a blog is.
function trackerRows(){ const col = (head,re,not) => head.findIndex(h=>re.test(h) && !(not && not.test(h)));
  S.sheet.tabs.forEach(t => { if(t.kind !== "tracker" || !t.aoa){ if(t.kind !== "tracker" && t.aoa) t.count = 1; return; } const hi = Math.max(0, t.aoa.findIndex(r=>/meta\s*title/i.test(r.join("|")))), head = t.aoa[hi].map(c=>c.trim());
    t.c = {hi, head, iT:col(head,/t+itle|ttile|topic|blog name/i,/meta|check|tag/i), iMT:col(head,/meta\s*title/i,/check/i), iMD:col(head,/meta\s*desc/i,/check/i), iS:col(head,/url structure|slug|permalink/i), iP:col(head,/publish/i,/date/i), iTC:col(head,/title\s*check/i), iMC:col(head,/desc\w*\s*check/i)};
    t.rows = t.aoa.map((r,i)=>({r,n:i+1})).slice(hi+1).filter(x=>t.c.iT >= 0 && (x.r[t.c.iT]||"").trim()); t.count = t.rows.length;
    if(!t.count){ t.kind = "other"; t.rows = null; t.count = 1; } // a tracker with no blogs in it is just another tab
  }); }
const rowList = ns => ns.length === 1 ? `row ${ns[0]}` : `rows ${ns.slice(0,8).join(", ")}${ns.length > 8 ? ` and ${ns.length-8} more` : ""}`;
const tabList = ns => ns.slice(0,2).join(", ") + (ns.length > 2 ? ` and ${ns.length-2} more` : "");
// The ways the brand name is written in running text, most common first: [[form, {n, tabs}]].
// Web addresses and URL slugs are left out: there it is always lower case.
function brandForms(){ const sh = S.sheet, key = String(sh.client||"").toLowerCase().replace(/[^a-z0-9]/g,""); if(key.length < 4) return null;
  const re = new RegExp("^"+key.replace(/s$/,"").split("").join("\\s?")+"s?$","i"), seen = {};
  sh.tabs.forEach(t => { if(t.aoa) t.aoa.forEach(r => r.join(" ").split(/\s+/).forEach(w => { const v = w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,"").replace(/['’]s$/,""); if(/[./@_-]/.test(v) || !re.test(v)) return; const o = seen[v] = seen[v] || {n:0,tabs:new Set()}; o.n++; o.tabs.add(t.name); })); });
  const forms = Object.entries(seen).sort((a,b)=>b[1].n-a[1].n); return forms.length ? forms : null; }
// Checks decided by code. The same file always gives the same findings.
function bookRules(){ const sh = S.sheet, F = [], add = (check,tab,where,problem,fix,sev,kind,rows,items) => F.push({sev:sev||SEV[check],tab,where,problem,fix,check,src:"rule",done:false,kind:kind||"",rows:rows||[],items:items||[]});
  sh.tabs.forEach(t => { if(t.kind !== "tracker" || !t.rows) return; const c = t.c, cell = (x,i) => i < 0 ? "" : (x.r[i]||"").replace(/\s+/g," ").trim(), name = i => c.head[i] || "";
    const over = (i,max) => t.rows.filter(x=>cell(x,i).length > max), lens = (xs,i) => { const l = xs.map(x=>cell(x,i).length); return Math.min(...l) === Math.max(...l) ? `${l[0]}` : `${Math.min(...l)} to ${Math.max(...l)}`; };
    const lt = over(c.iMT,60), ld = over(c.iMD,160);
    if(lt.length) add("B1",t.name,`${rowList(lt.map(x=>x.n))} · ${name(c.iMT)}`,`${plural(lt.length,"meta title is","meta titles are")} ${lens(lt,c.iMT)} characters. Over 60 is usually cut off in search results.`,"Shorten each to 60 characters or fewer, keeping the keyword.","","",lt.map(x=>x.n));
    if(ld.length) add("B1",t.name,`${rowList(ld.map(x=>x.n))} · ${name(c.iMD)}`,`${plural(ld.length,"meta description is","meta descriptions are")} ${lens(ld,c.iMD)} characters. Over 160 is usually cut off.`,"Shorten each to 160 characters or fewer.","","",ld.map(x=>x.n));
    const differ = [], pasted = [];
    t.rows.forEach(x => { const plan = cell(x,c.iS).toLowerCase().replace(/^\/?blog\//,"").replace(/^\/+|\/+$/g,"").replace(/\s+/g,""), pub = (cell(x,c.iP).match(/https?:\/\/\S+/)||[""])[0]; if(!plan || !pub) return;
      let last = pub.replace(/[?#].*$/,"").replace(/\/+$/,"").split("/").pop().toLowerCase(); try{ last = decodeURIComponent(last); }catch(e){ /* keep as written */ }
      if(/^https?-/.test(last)){ pasted.push([x.n,last]); return; }
      if(last === plan) return; // The words that say what a blog is about. Filler such as "best" or "india" is left out, and plurals are folded.
      const tok = v => new Set(v.split("-").map(w=>w.replace(/s$/,"")).filter(w=>w.length > 2 && !/^(best|top|india|for|the|and|guide|every|with|blog|\d+)$/.test(w))), a = tok(plan), b = tok(last), same = [...a].filter(w=>b.has(w)).length / Math.max(1, Math.min(a.size,b.size));
      if(same <= 0.5) add("B2",t.name,`row ${x.n} · ${name(c.iP)}`,`“${cell(x,c.iT).slice(0,70)}” links to “${last.slice(0,70)}”, which is a different blog.`,"Paste the correct published link, or clear the cell if this blog is not live yet.","","",[x.n]); else differ.push(x.n); });
    if(pasted.length) add("B2",t.name,`${rowList(pasted.map(x=>x[0]))} · ${name(c.iP)}`,`${plural(pasted.length,"live address has","live addresses have")} a full link inside the URL, such as “${pasted[0][1].slice(0,60)}”. A link was pasted where the short URL belongs.`,"Correct each URL on the website, redirect the old one, then update these cells.","Major","",pasted.map(x=>x[0]));
    if(differ.length) add("B3",t.name,`${rowList(differ)} · ${name(c.iP)}`,`The published URL is not the planned URL in ${plural(differ.length,"row","rows")}.`,"Check each is the right page, then update the planned URL so the sheet matches the site.","","",differ);
    const messy = t.rows.filter(x=>/[A-Z\s_]/.test((x.r[c.iS]||"").trim())); if(messy.length) add("B3",t.name,`${rowList(messy.map(x=>x.n))} · ${name(c.iS)}`,`The planned URL has a space, capital letter or underscore in ${plural(messy.length,"row","rows")}.`,"Use lower-case words joined by hyphens.","","",messy.map(x=>x.n));
    const slugs = t.rows.map(x=>cell(x,c.iS)).filter(Boolean), slash = slugs.filter(v=>v.endsWith("/")).length; if(slash && slash < slugs.length) add("B3",t.name,name(c.iS),`${slash} planned URLs end with “/” and ${slugs.length-slash} do not.`,"Pick one style and use it in every row.");
    [[c.iT,"blog title"],[c.iMT,"meta title"],[c.iS,"planned URL"]].forEach(([i,what]) => { if(i < 0) return; const seen = {}; t.rows.forEach(x => { const v = cell(x,i).toLowerCase(); if(v) (seen[v] = seen[v]||[]).push(x.n); });
      Object.values(seen).filter(ns=>ns.length > 1).slice(0,5).forEach(ns => add("B4",t.name,`${rowList(ns)} · ${name(i)}`,`The same ${what} is used in ${ns.length} rows.`,"Keep one. Two pages on the same topic compete with each other in search.")); }); });
  const text = t => t.aoa.map(r=>r.join(" ")).join(" "), strat = sh.tabs.filter(t=>t.kind === "strategy");
  TYPOS.forEach(([bad,good]) => { const hit = strat.filter(t=>new RegExp("\\b"+bad+"\\b").test(text(t))); if(hit.length) add("B5",plural(hit.length,"strategy tab","strategy tabs"),tabList(hit.map(t=>t.name)),`“${bad}” is misspelt. Writers copy strategy headings into the blog.`,`Change it to “${good}” in every tab.`,"","strategy",[],hit.map(t=>t.name)); });
  const key = String(sh.client||"").toLowerCase().replace(/[^a-z0-9]/g,"");
  const kwSeen = {};
  sh.tabs.forEach(t => { if(t.kind !== "ideas" || !t.aoa) return; const hi = t.aoa.findIndex(r=>/keyword/i.test(r.join("|"))); if(hi < 0) return; const head = t.aoa[hi], iI = head.findIndex(h=>/idea|title|topic/i.test(h)), iK = head.findIndex(h=>/keyword/i.test(h)); if(iI < 0 || iK < 0) return; let idea = "";
    t.aoa.slice(hi+1).forEach(r => { if((r[iI]||"").trim()) idea = r[iI].replace(/https?:\/\/\S+/g,"").trim(); const k = (r[iK]||"").toLowerCase().replace(/\s+/g," ").trim(); if(!k || !idea || /^https?:/.test(k)) return; (kwSeen[k] = kwSeen[k] || new Map()).set(idea, t.name); }); });
  const dupKw = Object.entries(kwSeen).filter(([,m])=>m.size > 1);
  if(dupKw.length){ const tabs = [...new Set(dupKw.flatMap(([,m])=>[...m.values()]))];
    add("B9",plural(tabs.length,"idea list","idea lists"),tabList(tabs),`${plural(dupKw.length,"keyword is","keywords are")} given to more than one blog idea, such as “${dupKw[0][0]}” (${[...dupKw[0][1].keys()].slice(0,2).map(x=>`“${x.slice(0,50)}”`).join(" and ")}).`,"Give each keyword to one idea. Two blogs on one keyword compete with each other in search.","","ideas",[],tabs); }
  const forms = brandForms();
  if(forms) forms.slice(1).forEach(([f,o]) => add("B6",plural(o.tabs.size,"tab","tabs"),tabList([...o.tabs]),`The brand is written “${f}” in ${plural(o.n,"place","places")}. Most of the file writes “${forms[0][0]}”.`,`Change it to “${forms[0][0]}”.`,"",[...o.tabs].some(n=>(sh.tabs.find(t=>t.name===n)||{}).kind==="strategy")?"strategy":"tracker",[],[...o.tabs]));
  return F; }
function bookCard(){ const sh = S.sheet, by = k => sh.tabs.filter(t=>t.kind===k), tr = by("tracker"), blogs = tr.reduce((s,t)=>s+(t.count||0),0), blogBook = Boolean(tr.length || by("strategy").length);
  const parts = [tr.length?`${plural(tr.length,"tracker","trackers")} with ${plural(blogs,"blog","blogs")}`:"", by("strategy").length?plural(by("strategy").length,"content strategy","content strategies"):"", by("ideas").length?plural(by("ideas").length,"idea list","idea lists"):"", by("other").length?plural(by("other").length,"other tab","other tabs"):""].filter(Boolean);
  return `<div class="card noprint"><div class="row"><div><h2>${esc(sh.name||"Untitled workbook")}</h2><span class="small muted">${esc(sh.client||"No client set")} · ${plural(sh.tabs.length,"tab","tabs")} read</span></div><button class="primary" type="button" data-act="runBook" id="runGate">${sh.findings?"Run the QC again":"Run the QC"}</button></div>
    <div class="todo"><h4>What the tool understood</h4><p><b>${blogBook ? `A blog workbook with ${parts.join(", ")}.` : `A workbook of ${plural(sh.tabs.length,"tab","tabs")}, with no blog tracker in it.`}</b></p>
      <p class="small muted">${blogBook ? "Fixed rules check every tab: lengths, links, URLs, duplicates, spelling, brand name. Each published page is opened and compared with the sheet. Then the AI reads every tracker row and every strategy." : "Fixed rules check every tab: spelling, the brand name, URLs and duplicates. Then the AI reads each tab on its own and checks the numbers, the recommendations and the wording against this client."} A large workbook takes a few minutes.</p></div>
    ${playPicker()}
    <p class="small" id="gateStatus" role="status" style="color:var(--crit);min-height:0"></p>
    <div id="gateProg" class="stack" style="gap:6px" hidden><div class="bar"><i id="gateBar" class="data" style="width:0%"></i></div><span class="small muted" id="gateProgText" role="status"></span></div></div>`; }
const bookOpen = () => (S.sheet.findings||[]).filter(f=>!f.done && f.sev !== "Minor").length;
const bookState = () => { const sh = S.sheet; return {kind:"book",play:sh.play||"",findings:sh.findings,tabs:sh.tabs.map(t=>({name:t.name,kind:t.kind,count:t.count||0})),mode:sh.mode||"",aiError:sh.aiError||"",questions:sh.questions||[],brief:sh.brief||null,pageNote:sh.pageNote||"",approvals:sh.approvals||{},qc:sh.qc||{}}; };
// The same wording on many tabs is one problem with a list of tabs, not a card each: without this
// a single repeated remark fills the whole "Fix these first" list and hides everything else.
// Every tab a finding was found on: a grouped one carries the list, a plain one just its own.
const findingTabs = f => (f.tabs && f.tabs.length) ? f.tabs : (f.tab ? [f.tab] : []);
function sameAcrossTabs(F){ const by = {}, out = [];
  F.forEach(f => { const k = `${f.sev}|${f.check||""}|${String(f.problem||"").toLowerCase().replace(/\s+/g," ").slice(0,70)}`; (by[k] = by[k] || []).push(f); });
  Object.values(by).forEach(g => { const tabs = [...new Set(g.map(f=>f.tab).filter(Boolean))];
    if(g.length < 3 || tabs.length < 3){ out.push(...g); return; }
    const shown = tabs.slice(0,4).join(", ") + (tabs.length > 4 ? ` and ${tabs.length - 4} more` : "");
    out.push(Object.assign({}, g[0], {tab:`${tabs.length} tabs`, where:shown, rows:[], tabs,
      fix:(g[0].fix || "") + (g[0].fix ? " " : "") + `Fix it on all ${tabs.length} tabs.`})); });
  return out; }

async function runBook(btn){ const sh = S.sheet; if(!sh.tabs.some(t=>t.aoa)){ setStatus("#gateStatus","This is a saved report. Load the file again to run a new check."); return; }
  if(!sh.client){ setStatus("#gateStatus","Enter the client name at the top first. It is also how the tool knows the brand name."); const c = $("#impClient"); if(c) c.focus(); return; }
  setStatus("#gateStatus",""); btn.disabled = true; btn.textContent = "Running..."; let F = bookRules(), units = [];
  sh.tabs.forEach(t => { if(t.kind !== "tracker" || !t.rows) return; const c = t.c, cols = [c.iT,c.iMT,c.iMD,c.iS,c.iP].filter(i=>i >= 0);
    t.rows.forEach(x => units.push({tab:t.name,id:units.length+1,n:x.n,label:(x.r[c.iT]||"").trim().slice(0,120),cells:cols.map(i=>({h:c.head[i],v:(x.r[i]||"").trim().slice(0,400),role:""})).filter(k=>k.v)})); });
  const n = units.length, batches = []; for(let i = 0; i < n; i += 5) batches.push(units.slice(i,i+5));
  const base = {step:"review",covered:"Meta title and meta description length. Spaces, capitals and trailing slashes in URLs. A published URL that is written differently from the planned URL, or has a full link pasted inside it. Duplicate rows. Report a published link only when it goes to a different topic or place than the title.",client:sh.client,name:sh.name,profile:clientFacts(sh.client),checks:customChecks(),context:"",
    plan:{type:"other",label:"Blog tracker",what:"Each row is one blog: its title, meta title, meta description, planned URL and the link it was published at.",focus:["Title, meta title and meta description name the same place and topic","Place and brand names are spelt right","Nothing is copied from another row by mistake"]}};
  const prog = $("#gateProg"), bar = $("#gateBar"); if(prog && n) prog.hidden = false; let done = 0, mode = n ? "ai" : "rules", aiError = "", missed = 0; const A = [];
  const live = units.map(u => { const t = sh.tabs.find(k=>k.name===u.tab), x = t.rows.find(r=>r.n===u.n), url = ((x.r[t.c.iP]||"").match(/https?:\/\/\S+/)||[""])[0]; return url ? {t,x,url} : null; }).filter(Boolean);
  // Tabs the tracker and strategy passes do not cover: a technical audit, a keyword sheet, a report.
  // Each one goes to the AI whole, so a workbook that is not a blog tracker still gets a real review.
  const sheetText = t => { const L = []; let len = 0;
    (t.aoa||[]).forEach(r => { if(len > 9000) return; const line = r.map(c=>String(c||"").trim()).join(" | ").replace(/(\s*\|)+$/,"").trim(); if(!line.replace(/[|\s]/g,"")) return; L.push(line.slice(0,600)); len += Math.min(line.length,600) + 1; });
    return L.join("\n"); };
  const sheets = sh.tabs.filter(t => t.aoa && t.kind !== "strategy" && !(t.kind === "tracker" && t.rows && t.rows.length))
    .map(t => ({tab:t.name, text:sheetText(t)})).filter(u => u.text.length > 40);
  const strat = sh.tabs.filter(t=>t.kind==="strategy" && t.aoa), total = live.length + n + strat.length + sheets.length; let extra = 0, phase = "";
  const show = () => { if(prog) prog.hidden = false; if(bar) bar.style.width = Math.round((done+extra)/Math.max(1,total)*100) + "%"; setStatus("#gateProgText", phase || (done < n ? `AI is reading the tracker: ${done} of ${n} blogs done` : "Saving the report")); };
  // 1. The live site: does each published page say what the sheet says it does?
  try{ const same = (a,b) => { const k = v => String(v||"").toLowerCase().replace(/&amp;/g,"&").replace(/[^a-z0-9]+/g,""), x = k(a), y = k(b); return !x || !y || x.includes(y.slice(0,60)) || y.includes(x.slice(0,60)); };
    const got = []; let next = 0, seen = 0; const worker = async () => { while(next < live.length){ const b = live.slice(next, next += 8); phase = `Opening the live pages: ${seen} of ${live.length}`; show();
        const d = await api.fn("qc",{step:"pages",urls:b.map(l=>l.url)}); (d.pages||[]).forEach((pg,i) => got.push({l:b[i],pg})); seen += b.length; extra += b.length; } };
    await Promise.all([worker(), worker()]);
    const dead = got.filter(o=>!o.pg.ok && (o.pg.status === 404 || o.pg.status === 410)), unread = got.filter(o=>!o.pg.ok && !dead.includes(o)), ok = got.filter(o=>o.pg.ok), L = [];
    const say = (o, col, sev, problem, fix) => L.push({sev,tab:o.l.t.name,where:`row ${o.l.x.n} · ${col}`,problem,fix,check:"B7",src:"rule",done:false,kind:"tracker",rows:[]});
    dead.forEach(o => say(o, o.l.t.c.head[o.l.t.c.iP], "Critical", `The published link does not open (HTTP ${o.pg.status}).`, "Paste the working link, or restore or redirect the page."));
    if(unread.length <= got.length*0.6) ok.forEach(o => { const c = o.l.t.c, x = o.l.x, mt = (x.r[c.iMT]||"").trim(), md = (x.r[c.iMD]||"").trim(), yes = i => i >= 0 && /^true$/i.test((x.r[i]||"").trim()) ? " The sheet marks this check TRUE." : "";
      if(o.pg.noindex) say(o, c.head[c.iP], "Critical", "The live page is set to noindex, so Google will not show it.", "Remove noindex on the page, unless it is meant to be hidden.");
      if(mt && o.pg.title && !same(mt, o.pg.title)) say(o, c.head[c.iMT], "Major", `The live page's title is “${o.pg.title.slice(0,110)}”. The sheet says “${mt.slice(0,110)}”.${yes(c.iTC)}`, "Put the sheet's meta title on the page, or correct the sheet.");
      if(md && o.pg.description && !same(md, o.pg.description)) say(o, c.head[c.iMD], "Major", `The live page's meta description starts “${o.pg.description.slice(0,90)}”. The sheet's starts “${md.slice(0,90)}”.${yes(c.iMC)}`, "Put the sheet's description on the page, or correct the sheet.");
      if(md && !o.pg.description) say(o, c.head[c.iMD], "Major", `The live page has no meta description.${yes(c.iMC)}`, "Add the description from the sheet to the page.");
      if(!o.pg.h1Count) say(o, c.head[c.iP], "Major", "The live page has no H1 heading.", "Make the blog title the H1.");
      const canon = String(o.pg.canonical||"").replace(/\/+$/,""), here = String(o.pg.finalUrl||o.pg.url).replace(/[?#].*$/,"").replace(/\/+$/,""); if(canon && canon !== here) say(o, c.head[c.iP], "Major", `The live page's canonical points to another address: ${canon.slice(0,110)}.`, "Point the canonical to the page itself."); });
    // Many of one kind is one problem with a list, not many cards.
    const by = {}; L.forEach(f => { const k = f.sev + "|" + f.where.split(" · ")[1] + "|" + f.problem.slice(0,22); (by[k] = by[k]||[]).push(f); });
    Object.values(by).forEach(g => { if(g.length <= 6){ F.push(...g); return; } const ns = g.map(f=>Number(f.where.match(/\d+/)[0])); F.push(...g.slice(0,3), Object.assign({}, g[3], {where:`${rowList(ns.slice(3))} · ${g[0].where.split(" · ")[1]}`, problem:`${g.length-3} more rows have the same kind of mismatch between the sheet and the live page.`, rows:ns.slice(3)})); });
    sh.pageNote = !got.length ? "" : unread.length > got.length*0.6 ? `The live pages could not be read (${unread[0].pg.note}), so the sheet was not compared with the site.` : `${ok.length} of ${got.length} live pages were opened and compared with the sheet.`;
  }catch(e){ sh.pageNote = "The live pages were not checked: " + e.message; }
  phase = "";
  try{ show(); let next = 0; const worker = async () => { while(next < batches.length){ const b = batches[next++]; let data = null, why = "";
        for(let t = 0; t < 2 && !data; t++){ try{ const d = await api.fn("qc", Object.assign({units:b.map(u=>({id:u.id,label:u.label,cells:u.cells}))}, base)); if(d && d.mode === "ai") data = d; else why = (d && d.aiError) || "no reply"; }catch(e){ why = e.message; if(/sign in|session|preview|not set/i.test(why)) break; } }
        if(!data){ missed += b.length; aiError = why; }
        else data.results.forEach(o => { const u = b.find(x=>x.id === Number(o.id)); if(u) (o.remarks||[]).forEach(m => A.push({sev:m.severity,tab:u.tab,n:u.n,label:m.where||"",problem:m.problem,fix:m.fix,check:m.check||"Q2",src:/^R/.test(m.check||"")?"rule":"ai"})); });
        done += b.length; show(); } };
    await Promise.all([worker(), worker(), worker()]);
  }catch(e){ missed = n; aiError = e.message; }
  if(missed >= n && n){ mode = "rules"; } else if(missed){ aiError = `The AI could not read ${missed} of ${n} rows (${aiError.slice(0,80)}). Run the QC again to retry.`; } else aiError = "";
  // Leave out what a rule already reported for that row, and say a repeated header problem once.
  const covers = (f,a) => f.src==="rule" && f.tab===a.tab && (f.rows||[]).includes(a.n), heads = {};
  A.forEach(a => { if(/url|slug|link/i.test(a.label+" "+a.problem.slice(0,60)) && F.some(f => covers(f,a) && (a.sev !== "Critical" || f.sev === "Critical"))) return;
    if(/header|column name/i.test(a.label)){ const k = a.tab+"|"+a.label.toLowerCase().replace(/[^a-z]/g,""); if(heads[k]) return; heads[k] = 1; F.push({sev:a.sev,tab:a.tab,where:a.label,problem:a.problem,fix:a.fix,check:a.check,src:a.src,done:false}); return; }
    F.push({sev:a.sev,tab:a.tab,where:`row ${a.n}${a.label?` · ${a.label}`:""}`,problem:a.problem,fix:a.fix,check:a.check,src:a.src,done:false}); });
  if(mode === "ai" && strat.length){ let next = 0, seen = 0, lost = 0;
    const stratText = strat.map(t=>(t.aoa||[]).slice(0,80).map(r=>r.join(" ")).join(" ")).join("\n").slice(0, 30000);
    const sbase = {step:"review",client:sh.client,name:sh.name,profile:clientFacts(sh.client),checks:customChecks("content_strategy", stratText),context:"",covered:"Spelling of common words and how the brand name is written.",
      plan:{type:"content_strategy",label:"Content strategy for one blog",what:"One item is one strategy tab: the blog title, keywords with search volumes, the content outline with its headings, SEO inputs and the word limit.",focus:["The outline answers the title and the primary keyword","Headings are in a sensible order with no repeats or gaps","Years, places and facts in the outline are right and consistent","Instructions to the writer are clear and do not contradict each other"]}};
    const worker = async () => { while(next < strat.length){ const b = strat.slice(next, next += 2); phase = `AI is reading the strategies: ${seen} of ${strat.length}`; show();
        try{ const d = await api.fn("qc", Object.assign({units:b.map((t,i)=>({id:i+1,label:t.name,text:t.aoa.map(r=>r.filter(Boolean).join(" | ")).filter(Boolean).join("\n").slice(0,11000)}))}, sbase));
          if(d.mode !== "ai") lost += b.length; else d.results.forEach(o => { const t = b[Number(o.id)-1]; if(t) (o.remarks||[]).filter(m=>m.severity !== "Minor").slice(0,3).forEach(m => F.push({sev:m.severity,tab:t.name,where:m.where||"",problem:m.problem,fix:m.fix,check:m.check||"Q4",src:"ai",done:false,kind:"strategy"})); });
        }catch(e){ lost += b.length; } seen += b.length; extra += b.length; } };
    await Promise.all([worker(), worker(), worker()]); phase = ""; show();
    if(lost) aiError = (aiError ? aiError + " " : "") + `The AI could not read ${lost} of ${strat.length} strategies.`; }
  if(sheets.length){ let next = 0, seen = 0, lost = 0;
    // A workbook holds different kinds of tab: a task tracker, a KPI grid, a content tracker. Unless the
    // person picked one kind for the whole file, every tab is judged by the checklist that fits that tab.
    sheets.forEach(u => { u.play = sh.playSet ? sh.play : guessPlay(u.text, u.tab); });
    const batches = []; Object.values(sheets.reduce((g,u) => { (g[u.play||"-"] = g[u.play||"-"] || []).push(u); return g; }, {}))
      .forEach(g => { for(let i = 0; i < g.length; i += 3) batches.push(g.slice(i, i + 3)); });
    const tbaseOf = (pb, txt) => ({step:"review",client:sh.client,name:sh.name,profile:clientFacts(sh.client),checks:customChecks(pb && pb.key, txt),context:"",
      covered:"Spelling of common words, how the brand name is written, and the shape of URLs.",
      plan:{type:(pb||{}).type || sheetType(sheets), label:(pb||{}).label || "One tab of a client spreadsheet",
        what:`${(pb||{}).what || ""} Each item here is one tab of the workbook, written out row by row with the columns separated by a vertical bar. The first lines are usually the column headings.`.trim(),
        focus:["Numbers, counts and dates are right and agree with each other and with the headings","Every recommendation is specific, safe to act on, and matches what its own row says","Brand, product, page and client names are correct","No placeholder, note to self or half-finished cell is left in","Column headings say what the column really holds","Nothing the tab is for is missing from it"]}});
    const worker = async () => { while(next < batches.length){ const b = batches[next++]; phase = `AI is reading the tabs: ${seen} of ${sheets.length}`; show();
        try{ const d = await api.fn("qc", Object.assign({units:b.map((u,i)=>({id:i+1,label:u.tab,text:u.text}))}, tbaseOf(PLAYBOOKS[b[0].play] && Object.assign({key:b[0].play}, PLAYBOOKS[b[0].play]), b.map(u=>u.text).join("\n").slice(0, 30000))));
          if(d.mode !== "ai"){ lost += b.length; if(d && d.aiError) aiError = d.aiError; }
          else d.results.forEach(o => { const u = b[Number(o.id)-1]; if(u) (o.remarks||[]).slice(0,6).forEach(m => F.push({sev:WEIGHT[m.severity]?m.severity:"Major",tab:u.tab,where:m.where||"",problem:m.problem,fix:m.fix,check:m.check||"Q2",src:/^R/.test(m.check||"")?"rule":"ai",done:false,kind:"other"})); });
        }catch(e){ lost += b.length; aiError = e.message; } seen += b.length; extra += b.length; } };
    await Promise.all([worker(), worker(), worker()]); phase = ""; show();
    if(lost < sheets.length) mode = "ai";
    if(lost) aiError = (aiError ? aiError + " " : "") + `The AI could not read ${lost} of the ${plural(sheets.length,"tab","tabs")}.`;
    else if(mode === "ai" && !n && !strat.length) aiError = ""; }
  sh.tabs.forEach(t => { if(t.kind !== "tracker" || !t.rows) return; const iQ = t.c.head.findIndex(h=>/seo qc|qc status|^status$|approval/i.test(h)); if(iQ < 0) return; const bad = new Set();
    F.forEach(f => { if(f.tab === t.name && f.sev !== "Minor") itemRows(f).forEach(n=>bad.add(n)); });
    const ns = t.rows.filter(x=>/good to go|approved|ready|done/i.test(x.r[iQ]||"") && bad.has(x.n)).map(x=>x.n); if(!ns.length) return;
    F.push({sev:"Major",tab:t.name,where:`${rowList(ns)} · ${t.c.head[iQ]}`,problem:`${plural(ns.length,"blog is","blogs are")} marked “${(t.rows.find(x=>x.n===ns[0]).r[iQ]||"").trim()}” in the sheet but ${ns.length===1?"has":"have"} a critical or major problem.`,fix:"Take the status back on these rows until they are fixed. The team's own check is passing work that is not ready.",check:"B8",src:"rule",done:false,kind:"tracker",rows:ns}); });
  const kwc = kwClashes(sh); sh.kwPairs = kwc.mine; F.push(...kwc.found, ...schemaProblems(sh), ...jumpProblems(sh), ...wordProblems(sh), ...mustProblems(sh), ...totalsProblems(sh), ...backlinkProblems(sh));
  if(!sh.sample && api.kind !== "demo"){ phase = "Opening the pages this file points at"; show();
    try{ F.push(...await pageProblems(sh, p => { phase = p; show(); })); }catch(e){}
    try{ F.push(...await backlinkLive(sh, p => { phase = p; show(); })); }catch(e){}
    try{ F.push(...await gscProblems(sh, p => { phase = p; show(); })); }catch(e){} phase = ""; }
  if(backlinkTables(sh).length) F = F.filter(f => !(f.src === "ai" && LinkCore.RULE_ONLY.has(f.check)));
  const rank = {Critical:0,Major:1,Minor:2}; F = sameAcrossTabs(F); F.sort((a,b)=>rank[a.sev]-rank[b.sev]);
  sh.findings = F; sh.mode = mode; sh.aiError = aiError; sh.questions = []; sh.brief = null; sh.approvals = {}; sh.qc = {}; S.reportFilter = "all"; S.allOpen = false;
  try{ const client = sh.client, name = sh.name || "Untitled workbook"; sh.name = name; const cid = await ensureClient(client);
    if((S.sources||{})[client]) { try{ await api.update("clients", cid, {sources:S.sources[client]}); }catch(e){} }
    const fails = {}; F.forEach(f => { fails[f.check] = (fails[f.check]||0)+1; });
    const total = n + sh.tabs.filter(t=>t.kind !== "tracker").length, spots = new Set(); F.forEach(f => findingTabs(f).forEach(t => spots.add(t + "|" + String(f.where||"").split(" · ")[0]))); const bad = spots.size, cleared = !bookOpen();
    const meta = runMeta(F.length), row = await api.insert("runs",{client_id:cid,name,run_date:today(),row_count:total,pass_count:Math.max(0,total-bad),fails:Object.assign({}, fails, meta),cleared,mode,results:bookState(),by_name:S.user.name});
    sh.runId = row.id; setTimeout(runAlert, 0); S.runs.push({id:row.id,client,name,date:today(),rows:total,pass:Math.max(0,total-bad),fails,kw:meta._kw||[],meta:metaOf(meta),cleared,mode,by:S.user.name,at:""});
  }catch(e){ toast("The report is ready but could not be saved: " + e.message); }
  goToReport(); render(); autoClient(); }
function bookReportHtml(){ const sh = S.sheet, items = reportItems(), d = decision(), bs = bookScore();
  const parts = ["tracker","strategy","ideas"].filter(k=>items.some(i=>i.part===k)).map(k=>[k,KIND_SAY[k]]);
  const read = ["tracker","strategy","ideas","other"].map(k=>{ const ts = sh.tabs.filter(t=>t.kind===k); return ts.length ? (k==="tracker" ? `${plural(ts.reduce((s,t)=>s+(t.count||0),0),"blog","blogs")} in the tracker` : `${ts.length} ${KIND_SAY[k].toLowerCase()}`) : ""; }).filter(Boolean).join(", ");
  const blogBook = sh.tabs.some(t=>t.kind==="tracker" || t.kind==="strategy");
  return reportBody({d, items, parts, clean:[bs.clean, bs.total, blogBook ? "blogs and tabs with no serious problem" : "tabs with no serious problem"], actions:actionsHtml(),
    line:blogBook ? `A workbook with ${plural(sh.tabs.length,"tab","tabs")}: ${read}.` : `A workbook of ${plural(sh.tabs.length,"tab","tabs")}, with no blog tracker in it. Each tab was read on its own.`,
    how:`${plural(sh.tabs.length,"tab","tabs")} read${blogBook?`: ${read}`:""}. ${sh.mode!=="ai"?"Fixed rules ran on every tab. The AI review did not run.":blogBook?"Fixed rules ran on every tab, and the AI read every tracker row and every strategy.":"Fixed rules ran on every tab, and the AI read each tab on its own."} ${esc(sh.pageNote||"")}`}); }
const bookAoa = () => [["Severity","Tab","Where","Problem","Do this","Check","Found by","Resolved"]].concat(S.sheet.findings.map(f=>[f.sev,f.tab,f.where,f.problem,f.fix,ckName(f.check),f.src==="rule"?"Rule":"AI review",f.done?"Yes":""]));
const bookCsv = () => bookAoa().map(r=>r.map(csvCell).join(",")).join("\r\n");
const bookSummary = () => { const sh = S.sheet; return [`${sh.name}, ${sh.client} (${fmtD(today())})`, `Decision: ${decision().label}. ${decision().headline}`, ""].concat(sh.findings.filter(f=>!f.done).map((f,i)=>`${i+1}. [${f.sev}] ${f.tab}${f.where?" · "+f.where:""}: ${f.problem}${f.fix?" Do this: "+f.fix:""}`)).join("\n"); };

/* ---------- feedback log: what the client said, what the team learnt ---------- */
// Kept per client, shown in the client's history and read by the AI on every later run.
// Stored as rows of the runs table with mode "feedback", so no database change is needed: name = the text, fails = {type, about}.
const FB_SAY = {client:"Client said",team:"Our note"};
const notesFor = c => (S.notes||[]).filter(n=>n.client===c).sort((a,b)=>(b.at||b.date).localeCompare(a.at||a.date));
// Everything the tool knows about a client: the notes written for it, plus the feedback log.
function brandFacts(c){ const b = brandOf(c), out = [];
  BRAND_FIELDS.forEach(f => { if(f.private) return; const v = String(b[f.k]||"").trim(); if(v) out.push(`${f.label}: ${v}`); });
  return out.length ? "What this brand is:\n" + out.join("\n") : ""; }
function briefFacts(c){ const t = String(brandOf(c).brief || "").trim();
  return t ? "The standard this client's work is held to. Check the file against it and say where the work falls short of it, not only where the format is wrong:\n" + t.slice(0, 4000) : ""; }
function clientFacts(c){ const fb = notesFor(c).slice(0,25).map(n=>`- ${n.date} · ${FB_SAY[n.type]||"Note"}${n.about?` (on ${n.about})`:""}: ${n.text}`);
  return [brandFacts(c), briefFacts(c), String((S.profiles||{})[c]||"").trim(), fb.length ? "Feedback on earlier work for this client. Check new work against it and flag anything that repeats a past complaint:\n" + fb.join("\n") : ""].filter(Boolean).join("\n\n").slice(0,2000); }
function feedbackHtml(c, about){ const ns = notesFor(c);
  return `<div class="card noprint" id="fbCard"><div class="stack" style="gap:4px"><h2>Feedback log for ${esc(c)}</h2><p class="small muted" style="max-width:75ch">Write down what the client said about a file, and what your own team learnt. It stays in this client's history, and the AI reads it on every later QC so the same complaint is caught before the client sees it again.</p></div>
    <form id="fbForm" class="stack" style="gap:8px" data-client="${esc(c)}" data-about="${esc(about||"")}">
      <div class="row" style="justify-content:flex-start;gap:14px"><label class="row" style="gap:6px"><input type="radio" name="fbType" value="client" checked> The client said this</label><label class="row" style="gap:6px"><input type="radio" name="fbType" value="team"> Our own note</label></div>
      <label class="vh" for="fbText">Feedback</label><textarea id="fbText" placeholder="Example: Client asked why three meta titles named the wrong city. They want every title checked against the page before it is sent." style="min-height:74px"></textarea>
      <div class="row" style="justify-content:flex-start"><button class="primary" type="submit">Save to history</button><span class="small muted" id="fbStatus" role="status">${about?`It will be saved against “${esc(about)}”.`:""}</span></div></form>
    ${ns.length ? `<div class="stack" style="gap:8px">${ns.map(n=>`<article class="finding"><p class="small"><span class="pill ${n.type==="client"?"warn":"neutral"}">${FB_SAY[n.type]||"Note"}</span> <span class="muted">${esc(fmtD(n.date))} · ${esc(n.by||"")}${n.about?` · on ${esc(n.about)}`:""}</span></p><p>${esc(n.text)}</p><p class="small"><button type="button" data-act="fbRemove" data-id="${esc(n.id)}">Remove</button></p></article>`).join("")}</div>` : `<p class="small muted">Nothing saved yet.</p>`}</div>`; }
async function saveFeedback(form){ const c = form.dataset.client, text = ($("#fbText").value||"").trim(), type = (form.querySelector("input[name=fbType]:checked")||{}).value || "client";
  if(text.length < 8){ setStatus("#fbStatus","Write the feedback first."); return; }
  try{ const cid = await ensureClient(c), fails = {type,about:form.dataset.about||""};
    const row = await api.insert("runs",{client_id:cid,name:text.slice(0,1500),run_date:today(),row_count:0,pass_count:0,fails,cleared:true,mode:"feedback",results:{kind:"feedback"},by_name:S.user.name});
    (S.notes = S.notes||[]).push({id:row.id,client:c,text:text.slice(0,1500),type,about:fails.about,date:today(),by:S.user.name,at:new Date().toISOString()}); render(); toast("Saved to this client's history.");
  }catch(e){ setStatus("#fbStatus","Could not save: " + e.message); } }

// Schema a client is asked to paste in has to parse and name what it describes. This is arithmetic, not
// an opinion: the tool reads the JSON itself rather than asking the AI whether it looks right.
const NEEDS = {Article:["headline","author","datePublished"], BlogPosting:["headline","author","datePublished"], NewsArticle:["headline","author","datePublished"],
  Product:["name","offers"], Organization:["name","url"], LocalBusiness:["name","address"], FAQPage:["mainEntity"], HowTo:["name","step"],
  BreadcrumbList:["itemListElement"], Event:["name","startDate","location"], Recipe:["name","recipeIngredient"], VideoObject:["name","uploadDate"], Review:["itemReviewed","reviewRating"]};
function schemaProblems(sh){ const blocks = [], F = [], had = new Set();
  const take = (v, where) => { const t = String(v == null ? "" : v); if(t.length < 25 || !/"@type"|'@type'|@type\s*:/.test(t)) return;
    const i = t.indexOf("{"), j = t.lastIndexOf("}"); if(i < 0 || j <= i) return;
    const body = t.slice(i, j + 1); if(had.has(body)) return; had.add(body); blocks.push({t: body, where}); };
  (sh.tabs||[]).forEach(t => (t.aoa||[]).slice(0,400).forEach((r, y) => (r||[]).forEach(c => take(c, `${t.name} · row ${y+1}`))));
  if(sh.src && sh.src.type === "table") (sh.src.body||[]).slice(0,400).forEach((r, y) => (r||[]).forEach(c => take(c, `row ${y+1}`)));
  (sh.rows||[]).slice(0,200).forEach(r => (r.cells||[]).forEach(c => take(c.v, r.label || `row ${r.id}`)));
  if(sh.content && sh.content.ok) String(sh.content.text).split(/<\/?script[^>]*>/i).forEach((part, k) => { if(/"@context"/.test(part)) take(part, `block ${k}`); });
  const say = (where, sev, problem, fix) => F.push({sev, tab:sh.name || "This file", where:String(where).slice(0,70), problem, fix, check:"X5", src:"rule", done:false, kind:"other", rows:[]});
  blocks.slice(0, 20).forEach(b => { let o = null;
    try{ o = JSON.parse(b.t); }catch(e){ say(b.where, "Critical", `This schema block is not valid JSON, so the page will show none of it: ${String(e.message).slice(0,90)}.`, "Paste it into a JSON validator, fix the comma or quote it names, and check it again."); return; }
    const list = Array.isArray(o) ? o : (Array.isArray(o["@graph"]) ? o["@graph"] : [o]);
    list.slice(0, 8).forEach(n => { if(!n || typeof n !== "object") return;
      const type = Array.isArray(n["@type"]) ? n["@type"][0] : n["@type"];
      if(!type){ say(b.where, "Critical", "This schema block does not say what it is: there is no @type.", "Add @type, such as Article, Product or FAQPage."); return; }
      if(!o["@context"] && !n["@context"]) say(b.where, "Major", `The ${type} block has no @context, so search engines will ignore it.`, 'Add "@context": "https://schema.org" at the top of the block.');
      const need = NEEDS[type]; if(!need) return;
      const missing = need.filter(k => n[k] == null || n[k] === "" || (Array.isArray(n[k]) && !n[k].length));
      if(missing.length) say(b.where, "Major", `The ${type} block is missing ${missing.join(", ")}, which Google asks for on this type.`, `Fill in ${missing.join(", ")}, or use a type that fits what the page actually is.`); }); });
  return F.slice(0, 10); }

/* ---------- the person's own Google connection ----------
   The team does not own most of the client properties they work on, so a service account would reach
   almost none of them. What reaches them is the person's own Google account. Each person connects once,
   their token is theirs alone, and the tool only ever sees the properties they can already open. */
const GSTATE = "performiq.google.state";
async function googleConnect(btn){ if(btn) btn.disabled = true;
  try{ const state = [...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,"0")).join("");
    sessionStorage.setItem(GSTATE, state);
    const d = await api.fn("qc", {step:"googleStart", state, origin:location.origin});
    location.href = d.url;
  }catch(e){ if(btn) btn.disabled = false; setStatus("#srcStatus", e.message); } }
// Google sends the person back to #google?code=... The code is one use and short lived; the exchange
// happens on the server, which is the only place the client secret exists.
async function googleReturn(q){ history.replaceState(null, "", location.pathname + "#history");
  const code = q.get("code"), state = q.get("state"), err = q.get("error");
  if(err){ S.error = err === "access_denied" ? "Google was not connected: the request was declined." : "Google said: " + err; render(); return; }
  const want = sessionStorage.getItem(GSTATE); sessionStorage.removeItem(GSTATE);
  if(!code || !state || state !== want){ S.error = "That Google reply did not match this browser. Try connecting again."; render(); return; }
  try{ const d = await api.fn("qc", {step:"googleFinish", code, origin:location.origin});
    await api.upsert("google_tokens", {user_id:S.user.id, refresh_token:d.refresh_token, email:d.email || ""});
    await loadGoogle(); toast(d.email ? `Google connected as ${d.email}.` : "Google connected.");
  }catch(e){ S.error = "Google could not be connected: " + e.message; }
  render(); }
// What this deployment sends to Google. When Google refuses a connection it names neither, so the
// two values are put in front of the person to compare with Google Cloud.
async function googleCheck(btn){ if(btn) btn.disabled = true;
  try{ S.gcfg = await api.fn("qc", {step:"googleConfig", origin:location.origin}); }
  catch(e){ S.gcfg = {error:e.message}; } render(); }
// Which paid keys this deployment holds. Names only: a source must not claim a key is missing when
// it is there, nor offer itself when it cannot work.
async function loadKeys(){ try{ const d = await api.fn("qc", {step:"keys"}); S.keys = d.set || []; }catch(e){ S.keys = null; } }
async function loadGoogle(){ try{ const rows = await api.list("google_tokens");
    S.google = (rows||[]).find(r => r.user_id === S.user.id) || null; }catch(e){ S.google = null; } }
async function googleForget(btn){ if(btn) btn.disabled = true;
  try{ await api.remove("google_tokens", {user_id:S.user.id}); S.google = null; toast("Google disconnected."); }
  catch(e){ setStatus("#srcStatus", e.message); } if(btn) btn.disabled = false; render(); }

/* ---------- outside data sources, one switch per client ----------
   Every source past the free ones costs money per call, and a call on the wrong client is money gone
   and nothing learnt. So each client carries its own set of switches, every paid one off until someone
   turns it on. A source is used only when it is on for that client AND the file holds something it can
   actually check: a figure, a ranking, a page. Nothing runs by itself. */
const SOURCES = [
  {k:"pages", name:"Open the client's live pages", free:true, what:"Fetches the pages a file names, on the client's own site, to compare what the sheet claims with what is live. No account and no cost.", on:true},
  {k:"dataforseo", name:"DataForSEO", free:false, what:"Checks a ranking or SERP claim against a live search. Paid per call.", env:["DATAFORSEO_LOGIN","DATAFORSEO_PASSWORD"]},
  {k:"ahrefs", name:"Ahrefs", free:false, what:"Checks Domain Rating and referring domains against Ahrefs itself. Needs a paid API plan.", env:["AHREFS_API_KEY"]},
  {k:"scrapecreators", name:"ScrapeCreators", free:false, what:"Checks a claim about a social post a report names \u2014 a Reddit thread, a YouTube video, an Instagram or LinkedIn post \u2014 against the platform itself.", env:["SCRAPECREATORS_API_KEY"], nocheck:true},
  {k:"gsc", name:"Search Console", free:false, what:"Checks the clicks, impressions, CTR and position in a report against Search Console itself.", google:true},
  {k:"ga4", name:"Google Analytics", free:false, what:"Checks the traffic numbers in a report against GA4 itself.", google:true, soon:true}];
const srcDefaults = () => { const o = {}; SOURCES.forEach(x => { o[x.k] = Boolean(x.on); }); return o; };
// Is this source allowed to spend a call on this client?
const srcOn = (client, key) => { const o = (S.sources||{})[client]; return o ? Boolean(o[key]) : Boolean((SOURCES.find(x=>x.k===key)||{}).on); };
// What a source can do right now, so a row never looks live when it is not and a click never
// silently fails. The reason stands on the row itself, not in a message after the fact.
function srcState(x, client){ const on = srcOn(client, x.k);
  if(x.soon) return {on:false, can:false, pill:"neutral", state:"Not built yet"};
  if(x.google && !S.google) return {on:false, can:false, pill:"warn", state:"Connect Google first"};
  if(x.google) return {on, can:true, pill: on ? "good" : "neutral", state: on ? "On" : "Off",
    note: `Reads as ${S.google.email || "your Google account"}.`};
  const want = x.env || [], miss = S.keys ? want.filter(k => S.keys.indexOf(k) < 0) : [];
  if(miss.length) return {on:false, can:false, pill:"warn", state: miss.length > 1 ? "Keys missing" : "Key missing",
    note: `${miss.join(" and ")} must be set in Vercel, then redeploy.`};
  const note = x.nocheck ? "The key is set, but no check uses it yet, so turning this on changes nothing today."
    : want.length && S.keys ? "Key is set." : "";
  return {on, can:true, pill: on ? "good" : "neutral", state: on ? "On" : "Off", note}; }
function sourcesCard(client, lead){ if(!client) return "";
  return `<div class="card"><div class="stack" style="gap:4px"><h2>Data sources for ${esc(client)}</h2>
    <p class="small muted" style="max-width:76ch">${lead}</p>
    <div class="stack" style="gap:0;margin-top:6px">${SOURCES.map(x => { const st = srcState(x, client);
      return `<label class="srcrow${st.can ? "" : " off"}">
        <input type="checkbox" class="switch" ${st.on ? "checked" : ""} ${st.can ? "" : "disabled"}
          data-act="srcToggle" data-id="${x.k}" data-client="${esc(client)}" aria-label="${esc(x.name)}">
        <span class="what"><span class="nm"><b>${esc(x.name)}</b>
          <span class="pill ${st.pill}">${esc(st.state)}</span></span>
        <span class="small muted">${esc(x.what)}</span>
        ${st.note ? `<span class="small muted">${esc(st.note)}</span>` : ""}</span></label>`; }).join("")}</div>
    <span class="small" id="srcStatus" role="status" style="color:var(--crit)"></span></div></div>`; }
async function setSource(client, key, on){ if(!client) return;
  const o = Object.assign(srcDefaults(), (S.sources||{})[client] || {}); o[key] = on;
  S.sources[client] = o; render();
  const id = S.clientIds[client];
  if(!id) return;                      // a new client: finishRun saves this once the client exists
  try{ await api.update("clients", id, {sources:o}); }
  catch(e){ S.sources[client] = Object.assign({}, o, {[key]: !on}); render();
    setStatus("#srcStatus", /column|schema|sources/i.test(e.message)
      ? "This workspace has not been set up for sources yet. In Supabase, run: alter table public.clients add column if not exists sources jsonb;"
      : "Could not save: " + e.message); } }

/* ---------- words this client does not use ----------
   Two of the things clients actually complain about are a word they have banned turning up in their
   own deliverable, and a rival named inside it. Both are written down once on the client and found
   by reading, so no AI judgement and no outside call is involved. A competitor analysis names rivals
   on purpose, so that deliverable is left alone. */
const wordList = t => String(t || "").split(/[,\n;]+/).map(x => x.trim()).filter(x => x.length >= 3).slice(0, 40);
const RIVAL_OK = /competitor|competition|rival|benchmark|share of voice|sov\b/i;
// A whole word, not a fragment: "Tata" must not fire on "Tatacliq", and the match keeps its own case
// out of it. Anything the person wrote that regex would choke on is escaped.
const wordRe = w => new RegExp("(^|[^\\p{L}\\p{N}])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+") + "($|[^\\p{L}\\p{N}])", "iu");
function wordProblems(sh){ const b = brandOf(sh.client), banned = wordList(b.banned), rivals = wordList(b.rivals);
  if(!banned.length && !rivals.length) return [];
  const F = [], seen = new Set();
  const look = (rows, where, allowRivals) => { const list = banned.map(w => ({w, kind:"banned"}))
      .concat(allowRivals ? [] : rivals.map(w => ({w, kind:"rival"})));
    if(!list.length) return;
    rows.slice(0, 400).forEach(r => (r || []).forEach(cell => {
      const text = String(cell == null ? "" : cell).trim();
      if(text.length < 3 || text.length > 1200) return;
      list.forEach(({w, kind}) => { if(F.length >= 24) return;
        if(!wordRe(w).test(text)) return;
        const k = kind + "|" + w.toLowerCase() + "|" + where; if(seen.has(k)) return; seen.add(k);
        const quote = text.length > 140 ? text.slice(0, 140) + "…" : text;
        F.push(kind === "banned"
          ? {sev:"Major", tab:where, where:`“${w}”`, check:"X8", src:"rule", done:false, kind:"other", rows:[],
             problem:`This client has asked that “${w}” is never used, and it is in this file: “${quote}”`,
             fix:`Take the word out and say the same thing another way. If the client has lifted the ban, take it off the words-never-to-use list on their page so nobody keeps catching it.`}
          : {sev:"Verify", tab:where, where:`“${w}”`, check:"X9", src:"rule", done:false, kind:"other", rows:[],
             problem:`${w} is listed as a competitor of this client, and is named in this file: “${quote}”`,
             fix:`Check this is deliberate. Naming a rival is right in a competitor analysis and usually wrong in anything the client publishes. If it belongs, say so in the file so the next reader does not stop on it.`});
      }); })); };
  (sh.tabs || []).forEach(t => { if(!t.aoa) return;
    look(t.aoa, t.name, RIVAL_OK.test(String(t.name || "") + " " + String(sh.name || ""))); });
  if(sh.src && sh.src.type === "table")
    look([sh.src.head || []].concat(sh.src.body || []), sh.name || "This file", RIVAL_OK.test(String(sh.name || "")));
  else if(sh.src && sh.src.body && !sh.tabs)
    look([[String(sh.src.body)]], sh.name || "This file", RIVAL_OK.test(String(sh.name || "")));
  return F; }

/* ---------- the standard this client's work is held to ----------
   Until now the tool checked the shape of a deliverable: the fields present, the pages reachable,
   the figures honest. It could not say whether the work was what this client was promised, because
   nothing told it what that was. Two things do. A list of what every deliverable must contain, read
   literally, and the standard in the team's own words, which the AI reads on every check. */
const mustList = t => String(t || "").split(/[\n;]+/).map(x => x.trim().replace(/^[-*•\d.)\s]+/, "").trim())
  .filter(x => x.length >= 3 && x.length <= 80).slice(0, 20);
// Every word of the file, once, so a required section is found wherever it sits.
function sheetText(sh){ const out = [];
  (sh.tabs || []).forEach(t => { if(t.aoa) t.aoa.slice(0, 400).forEach(r => (r || []).forEach(c => {
    const v = String(c == null ? "" : c).trim(); if(v) out.push(v); })); });
  if(sh.src){ if(sh.src.type === "table"){ [].concat(sh.src.head || [], ...(sh.src.body || [])).forEach(c => {
      const v = String(c == null ? "" : c).trim(); if(v) out.push(v); }); }
    else if(sh.src.body) out.push(String(sh.src.body)); }
  (sh.rows || []).slice(0, 400).forEach(r => (r.cells || []).forEach(c => {
    const v = String(c == null ? "" : c).trim(); if(v) out.push(v); }));
  return out.join("\n").slice(0, 400000); }
// Totals that do not add up. Rows labelled Total, Subtotal or Grand total are summed again from the rows above them,
// column by column, by code rather than by the AI, so a total far from its rows is caught however long the sheet is.
const TOTAL_ROW = /^(grand\s+total|sub\s*-?total|total|sum|overall|net\s+total)\b/i;
const NOT_SUMMED = /%|rate|ctr|position|\bpos\b|avg|average|mean|rank|score|\bda\b|\bdr\b|\bkd\b|difficulty|year|date|month|week|\bid\b|^no\.?$|s\.?\s?no|^sr|^#|phone|pin ?code|zip|price per|cpc|per\b/i;
function cellNum(v){ const t = String(v==null?"":v).trim(); if(!t || /\n/.test(t) || /%$/.test(t)) return null;
  const m = t.replace(/^[^\d\-(]*?(?=[\d\-(])/,"").replace(/[\s,]/g,"").match(/^\(?(-?\d+(?:\.\d+)?)\)?([kKmM])?$/); if(!m) return null;
  let n = Number(m[1]); if(/^\(/.test(t)) n = -n; if(m[2]) n *= /k/i.test(m[2]) ? 1e3 : 1e6; return Number.isFinite(n) ? n : null; }
const fmtNum = n => Number(n).toLocaleString("en-US",{maximumFractionDigits:2});
function totalsIn(head, body, tab, rowOf){ const F = [], label = r => r.slice(0,3).map(c=>String(c||"").trim()).find(c => c && cellNum(c) == null) || "";
  const isTot = body.map(r => TOTAL_ROW.test(label(r)));
  if(!isTot.some(Boolean)) return F;
  head.forEach((h, c) => { if(NOT_SUMMED.test(h)) return;
    const vals = body.map(r => cellNum(r[c])); if(vals.filter((v,i)=>v!=null && !isTot[i]).length < 2) return;
    let from = 0;
    body.forEach((r, i) => { if(!isTot[i]) return; const grand = /^grand/i.test(label(r)), reported = vals[i];
      const start = grand ? 0 : from, rows = []; for(let j = start; j < i; j++) if(!isTot[j] && vals[j] != null) rows.push(vals[j]);
      if(!grand) from = i + 1;
      if(reported == null || rows.length < 2) return;
      const sum = rows.reduce((a,b)=>a+b,0), diff = reported - sum;
      if(Math.abs(diff) <= Math.max(0.5, Math.abs(sum)*0.005)) return;
      F.push({sev:"Major", tab, where:`${rowOf(i)} · ${h || "column " + (c+1)}`, check:"X11", src:"rule", done:false, kind:"other", rows:[],
        problem:`The “${label(r)}” row says ${h ? h + " is " : ""}${fmtNum(reported)}, but the ${rows.length} rows it covers add up to ${fmtNum(sum)}. It is ${diff > 0 ? "over" : "short"} by ${fmtNum(Math.abs(diff))}.`,
        fix:`Recalculate this total from the rows above it (a SUM formula that covers every row), or fix the row that is wrong.`}); }); });
  return F.slice(0, 12); }
function totalsProblems(sh){ try{
  if(sh.kind === "book") return (sh.tabs||[]).flatMap(t => { const aoa = t.aoa || [], filled = r => r.filter(c=>String(c||"").trim()).length, top = aoa.slice(0,8), most = Math.max(0, ...top.map(filled));
    const hi = Math.max(0, top.findIndex(r => filled(r) >= Math.max(2, most*0.6)));
    return totalsIn(aoa[hi] || [], aoa.slice(hi+1), t.name, i => `row ${hi + i + 2}`); });
  const src = sh.src; if(!src || src.type !== "table") return [];
  return totalsIn(src.head || [], src.body || [], sh.name || "This file", i => `Row ${i + 2}`);
}catch(e){ return []; } }
// Backlinks QC (LinkCore): every backlink table in the file, from a workbook's tabs or a single sheet.
function backlinkTables(sh){ if(!window.LinkCore) return []; const out = [];
  (sh.tabs||[]).forEach(t => { if(t.aoa && LinkCore.isBacklinkSheet(t.aoa)) out.push({name:t.name, aoa:t.aoa, firstRow:null}); });
  if(sh.src && sh.src.type === "table" && sh.src.head){ const aoa = [sh.src.head].concat(sh.src.body||[]); if(LinkCore.isBacklinkSheet(aoa)) out.push({name:sh.name || "This sheet", aoa, firstRow:null}); }
  return out; }
const linkFinding = (tab, f) => ({sev:f.sev, tab, where:f.where, problem:f.problem, fix:f.fix, check:f.check, src:"rule", done:false, kind:"other", rows:f.rows||[]});
function backlinkProblems(sh){ try{ const b = brandOf(sh.client);
  return backlinkTables(sh).flatMap(t => LinkCore.sheetChecks({aoa:t.aoa, firstRow:t.firstRow, brand:sh.client, site:b.site||"", today:today(),
    colourOf: x => { const f = FILLS.get(rowKey(x.r)); const i = LinkCore.findTable(t.aoa).c.status; return f && i >= 0 ? f[i] || "" : ""; }}).findings.map(f => linkFinding(t.name, f))); }
  catch(e){ return []; } }
// The live side: each backlink page is opened to see if the link is still there, where, and to which page.
const LIVE_LINKS_MAX = 80;
async function backlinkLive(sh, onPhase){ const tables = backlinkTables(sh); if(!tables.length) return [];
  const site = brandOf(sh.client).site || "", F = [];
  // A Google Sheet read as CSV has no colours: fetch the Excel copy once, so the colour check can run.
  if(sh.link && !tables.some(t => t.aoa.some(r => FILLS.has(rowKey(r))))){ try{ const x = await api.fn("fetch-sheet",{url:sh.link,format:"xlsx"}), bin = atob(x.base64), bytes = new Uint8Array(bin.length); for(let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const wb = XLSX.read(bytes,{type:"array",cellStyles:true}); wb.SheetNames.forEach(n => wsAoa(wb.Sheets[n], ""));
      tables.forEach(t => { const tb = LinkCore.findTable(t.aoa); if(!tb || tb.c.status < 0) return; const rows = LinkCore.rowsOf(t.aoa, tb, t.firstRow);
        F.push(...LinkCore.colourChecks(rows, tb, x => { const f = FILLS.get(rowKey(x.r)); return f ? f[tb.c.status] || "" : ""; }).map(f => linkFinding(t.name, f))); }); }catch(e){ /* colours stay unchecked */ } }
  for(const t of tables){ const tb = LinkCore.findTable(t.aoa), rows = LinkCore.rowsOf(t.aoa, tb, t.firstRow).filter(x => LinkCore.urlIn((x.r[tb.c.page]||"")));
    const todo = rows.slice(0, LIVE_LINKS_MAX), facts = []; let next = 0;
    const worker = async () => { while(next < todo.length){ const b = todo.slice(next, next += 8); if(onPhase) onPhase(`Opening the backlink pages: ${facts.length} of ${todo.length}`);
        const d = await api.fn("qc",{step:"backlinks", site, links:b.map(x => ({page:LinkCore.urlIn(x.r[tb.c.page]||""), target:tb.c.target >= 0 ? LinkCore.urlIn(x.r[tb.c.target]||"") : ""}))});
        (d.links||[]).forEach((f,k) => facts.push(Object.assign({n:b[k].n, row:b[k].r}, f))); } };
    try{ await Promise.all([worker(), worker()]); }catch(e){ F.push({sev:"Verify", tab:t.name, where:"Backlink pages", problem:`The backlink pages could not all be opened (${e.message}), so live status, placement and target were not checked.`, fix:"Run the QC again, or check the links by hand.", check:"K6", src:"rule", done:false, kind:"other", rows:[]}); }
    F.push(...LinkCore.liveChecks(facts, tb, sh.client).map(f => linkFinding(t.name, f)));
    if(rows.length > todo.length) F.push({sev:"Verify", tab:t.name, where:"Backlink pages", problem:`Only the first ${todo.length} of ${rows.length} backlink pages were opened.`, fix:"Split the sheet, or check the rest by hand.", check:"K6", src:"rule", done:false, kind:"other", rows:[]});
    // A target page that is itself broken loses every link pointing to it.
    if(tb.c.target >= 0 && !srcOn(sh.client, "pages")){ const targets = [...new Set(rows.map(x => LinkCore.urlIn(x.r[tb.c.target]||"")).filter(Boolean))].slice(0, 24);
      for(let i = 0; i < targets.length; i += 8){ try{ const d = await api.fn("qc",{step:"pages", urls:targets.slice(i, i+8)});
        (d.pages||[]).forEach((pg,k) => { if(pg.ok || !(pg.status === 404 || pg.status === 410)) return; const u = targets[i+k], ns = rows.filter(x => LinkCore.urlIn(x.r[tb.c.target]||"") === u).map(x => x.n);
          F.push({sev:"Critical", tab:t.name, where:`${ns.length === 1 ? "row "+ns[0] : "rows "+ns.slice(0,8).join(", ")} · ${tb.head[tb.c.target]}`, problem:`The target page does not open (HTTP ${pg.status}): ${u.slice(0,90)}. Every link pointing to it is wasted.`, fix:"Restore or redirect the client page, or point the links to a live page.", check:"K5", src:"rule", done:false, kind:"other", rows:ns}); }); }catch(e){} } } }
  return F; }
function mustProblems(sh){ const items = mustList(brandOf(sh.client).must); if(!items.length) return [];
  const text = sheetText(sh); if(!text) return [];
  return items.filter(w => !wordRe(w).test(text)).slice(0, 12).map(w => ({
    sev:"Major", tab:sh.name || "This file", where:`“${w}”`, check:"X10", src:"rule", done:false, kind:"other", rows:[],
    problem:`This client's standard says every deliverable has “${w}”. It is not anywhere in this file.`,
    fix:`Add it, or if it does not belong in this kind of deliverable, take it off the must-contain list on the client's page so it stops being asked for.`})); }

/* ---------- a number that cannot have moved that far ----------
   The tool cannot open Ahrefs or Search Console, so it cannot say whether a figure was pulled right.
   What it can say is that a figure contradicts the one beside it. A KPI sheet carries its own history
   in its columns, so a jump no real metric makes is visible without any outside access at all. */
const numOf = v => { let t = String(v == null ? "" : v).trim(); if(!t) return null;
  const sl = t.match(/^([\d,]+)\s*\/\s*[\d,]+$/); if(sl) t = sl[1];           // 69/930 is 69
  const pc = /%\s*$/.test(t); t = t.replace(/[,\s%\u20b9$]/g, "");
  if(!/^-?\d+(\.\d+)?$/.test(t)) return null; const n = Number(t);
  return isFinite(n) ? {n, pc} : null; };
// How far each kind of figure can really move between one period and the next.
const JUMPS = [
  [/domain rating|^\s*dr\b|domain authority|^\s*da\b|page authority/i, (a,b) => Math.abs(b-a) > 5,
    (a,b) => `moved from ${a} to ${b}`, "Domain Rating and Domain Authority move a point or two at a time. A jump this size is almost always the wrong row, the wrong tool or a typo."],
  [/referring domain|backlink|linking domain/i, (a,b) => a >= 50 && Math.abs(b-a) / a > 0.3,
    (a,b) => `moved from ${a} to ${b}`, "Referring domains do not change by a third in one period unless something happened that the report should say."],
  [/avg\.? ?position|average position|^\s*position/i, (a,b) => a >= 1 && b >= 1 && Math.abs(b-a) > 15,
    (a,b) => `moved from ${a} to ${b}`, "An average position across a whole site does not move this far in one period. Check the date range and whether the same query set was used."],
  [/ctr/i, (a,b) => a > 0 && (b / a > 3 || b / a < 0.34),
    (a,b) => `moved from ${a} to ${b}`, "A site's CTR does not treble or fall by two thirds in one period. Check that clicks and impressions came from the same pull."],
  [/click|impression|traffic|user|session|keyword|rank/i, (a,b) => Math.max(a,b) >= 50 && a > 0 && (b / a > 5 || b / a < 0.2),
    (a,b) => `moved from ${a} to ${b}`, "A change this size in one period is either a real event the report should explain, or the wrong date range."]];
function jumpProblems(sh){ const F = [], seen = new Set();
  const look = (rows, where) => rows.slice(0, 200).forEach(r => {
    const cells = (r||[]).map(c => String(c == null ? "" : c).trim());
    const label = cells.find(Boolean) || ""; if(label.length < 3 || label.length > 70) return;
    const rule = JUMPS.find(j => j[0].test(label)); if(!rule) return;
    const vals = []; cells.slice(cells.indexOf(label) + 1).forEach(c => { const v = numOf(c); if(v) vals.push(v.n); });
    if(vals.length < 3) return;                       // two numbers could be anything; three make a trend
    for(let i = 1; i < vals.length; i++){ const a = vals[i-1], b = vals[i];
      if(!rule[1](a, b)) continue; const k = label.toLowerCase() + "|" + a + "|" + b; if(seen.has(k)) return; seen.add(k);
      F.push({sev:"Major", tab:where, where:label.slice(0,60), check:"X6", src:"rule", done:false, kind:"other", rows:[],
        problem:`\u201c${label.slice(0,50)}\u201d ${rule[2](a, b)} between two periods in this sheet.`,
        fix:`${rule[3]} The tool cannot open the tool this came from, so check it there yourself before this goes out.`});
      return; } });
  (sh.tabs||[]).forEach(t => look(t.aoa||[], t.name));
  if(sh.src && sh.src.type === "table") look(sh.src.body||[], sh.name || "This file");
  return F.slice(0, 8); }

/* ---------- the report's own numbers, against Search Console ----------
   A KPI or performance report states what the client earned last period. Nobody re-checks those
   figures once they are typed, and a wrong date range or a stale pull reads exactly like a good
   month. The person's own Google account can open the property, so the tool reads the real numbers
   for the same days and compares them. It runs only when it can read an unmistakable period out of
   the sheet: a guessed period would be worse than no check at all. */
const MON = {jan:1,january:1,feb:2,february:2,mar:3,march:3,apr:4,april:4,may:5,jun:6,june:6,jul:7,july:7,
  aug:8,august:8,sep:9,sept:9,september:9,oct:10,october:10,nov:11,november:11,dec:12,december:12};
const pad2 = n => String(n).padStart(2,"0");
const isoD = (y,m,d) => y+"-"+pad2(m)+"-"+pad2(d);
const monthEnd = (y,m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const yr4 = y => { const n = Number(y); return n < 100 ? 2000 + n : n; };
const okDate = (y,m,d) => m >= 1 && m <= 12 && d >= 1 && d <= monthEnd(y,m) && y >= 2015 && y <= 2100;
// One day, in the shapes a report actually writes them. Day first, as the team writes them, unless
// only the other reading can be a real date.
function oneDay(t, fy){ const s = String(t == null ? "" : t).trim().replace(/(\d)(st|nd|rd|th)\b/gi, "$1");
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if(m) return okDate(+m[1], +m[2], +m[3]) ? {y:+m[1], m:+m[2], d:+m[3]} : null;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if(m){ const y = yr4(m[3]), a = +m[1], b = +m[2];
    if(b > 12 && a <= 12) return okDate(y, a, b) ? {y, m:a, d:b} : null;   // only month-first can be real
    return okDate(y, b, a) ? {y, m:b, d:a} : null; }
  m = s.match(/^(\d{1,2})\s+([a-z]+),?\s*(\d{2,4})?$/i);
  if(m && MON[m[2].toLowerCase()]){ const y = m[3] ? yr4(m[3]) : fy, mo = MON[m[2].toLowerCase()];
    return y && okDate(y, mo, +m[1]) ? {y, m:mo, d:+m[1]} : null; }
  m = s.match(/^([a-z]+)\s+(\d{1,2}),?\s*(\d{2,4})?$/i);
  if(m && MON[m[1].toLowerCase()]){ const y = m[3] ? yr4(m[3]) : fy, mo = MON[m[1].toLowerCase()];
    return y && okDate(y, mo, +m[2]) ? {y, m:mo, d:+m[2]} : null; }
  return null; }
// A span of days: a whole named month, or two dates with a separator that cannot be part of a date.
function periodOf(t){ const s = String(t == null ? "" : t).trim(); if(s.length < 5 || s.length > 60) return null;
  let m = s.match(/^([a-z]{3,9})[\s\-'’/]+(\d{2,4})$/i);
  if(m && MON[m[1].toLowerCase()]){ const y = yr4(m[2]), mo = MON[m[1].toLowerCase()];
    if(okDate(y, mo, 1)) return {start:isoD(y,mo,1), end:isoD(y,mo,monthEnd(y,mo)), label:s}; }
  const parts = s.split(/\s+(?:to|through|till|until|vs)\s+|\s+[-–—]\s+|\s*[–—]\s*/i);
  if(parts.length !== 2) return null;
  const b = oneDay(parts[1]); if(!b) return null;
  let a = oneDay(parts[0], b.y);
  if(!a){ const n = parts[0].trim().match(/^(\d{1,2})$/);                  // "1 - 30 Sep 2026"
    if(n && okDate(b.y, b.m, +n[1])) a = {y:b.y, m:b.m, d:+n[1]}; }
  if(!a) return null;
  const A = isoD(a.y,a.m,a.d), B = isoD(b.y,b.m,b.d);
  return A <= B ? {start:A, end:B, label:s} : null; }
const METRICS = [[/impression/i,"impressions"], [/\bctr\b|click.?through/i,"ctr"],
  [/avg\.? ?position|average position|\bposition\b/i,"position"], [/click/i,"clicks"]];
const metricOf = lab => { const hit = METRICS.find(m => m[0].test(lab)); return hit ? hit[1] : ""; };
const scopeOf = lab => /non[\s-]?brand/i.test(lab) ? "nonBranded" : /brand/i.test(lab) ? "branded" : "overall";
const MET_NAME = {clicks:"Clicks", impressions:"Impressions", ctr:"CTR", position:"Average position"};
// Every figure in the file that Search Console could settle, with the days it claims to cover.
function gscClaims(sh){ const out = [];
  const txt = r => (r||[]).map(c => String(c == null ? "" : c).trim());
  const look = (aoa, tab) => { if(!aoa || !aoa.length) return;
    let hr = -1, cols = [];
    for(let y = 0; y < Math.min(12, aoa.length); y++){ const got = [];
      txt(aoa[y]).forEach((c, i) => { const p = periodOf(c); if(p) got.push({i, p}); });
      if(got.length >= 2){ hr = y; cols = got; break; } }                   // periods across the columns
    if(hr >= 0){ aoa.slice(hr + 1, hr + 80).forEach(r => { const cells = txt(r);
        const lab = cells.find(Boolean) || ""; if(lab.length < 3 || lab.length > 60) return;
        const met = metricOf(lab); if(!met) return;
        cols.forEach(c => { const v = numOf(cells[c.i]); if(!v) return;
          out.push(Object.assign({}, c.p, {metric:met, scope:scopeOf(lab), value:v.n, pc:v.pc, tab, row:lab.slice(0,50)})); }); });
      return; }
    let one = null;                                                          // one period for the whole tab
    for(let y = 0; y < Math.min(20, aoa.length) && !one; y++) txt(aoa[y]).forEach(c => {
      if(one) return; const p = periodOf(c) || periodOf(String(c).replace(/^[^:]*:\s*/, "")); if(p) one = p; });
    if(!one) return;
    aoa.slice(0, 80).forEach(r => { const cells = txt(r), lab = cells.find(Boolean) || "";
      if(lab.length < 3 || lab.length > 60) return; const met = metricOf(lab); if(!met) return;
      const v = cells.slice(cells.indexOf(lab) + 1).map(numOf).find(Boolean); if(!v) return;
      out.push(Object.assign({}, one, {metric:met, scope:scopeOf(lab), value:v.n, pc:v.pc, tab, row:lab.slice(0,50)})); }); };
  (sh.tabs||[]).forEach(t => look(t.aoa, t.name));
  if(sh.src && sh.src.type === "table") look([sh.src.head||[]].concat(sh.src.body||[]), sh.name || "This file");
  return out.slice(0, 400); }
// Which of the person's properties covers this client's site. sc-domain first: it covers every subdomain.
function gscSite(sites, host){ const want = String(host||"").replace(/^www\./, ""); if(!want) return "";
  const score = s => { const u = String(s.url||""); if(u === "sc-domain:" + want) return 5;
    const h = hostOf(u); if(!h) return 0;
    return h === want ? 4 : h.endsWith("." + want) ? 2 : want.endsWith("." + h) ? 1 : 0; };
  const best = (sites||[]).map(s => ({s, n:score(s)})).filter(x => x.n > 0).sort((a,b) => b.n - a.n)[0];
  return best ? best.s.url : ""; }
// How far a figure may sit from the real one before it is worth saying. Search Console's own last
// days still move, and a pull taken a day apart differs a little; past this, something is wrong.
const gscOff = (met, real, said) => met === "ctr" ? Math.abs(said - real) > 0.003
  : met === "position" ? Math.abs(said - real) > 1
  : Math.abs(said - real) > Math.max(met === "impressions" ? 50 : 10, real * 0.05);
const gscShow = (met, v) => met === "ctr" ? (v * 100).toFixed(2) + "%" : met === "position" ? v.toFixed(1) : Math.round(v).toLocaleString();
const daysAgo = n => { const d = new Date(Date.now() - n * 864e5);
  return isoD(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };
// How a period is named in the report: the sheet's own words when it has them.
const periodLabel = c => c.label && c.label !== c.start ? c.label : c.start + " to " + c.end;
async function gscProblems(sh, onPhase){ if(!srcOn(sh.client, "gsc")) return [];
  const F = [], say = (sev, where, problem, fix) => F.push({sev, tab:sh.name || "This file",
    where:String(where).slice(0,70), problem, fix, check:"X7", src:"rule", done:false, kind:"other", rows:[]});
  const claims = gscClaims(sh);
  // The two halves have to add up to the whole. That is their own arithmetic: no outside data needed.
  const key = c => c.tab + "|" + c.start + "|" + c.end + "|" + c.metric, by = {};
  claims.forEach(c => { (by[key(c)] = by[key(c)] || {})[c.scope] = c; });
  Object.values(by).forEach(g => { const o = g.overall, b = g.branded, n = g.nonBranded;
    if(!o || !b || !n || o.metric === "ctr" || o.metric === "position" || o.value < 100) return;
    const sum = b.value + n.value; if(Math.abs(sum - o.value) <= Math.max(2, o.value * 0.01)) return;
    say("Major", o.row, `${MET_NAME[o.metric]} for ${periodLabel(o)}: branded (${Math.round(b.value).toLocaleString()}) plus non-branded (${Math.round(n.value).toLocaleString()}) comes to ${Math.round(sum).toLocaleString()}, but the sheet's own total says ${Math.round(o.value).toLocaleString()}.`,
      "The two halves of one pull must add up to the whole. One of the three was pulled over different days, with a different filter, or typed wrong. Re-pull all three together."); });
  const terms = brandTerms(sh.client);
  const real = claims.filter(c => (c.scope === "overall" || terms.length) && c.end <= daysAgo(3) && c.start >= daysAgo(480));
  if(!real.length) return F;
  if(!S.google || !S.google.refresh_token){
    say("Verify", "Search Console", "This file states clicks, impressions, CTR or position, and Search Console is switched on for this client, but no Google account is connected here.",
      "Connect your Google account on the Clients page and run this again. The tool will then read the real figures for the same days and compare every one of them.");
    return F; }
  if(onPhase) onPhase("Reading the real figures from Search Console");
  let sites = [];
  try{ const d = await api.fn("qc", {step:"googleSites", refresh_token:S.google.refresh_token}); sites = d.sites || []; }
  catch(e){ say("Verify", "Search Console", "Search Console could not be read: " + e.message,
      "The figures in this file were not checked against it. Try again, or reconnect your Google account on the Clients page."); return F; }
  const host = clientSite(sh), site = gscSite(sites, host);
  if(!site){ say("Verify", "Search Console", host
      ? `Your Google account cannot open a Search Console property for ${host}, so the figures in this file were not checked.`
      : "The tool could not work out which website this file is about, so its figures were not checked against Search Console.",
      host ? `Ask the client's owner to add you to ${host} in Search Console, or whoever does have access can run this QC instead.`
           : "Put the client's website in the client profile on the Clients page, then run this again."); return F; }
  // One call per period, newest first, and only a few: each one costs a call on someone's account.
  const spans = []; real.forEach(c => { const k = c.start + "|" + c.end;
    if(!spans.some(s => s.k === k)) spans.push({k, start:c.start, end:c.end, label:c.label}); });
  spans.sort((a,b) => b.end.localeCompare(a.end));
  for(const sp of spans.slice(0, 3)){
    if(onPhase) onPhase(`Search Console: ${sp.start} to ${sp.end}`);
    let got = null;
    try{ got = await api.fn("qc", {step:"googleStats", refresh_token:S.google.refresh_token, site, start:sp.start, end:sp.end, brand:terms}); }
    catch(e){ say("Verify", "Search Console", `Search Console would not give the figures for ${sp.start} to ${sp.end}: ${e.message}`,
        "Those figures in this file were not checked. If the property is right, try again in a minute."); continue; }
    const o = (got||{}).overall; if(!o) continue;
    const seen = new Set();
    real.filter(c => c.start === sp.start && c.end === sp.end).forEach(c => {
      let v = c.value; if(c.metric === "ctr" && (c.pc || v > 1)) v = v / 100;
      const half = got[c.scope]; if(!half) return;         // branded and non-branded come back only when terms were sent
      const r = half[c.metric]; if(r == null || (c.metric === "position" && !r)) return;
      if(!gscOff(c.metric, r, v)) return;
      const k = c.tab + "|" + c.scope + "|" + c.metric + "|" + c.value; if(seen.has(k)) return; seen.add(k);
      const far = c.metric === "position" ? Math.abs(v - r) > 5 : r > 0 && Math.abs(v - r) / r > (c.metric === "ctr" ? 1 : 0.25);
      say(far ? "Major" : "Verify", `${c.tab} · ${c.row}`,
        `This sheet says ${MET_NAME[c.metric]}${c.scope === "overall" ? "" : c.scope === "branded" ? " (branded)" : " (non-branded)"} was ${gscShow(c.metric, v)} for ${sp.label || sp.start + " to " + sp.end}. Search Console says ${gscShow(c.metric, r)} for the same days on ${site.replace(/^sc-domain:/, "")}${c.scope === "overall" ? "" : `, split on \u201c${terms.join(", ")}\u201d`}.`,
        "Re-pull that row. If the row is a filtered pull the tool cannot see — one country, one folder, branded only — say so in the sheet so the next reader knows.");
    }); }
  return F.slice(0, 16); }

/* ---------- the pages the file points at ----------
   A strategy names a target page and the pages to link from. A meta-tag sheet names the page each tag
   belongs to. None of that is worth writing if the page does not open, is set to noindex, redirects
   somewhere else, or points its canonical at another page. One fetch each settles it. */
const URL_RE = /https?:\/\/[^\s,;"'<>()\]]+/g;
// The client's own website, taken from the file or from what the profile says about this client.
function clientSite(sh){ const b = hostOf(sh.baseUrl); if(b) return b;
  const txt = ((S.profiles||{})[sh.client] || "") + " " + (sh.link || "");
  const m = txt.match(/https?:\/\/[^\s,;"'<>()]+/) || txt.match(/\b([a-z0-9][a-z0-9-]*\.)+(com|in|co|io|org|net|ae|co\.in|co\.uk)\b/i);
  return m ? hostOf(/^https?:/i.test(m[0]) ? m[0] : "https://" + m[0]) : ""; }
const hostOf = u => { const m = String(u||"").match(/^https?:\/\/([^/?#]+)/i); return m ? m[1].toLowerCase().replace(/^www\./,"") : ""; };
const pathOf = u => String(u||"").replace(/^https?:\/\/[^/]*/i,"").replace(/[?#].*$/,"").replace(/\/+$/,"").toLowerCase();
// Every address in the file, then only the ones on the site the file is mostly about.
function ownUrls(sh){ const all = [];
  const take = v => { const m = String(v == null ? "" : v).match(URL_RE); if(m) m.slice(0,3).forEach(u => all.push(u.replace(/[.,;:)\]]+$/,""))); };
  (sh.tabs||[]).forEach(t => (t.aoa||[]).slice(0,400).forEach(r => (r||[]).forEach(take)));
  if(sh.src && sh.src.type === "table"){ (sh.src.body||[]).slice(0,400).forEach(r => (r||[]).forEach(take)); }
  (sh.rows||[]).slice(0,200).forEach(r => { take(r.url); (r.cells||[]).forEach(c => take(c.v)); take(r.text); });
  if(sh.content && sh.content.ok) take(String(sh.content.text).slice(0, 60000));
  const site = clientSite(sh);
  if(site){ const path = v => { const t = String(v == null ? "" : v).trim();
      if(!/^\/[a-z0-9]/i.test(t) || t.length > 160 || /\s/.test(t)) return; all.push("https://" + site + t.replace(/[.,;:)\]]+$/,"")); };
    (sh.tabs||[]).forEach(t => (t.aoa||[]).slice(0,400).forEach(r => (r||[]).forEach(path)));
    if(sh.src && sh.src.type === "table") (sh.src.body||[]).slice(0,400).forEach(r => (r||[]).forEach(path));
    (sh.rows||[]).slice(0,200).forEach(r => { path(r.url); (r.cells||[]).forEach(c => path(c.v)); }); }
  if(!all.length) return [];
  const NOT_MINE = /^(schema\.org|google\.[a-z.]+|docs\.google\.com|drive\.google\.com|search\.google\.com|developers\.google\.com|ahrefs\.com|semrush\.com|moz\.com|wikipedia\.org|youtube\.com|youtu\.be|facebook\.com|instagram\.com|linkedin\.com|x\.com|twitter\.com|reddit\.com|w3\.org|github\.com|bit\.ly|lh3\.googleusercontent\.com|[a-z0-9-]+\.sharepoint\.com)$/i;
  const count = {}; all.forEach(u => { const h = hostOf(u); if(h && !NOT_MINE.test(h)) count[h] = (count[h]||0) + 1; });
  if(!Object.keys(count).length) return [];
  const mine = hostOf(sh.baseUrl) || Object.entries(count).sort((a,b)=>b[1]-a[1])[0][0];
  const seen = new Set(), out = [];
  all.forEach(u => { if(hostOf(u) !== mine) return; const k = pathOf(u); if(seen.has(k)) return; seen.add(k); out.push(u); });
  return out.slice(0, 24); }
// What the live site says about those pages.
async function pageProblems(sh, onPhase){ if(!srcOn(sh.client, "pages")) return [];
  const urls = ownUrls(sh); if(urls.length < 1) return [];
  const got = []; let i = 0;
  const worker = async () => { while(i < urls.length){ const b = urls.slice(i, i += 8);
      if(onPhase) onPhase(`Opening the pages this file points at: ${got.length} of ${urls.length}`);
      try{ const d = await api.fn("qc",{step:"pages",urls:b}); (d.pages||[]).forEach((pg,k) => got.push({u:b[k], pg})); }
      catch(e){ return; } } };
  await Promise.all([worker(), worker()]);
  const F = [], say = (u, sev, check, problem, fix) => F.push({sev, tab:sh.name || "This file", where:u.replace(/^https?:\/\//,"").slice(0,70), problem, fix, check, src:"rule", done:false, kind:"other", rows:[]});
  got.forEach(({u, pg}) => {
    if(!pg.ok){ if(pg.status === 404 || pg.status === 410) say(u, "Critical", "X2", `This page does not open (HTTP ${pg.status}).`, "Correct the address, or restore or redirect the page, before the work goes out."); return; }
    if(pg.noindex) say(u, "Critical", "X3", "This page is set to noindex, so Google will not show it.", "Remove noindex, or say in the file why this page is meant to stay out of search.");
    const fin = pg.finalUrl || u;
    if(pathOf(fin) && pathOf(fin) !== pathOf(u)) say(u, "Major", "X2", `This address redirects to ${String(fin).replace(/^https?:\/\//,"").slice(0,80)}.`, "Put the address the page actually lives at in the file, so nobody works on the old one.");
    const can = pg.canonical ? pathOf(pg.canonical) : "";
    if(can && can !== pathOf(fin)) say(u, "Major", "X4", `This page's canonical points at another page: ${String(pg.canonical).replace(/^https?:\/\//,"").slice(0,80)}.`, "A page whose canonical names another page will not rank on its own. Point the canonical at itself, or write the work for the page it names."); });
  const by = {}; F.forEach(f => { const k = f.sev + "|" + f.check; (by[k] = by[k]||[]).push(f); });
  const out = []; Object.values(by).forEach(g => { if(g.length <= 4){ out.push(...g); return; }
    out.push(...g.slice(0,3), Object.assign({}, g[3], {where:`${g.length-3} more pages`, problem:`${g.length-3} more pages have the same problem: ${g.slice(3,7).map(x=>x.where).join(", ")}${g.length>7?" and others":""}.`})); });
  return out.slice(0, 14); }

/* ---------- the same keyword given to two pages ----------
   A strategy, a keyword sheet or a meta-tag sheet hands one keyword to one page. The tool keeps every
   pairing it has seen for a client, so the next file can be told when a keyword is already spoken for.
   Two of a client's own pages written for one search take turns ranking, and nobody notices for months. */
const kwNorm = v => String(v == null ? "" : v).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const KW_HEAD = /^(primary|focus|target|main|seed)?\s*(keyword|keyphrase|query)s?\b/i;
const PG_HEAD = /\b(url|slug|page|landing page|target page|blog title|title)\b/i;
function kwPairs(sh){ const out = [], seen = new Set();
  const add = (kw, pg, tab) => { const k = kwNorm(kw); if(!k || k.length < 4 || k.length > 90 || seen.has(k)) return;
    seen.add(k); out.push({k, p: String(pg||"").trim().slice(0,120), t: String(tab||"").slice(0,40)}); };
  (sh.tabs || []).forEach(t => { const aoa = t.aoa || []; if(!aoa.length) return;
    let hr = -1, ik = -1, ip = -1;                         // a grid: one row per keyword
    for(let y = 0; y < Math.min(8, aoa.length); y++){ const row = (aoa[y]||[]).map(c => String(c==null?"":c).trim());
      const k = row.findIndex(h => KW_HEAD.test(h)); if(k < 0) continue;
      hr = y; ik = k; ip = row.findIndex(h => PG_HEAD.test(h)); break; }
    if(hr >= 0){ aoa.slice(hr+1, hr+400).forEach(r => add((r||[])[ik], ip >= 0 ? (r||[])[ip] : "", t.name)); return; }
    let kw = "", pg = "";                                   // a strategy tab: label in one cell, value beside it
    aoa.slice(0, 60).forEach(r => { const lab = String((r||[])[0] == null ? "" : r[0]).trim(),
        val = (r||[]).slice(1).map(c=>String(c==null?"":c).trim()).find(Boolean) || "";
      if(!kw && KW_HEAD.test(lab)) kw = val; if(!pg && PG_HEAD.test(lab)) pg = val; });
    if(kw) add(kw, pg, t.name); });
  if(!out.length && sh.src && sh.src.type === "table"){ const head = (sh.src.head||[]).map(h=>String(h==null?"":h).trim()),
      ik = head.findIndex(h => KW_HEAD.test(h)), ip = head.findIndex(h => PG_HEAD.test(h));
    if(ik >= 0) (sh.src.body||[]).slice(0, 400).forEach(r => add((r||[])[ik], ip >= 0 ? (r||[])[ip] : "", sh.name)); }
  if(!out.length) (sh.rows || []).slice(0, 60).forEach(r => { const cs = r.cells || [];
    const k = cs.find(c => KW_HEAD.test(String(c.h||""))), pg = cs.find(c => PG_HEAD.test(String(c.h||"")));
    if(k) add(k.v, pg ? pg.v : (r.url || r.label || ""), sh.name); });
  return out.slice(0, 40); }
const samePage = (a, b) => { const k = v => String(v||"").toLowerCase().replace(/^https?:\/\/[^/]+/, "").replace(/[^a-z0-9]+/g,""),
    x = k(a), y = k(b); return !x || !y || x === y || x.includes(y) || y.includes(x); };
function pastPairs(sh){ const out = [];
  S.runs.filter(r => r.client === sh.client && String(r.name||"").trim().toLowerCase() !== String(sh.name||"").trim().toLowerCase())
    .slice().reverse().forEach(r => (r.kw || [])
      .forEach(x => { if(x && x.k) out.push({k:x.k, p:x.p||"", from:r.name, when:r.date||""}); }));
  return out; }
function kwClashes(sh){ const mine = kwPairs(sh); if(!mine.length) return {mine, found:[]};
  const by = {}; pastPairs(sh).forEach(x => { if(!by[x.k]) by[x.k] = x; });
  const found = [];
  mine.forEach(m => { const hit = by[m.k]; if(!hit || samePage(m.p, hit.p)) return;
    found.push({sev:"Critical", tab:m.t || sh.name, where:"Primary keyword", check:"X1", src:"rule", done:false, kind:"other", rows:[],
      problem:`\u201c${m.k}\u201d was already given to another page in \u201c${hit.from}\u201d${hit.when ? ` (${fmtD(hit.when, true)})` : ""}${hit.p ? `: ${hit.p.slice(0,80)}` : ""}.${m.p ? ` This file gives it to ${m.p.slice(0,80)}.` : ""}`,
      fix:"Two of your own pages written for one search take turns ranking and neither wins. Give this page its own keyword, or fold the two pages into one."}); });
  return {mine, found: found.slice(0, 8)}; }

/* ---------- the workbook's score, and the reviewer's read ---------- */
// The rows a finding is about: kept on the finding, or read back from "rows 6, 15 and 3 more".
const itemRows = f => (f.rows && f.rows.length) ? f.rows : ((String(f.where||"").match(/^rows? ([\d, ]+)/)||["",""])[1].split(",").map(Number).filter(Boolean));
// Score = the share of items (each blog in a tracker, each other tab) with no open critical or major finding.
function bookScore(){ const sh = S.sheet, total = sh.tabs.reduce((s,t)=>s+(t.kind==="tracker" ? (t.count||0) : 1),0), bad = new Set();
  sh.findings.forEach(f => { if(f.done || f.sev==="Minor") return; const rows = itemRows(f);
    if(f.items && f.items.length) f.items.forEach(k=>bad.add(k)); else if(rows.length) rows.forEach(n=>bad.add(f.tab+"#"+n)); else findingTabs(f).forEach(t=>bad.add(t)); });
  const hit = Math.min(bad.size,total);
  return {score: total ? Math.round(100*(1-hit/total)) : null, clean: total-hit, total}; }
function briefHtml(){ const sh = S.sheet, b = sh.brief;
  if(sh.asking) return `<p class="note" id="brief">An AI is now reading the file the way the client will. Its read of the work and the client's likely questions appear here in a few seconds.</p>`;
  if(!b || !(b.state || b.pattern || b.prevent)) return "";
  return `<section class="group" id="brief"><div class="card brief"><h4>The reviewer's read</h4><dl class="kv">${b.state?`<dt>Where it stands</dt><dd>${esc(b.state)}</dd>`:""}${b.pattern?`<dt>The pattern behind it</dt><dd>${esc(b.pattern)}</dd>`:""}${b.prevent?`<dt>How to stop it next time</dt><dd>${esc(b.prevent)}</dd>`:""}</dl>
    <p class="small muted">An AI's judgement from the problems below. Weigh it against what you know of the account.</p></div></section>`; }
// After every run the AI reads the file once more, as the client: its read of the work, and the questions it would send back.
async function autoClient(){ const sh = S.sheet; if(api.kind==="demo" || sh.mode !== "ai" || (sh.kind !== "book" && sh.kind !== "any")) return; sh.asking = true; render();
  try{ const d = await api.fn("qc",{step:"client",client:sh.client,name:sh.name,profile:clientFacts(sh.client),findings:openFindings(),summary:deliverableSummary()});
    if(S.sheet === sh){ sh.questions = d.questions || []; sh.brief = d.brief || null; saveAfter(); } }catch(e){ /* the button "What will the client ask?" is still there */ }
  sh.asking = false; if(S.sheet === sh) render(); }

/* ---------- after the QC: the client's questions, a corrected file, downloads ---------- */
// BOOK holds the workbook as it was loaded, so a corrected copy can be built from it. It is not saved with the run.
let BOOK = null;
const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
function downloadBytes(name, bytes, type){ const a = document.createElement("a"), url = URL.createObjectURL(new Blob([bytes], {type})); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); }
const openFindings = () => { const sh = S.sheet; return sh.kind==="book" ? sh.findings.filter(f=>!f.done).map(f=>`[${f.sev}] ${f.tab}${f.where?" · "+f.where:""}: ${f.problem}`)
  : reportItems().filter(i=>!i.done).map(i=>`[${i.sev}] ${i.group}${i.where?" · "+i.where:""}: ${i.problem}`); };
// What the file holds, short enough to send: the AI reads this as the client would read the file.
function deliverableSummary(){ const sh = S.sheet, out = [];
  if(sh.kind==="book"){ out.push("Workbook tabs: " + sh.tabs.map(t=>`${t.name} (${t.kind}${t.count>1?`, ${t.count} rows`:""})`).join("; ").slice(0,2500));
    sh.tabs.forEach(t => { if(t.kind!=="tracker" || !t.rows) return; const c = t.c, cols = [c.iT,c.iMT,c.iMD,c.iS].filter(i=>i>=0); out.push(`\nTab “${t.name}” (tracker). Columns: ${c.head.filter(Boolean).join(", ").slice(0,600)}`);
      t.rows.slice(0,70).forEach(x => out.push(`row ${x.n}: ` + cols.map(i=>(x.r[i]||"").trim().slice(0,140)).join(" | "))); });
    sh.tabs.filter(t=>t.aoa && t.kind!=="tracker").slice(0,4).forEach(t => out.push(`\nTab “${t.name}” (${t.kind}):\n` + t.aoa.slice(0,40).map(r=>r.filter(Boolean).join(" | ")).filter(Boolean).join("\n").slice(0,2500)));
  } else { if(sh.plan) out.push(`${sh.plan.label}. ${sh.plan.what||""}`);
    sh.rows.forEach(r => out.push(r.text != null ? `\nPart ${r.id}: ${r.label}\n${r.text.slice(0,3500)}` : `row ${r.id}: ` + r.cells.map(c=>`${c.h}: ${c.v.replace(/\s+/g," ").slice(0,160)}`).join(" | "))); }
  return out.join("\n").slice(0,30000); }
function saveAfter(){ saveRun(); }
async function askClient(btn){ const sh = S.sheet; btn.disabled = true; btn.textContent = "Reading it as the client...";
  try{ const d = await api.fn("qc",{step:"client",client:sh.client,name:sh.name,profile:clientFacts(sh.client),findings:openFindings(),summary:deliverableSummary()});
    sh.questions = d.questions || []; if(d.brief) sh.brief = d.brief; saveAfter(); render(); const q = $("#clientQ"); if(q && q.scrollIntoView) q.scrollIntoView({block:"start"});
    if(!sh.questions.length) toast("No questions came back. Try again.");
  }catch(e){ btn.disabled = false; btn.textContent = "What will the client ask?"; setStatus("#reportStatus", e.message); } }
function questionsHtml(){ const qs = S.sheet.questions; if(!qs || !qs.length) return "";
  const one = (q,i) => `<article class="finding"><p><b>${i+1}. ${esc(q.question)}</b></p><p class="small muted">${esc(q.about)}${q.why?` · ${esc(q.why)}`:""}</p>${q.answer?`<p class="small"><b>Your answer:</b> ${esc(q.answer)}</p>`:""}${q.fix?`<p class="small"><b>Or change the file:</b> ${esc(q.fix)}</p>`:""}</article>`;
  return `<section class="group" id="clientQ"><header><h2>What the client may ask</h2><span class="small muted">An AI read the file the way a sceptical client would. Have these answers ready, or change the file so the question never comes.</span></header>
    ${qs.slice(0,3).map(one).join("")}${qs.length > 3 ? `<details class="group safe"><summary>Show ${plural(qs.length-3,"more question","more questions")}</summary><div class="group" style="margin-top:10px">${qs.slice(3).map((q,i)=>one(q,i+3)).join("")}</div></details>` : ""}</section>`; }
// Logo and fonts, read from the Word or PowerPoint file itself. Added to the first part of the report.
function formatFindings(){ const sh = S.sheet, f = sh.src && sh.src.format, x = sh.results && sh.results[0]; if(!f || !x) return;
  const note = (code, fail, text, fix, sev) => { x.res[code] = {s: fail ? "fail" : "pass", note: fail ? text : "", src:"rule"}; if(text) (x.remarks = x.remarks || []).unshift({where:"Whole file",problem:text,fix,severity:sev,check:code}); };
  const place = f.kind==="Word" ? "page header" : "slide master or first slide";
  note("R6", !f.images, !f.images ? `This ${f.kind} file has no logo or image anywhere.` : !f.logo ? `No logo was found in the ${place}. The file has ${plural(f.images,"image","images")} elsewhere.` : "", f.images ? `Check the logo is on the first page, and add it to the ${place} if your template has it there.` : "Add your logo, and the client's if your template has it.", f.images ? "Minor" : "Major");
  note("R7", false, f.fonts.length > 3 ? `${f.fonts.length} different fonts are used: ${f.fonts.slice(0,6).join(", ")}.` : "", "Use the template's one or two fonts throughout.", "Minor"); }
const customChecks = (key, text) => playTests(key).concat(extraFor(key, text)).concat(S.checks.filter(c=>c.on && c.origin!=="Core").slice(0,4).map(c=>({code:c.id,name:c.name,how:c.how})));
const questionsAoa = () => [["No.","Client question","About","Why they would ask","Answer to have ready","Change in the file"]].concat((S.sheet.questions||[]).map((q,i)=>[i+1,q.question,q.about,q.why,q.answer,q.fix]));
function sheetOf(aoa, widths){ const ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = widths.map(w=>({wch:w})); return ws; }
function addSheet(wb, name, ws){ const i = wb.SheetNames.indexOf(name); if(i >= 0){ wb.SheetNames.splice(i,1); delete wb.Sheets[name]; } XLSX.utils.book_append_sheet(wb, ws, name); }
function reportXlsx(){ const sh = S.sheet, wb = XLSX.utils.book_new(), book = sh.kind==="book", d = decision(), run = S.runs.find(r=>r.id===sh.runId), ap = sh.approvals||{};
  addSheet(wb, "Summary", sheetOf([["QC report",""],["Client",sh.client],["File",sh.name],["Checked",fmtD(run ? run.date : today()) + (run && run.by ? " by " + run.by : "")],["Decision",d.label],["",d.headline + " " + d.why],["QC score",d.score == null ? "n/a" : d.score],
    ["Critical problems open",d.counts.Critical],["Major problems open",d.counts.Major],["Points to verify",d.counts.Verify],["Minor notes open",d.counts.Minor]].concat(LEVELS.map(l=>[l[1], ap[l[0]] ? `Signed by ${ap[l[0]].by} on ${fmtD(ap[l[0]].at)}` : "Not signed yet"])), [26,90]));
  addSheet(wb, "QC findings", sheetOf(book ? bookAoa() : anyAoa(), book ? [10,22,34,70,60,34,12,10] : [6,40,10,10,10,26,70,60,30,40]));
  if(sh.questions && sh.questions.length) addSheet(wb, "Client questions", sheetOf(questionsAoa(), [6,60,24,50,60,50]));
  if(sh.brief) addSheet(wb, "In short", sheetOf([["Where it stands",sh.brief.state||""],["The pattern behind it",sh.brief.pattern||""],["How to stop it next time",sh.brief.prevent||""]], [26,110]));
  downloadBytes(fileSafe(reportName(sh)) + ".xlsx", XLSX.write(wb,{type:"array",bookType:"xlsx"}), XLSX_TYPE); }
// A copy of the loaded workbook with the corrections written into its cells, plus a tab that lists every change.
// Formulas and links are kept. Colours and bold are not: this library cannot write them.
/* ---------- editing an .xlsx without rebuilding it ----------
   Writing a workbook back out from its cell values drops everything the reader does not model:
   screenshots, colours, charts, shapes, notes. So the original file is opened as a zip, only the
   cells that change are rewritten, the extra tabs are added on, and every other byte is put back
   exactly as it came. What the team sees is their own file with corrections in it. */
const CRCT = (() => { const t = new Uint32Array(256); for(let n = 0; n < 256; n++){ let c = n; for(let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; } return t; })();
const crc32 = u8 => { let c = 0xFFFFFFFF; for(let i = 0; i < u8.length; i++) c = CRCT[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const xmlEsc = s => String(s == null ? "" : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
// Every entry of a zip, with its bytes left compressed so an untouched one can be copied straight back.
function zipList(b){ const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), dec = new TextDecoder();
  let e = b.length - 22; while(e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if(e < 0) throw new Error("This file is not a readable Excel file.");
  let n = dv.getUint16(e + 10, true), off = dv.getUint32(e + 16, true); const out = [];
  for(let i = 0; i < n; i++){ if(dv.getUint32(off, true) !== 0x02014b50) throw new Error("This Excel file is laid out in a way the tool cannot edit.");
    const method = dv.getUint16(off + 10, true), crc = dv.getUint32(off + 16, true), csize = dv.getUint32(off + 20, true), usize = dv.getUint32(off + 24, true),
      nl = dv.getUint16(off + 28, true), el = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true), lho = dv.getUint32(off + 42, true),
      name = dec.decode(b.subarray(off + 46, off + 46 + nl)), lnl = dv.getUint16(lho + 26, true), lel = dv.getUint16(lho + 28, true), start = lho + 30 + lnl + lel;
    out.push({name, method, crc, usize, raw: b.subarray(start, start + csize)}); off += 46 + nl + el + cl; }
  return out; }
const zipText = async e => e.method === 0 ? new TextDecoder().decode(e.raw)
  : new Response(new Blob([e.raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
// Replace one entry's content. Compressed when the browser can; stored when it cannot, which is still a valid zip.
async function zipPut(e, text){ const u8 = new TextEncoder().encode(text); let raw = null;
  if(typeof CompressionStream === "function"){ try{ raw = new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer()); }catch(err){ raw = null; } }
  return {name:e.name, method: raw ? 8 : 0, crc: crc32(u8), usize: u8.length, raw: raw || u8}; }
function zipPack(entries){ const enc = new TextEncoder(), parts = [], dir = []; let off = 0;
  entries.forEach(e => { const nb = enc.encode(e.name), h = new Uint8Array(30 + nb.length), dh = new DataView(h.buffer);
    dh.setUint32(0, 0x04034b50, true); dh.setUint16(4, 20, true); dh.setUint16(8, e.method, true); dh.setUint16(12, 0x21, true);
    dh.setUint32(14, e.crc, true); dh.setUint32(18, e.raw.length, true); dh.setUint32(22, e.usize, true); dh.setUint16(26, nb.length, true);
    h.set(nb, 30); parts.push(h, e.raw);
    const c = new Uint8Array(46 + nb.length), dc = new DataView(c.buffer);
    dc.setUint32(0, 0x02014b50, true); dc.setUint16(4, 20, true); dc.setUint16(6, 20, true); dc.setUint16(10, e.method, true); dc.setUint16(14, 0x21, true);
    dc.setUint32(16, e.crc, true); dc.setUint32(20, e.raw.length, true); dc.setUint32(24, e.usize, true); dc.setUint16(28, nb.length, true); dc.setUint32(42, off, true);
    c.set(nb, 46); dir.push(c); off += h.length + e.raw.length; });
  const dirSize = dir.reduce((s,c)=>s+c.length, 0), end = new Uint8Array(22), de = new DataView(end.buffer);
  de.setUint32(0, 0x06054b50, true); de.setUint16(8, entries.length, true); de.setUint16(10, entries.length, true); de.setUint32(12, dirSize, true); de.setUint32(16, off, true);
  const all = parts.concat(dir, [end]), out = new Uint8Array(all.reduce((s,p)=>s+p.length, 0)); let at = 0;
  all.forEach(p => { out.set(p, at); at += p.length; }); return out; }
// One cell, written as text held in the cell itself, so the shared list of strings is left alone. The cell keeps its own formatting.
function putCell(xml, ref, value){ const row = Number(ref.replace(/\D/g, "")), col = ref.replace(/\d/g, ""),
  body = `<is><t xml:space="preserve">${xmlEsc(value)}</t></is>`, re = new RegExp(`<c r="${ref}"([^>]*?)(/>|>[\\s\\S]*?</c>)`);
  const m = xml.match(re);
  if(m){ const s = (m[1].match(/\bs="\d+"/) || [""])[0]; return xml.replace(re, `<c r="${ref}"${s ? " " + s : ""} t="inlineStr">${body}</c>`); }
  const rowRe = new RegExp(`(<row [^>]*\\br="${row}"[^>]*)(/>|>([\\s\\S]*?)</row>)`), rm = xml.match(rowRe);
  if(!rm) return xml; // no such row: the finding stays for a person
  const cell = `<c r="${ref}" t="inlineStr">${body}</c>`;
  if(rm[2] === "/>") return xml.replace(rowRe, `${rm[1].replace(/\s*\/?$/,"")}>${cell}</row>`);
  const cells = rm[3].match(/<c [\s\S]*?(?:\/>|<\/c>)/g) || [], at = cells.findIndex(c => { const r = (c.match(/r="([A-Z]+)\d+"/) || [])[1] || ""; return r.length > col.length || (r.length === col.length && r > col); });
  cells.splice(at < 0 ? cells.length : at, 0, cell);
  return xml.replace(rowRe, rm[1] + ">" + cells.join("") + "</row>"); }
const attr = s => String(s||"").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&");
// A tab built from rows of text: inline strings only, a frozen header row, and the widths given.
function sheetXml(aoa, widths, head, body){ const colOf = i => { let s = "", n = i + 1; while(n > 0){ s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; };
  const rows = aoa.map((r, y) => `<row r="${y+1}"${y ? "" : ' ht="18" customHeight="1"'}>` + r.map((v, x) => v === "" || v == null ? "" :
    `<c r="${colOf(x)}${y+1}" s="${y ? body : head}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`).join("") + "</row>").join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${rows}</sheetData></worksheet>`; }
// The whole job: put the corrected cells back, add the extra tabs, leave everything else untouched.
async function xlsxEdit(bytes, edits, adds){ const zip = zipList(bytes), at = n => zip.findIndex(e => e.name === n);
  const iWb = at("xl/workbook.xml"), iRel = at("xl/_rels/workbook.xml.rels"), iCt = at("[Content_Types].xml"), iSt = at("xl/styles.xml");
  if(iWb < 0 || iRel < 0 || iCt < 0) throw new Error("This Excel file is missing the parts the tool needs to edit it.");
  let wb = await zipText(zip[iWb]), rels = await zipText(zip[iRel]), ct = await zipText(zip[iCt]);
  const target = {}; (rels.match(/<Relationship\b[^>]*>/g) || []).forEach(m => { const id = (m.match(/Id="([^"]+)"/)||[])[1], t = attr((m.match(/Target="([^"]+)"/)||[])[1]); if(id) target[id] = "xl/" + String(t).replace(/^\/?xl\//,"").replace(/^\.\//,""); });
  // Which prefix this file uses for relationship ids, and whether it declares it at all.
  const tags = wb.match(/<sheet\b[^>]*\/?>/g) || [], NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pre = ((tags.join("").match(/\b([\w.-]+):id="/) || [])[1]) || "r";
  if(!new RegExp(`xmlns:${pre}\\s*=`).test((wb.match(/<workbook\b[^>]*>/) || [""])[0])) wb = wb.replace(/<workbook\b/, `<workbook xmlns:${pre}="${NS}"`);
  const part = {}; tags.forEach(m => { const nm = attr((m.match(/name="([^"]*)"/)||[])[1]), id = (m.match(new RegExp(`${pre}:id="([^"]+)"`))||[])[1]; if(id && target[id]) part[String(nm).trim()] = target[id]; });
  // 1. the corrected cells, one pass per tab
  const byTab = {}; (edits||[]).forEach(e => { (byTab[e.tab] = byTab[e.tab] || []).push(e); });
  for(const tab of Object.keys(byTab)){ const i = at(part[tab] || ""); if(i < 0) continue;
    let xml = await zipText(zip[i]); byTab[tab].forEach(e => { xml = putCell(xml, e.ref, e.value); }); zip[i] = await zipPut(zip[i], xml); }
  // 2. a bold heading and wrapped text for the tabs being added
  let head = 0, body = 0;
  if(iSt >= 0 && (adds||[]).length){ let st = await zipText(zip[iSt]); const num = (re, s) => { const m = s.match(re); return m ? Number(m[1]) : -1; };
    const fontN = num(/<fonts count="(\d+)"/, st), xfN = num(/<cellXfs count="(\d+)"/, st);
    if(fontN >= 0 && xfN >= 0){ st = st.replace(/(<fonts count=")\d+(")/, `$1${fontN+1}$2`).replace("</fonts>", '<font><b/><sz val="11"/><color theme="1"/><name val="Calibri"/></font></fonts>')
        .replace(/(<cellXfs count=")\d+(")/, `$1${xfN+2}$2`)
        .replace("</cellXfs>", `<xf numFmtId="0" fontId="${fontN}" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>`);
      head = xfN; body = xfN + 1; zip[iSt] = await zipPut(zip[iSt], st); } }
  // 3. the new tabs: one worksheet part, one relationship, one content type and one line in the sheet list
  let rid = Math.max(0, ...(rels.match(/Id="rId(\d+)"/g)||[]).map(x=>Number(x.replace(/\D/g,"")))),
      sid = Math.max(0, ...(wb.match(/sheetId="(\d+)"/g)||[]).map(x=>Number(x.replace(/\D/g,"")))), file = 0;
  const taken = new Set(Object.keys(part).map(n=>n.toLowerCase()));
  for(const a of (adds||[])){ rid++; sid++; while(at(`xl/worksheets/qc${++file}.xml`) >= 0); 
    const base = a.name.replace(/[\\\/\?\*\[\]:]/g,"-").slice(0,28) || "QC"; let nm = base, k = 1;
    while(taken.has(nm.toLowerCase())) nm = `${base} ${++k}`; taken.add(nm.toLowerCase());
    const path = `xl/worksheets/qc${file}.xml`;
    zip.push(await zipPut({name:path}, sheetXml(a.aoa, a.widths, head, body)));
    rels = rels.replace("</Relationships>", `<Relationship Id="rId${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/qc${file}.xml"/></Relationships>`);
    ct = ct.replace("</Types>", `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`);
    wb = wb.replace("</sheets>", `<sheet name="${xmlEsc(nm)}" sheetId="${sid}" ${pre}:id="rId${rid}"/></sheets>`); }
  zip[iWb] = await zipPut(zip[iWb], wb); zip[iRel] = await zipPut(zip[iRel], rels); zip[iCt] = await zipPut(zip[iCt], ct);
  return zipPack(zip); }

// Text a person wrote and the AI can rewrite: not a link, a filename, a number or a one-word label.
const proseCell = v => { const t = String(v == null ? "" : v).trim(); return t.length >= 25 && /\s/.test(t) && !/^https?:\/\//i.test(t) && !/^[\w.-]+\.(jpe?g|png|webp|svg|gif|xml|txt|pdf)$/i.test(t) && /[a-z]{3}/i.test(t) ? t : ""; };
const normTxt = v => String(v == null ? "" : v).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
// The cells of one tab the AI should look at: the ones whose words the findings use, longest first.
// The AI is given their grid references and picks which to correct, because a finding names a place in words, not a cell.
function tabCells(t, fs, max){ const words = new Set(); fs.forEach(f => String(`${f.where||""} ${f.problem||""} ${f.fix||""}`).toLowerCase().match(/[a-z][a-z.:/-]{4,}/g)?.forEach(w => words.add(w)));
  const out = [];
  (t.aoa || []).forEach((row, y) => (row||[]).forEach((cell, x) => { const v = proseCell(cell); if(!v) return;
    const low = v.toLowerCase(); let hits = 0; words.forEach(w => { if(low.includes(w)) hits++; });
    out.push({y, x, v, score: hits * 100 + Math.min(40, Math.round(v.length / 25))}); }));
  return out.sort((a,b)=>b.score-a.score).slice(0, max); }
async function revisedBook(btn){ const sh = S.sheet; if(!BOOK || !BOOK.bytes) return; btn.disabled = true; btn.textContent = "Correcting the file...";
  try{ const wb = XLSX.read(BOOK.bytes,{type:"array"}), log = [["Tab","Cell","Before","After","Why"]], edits = [], seen = new Set();
    const refOf = (tab, y, x) => { const m = BOOK.map[tab]; return m ? XLSX.utils.encode_cell({r:y + m.r0, c:x + m.c0}) : ""; };
    const put = (tab, ref, old, val, why) => { const k = tab + "|" + ref; if(!ref || !val || old === val || seen.has(k)) return false;
      seen.add(k); edits.push({tab, ref, value:val}); log.push([tab, ref, String(old).slice(0,400), val.slice(0,400), why]); return true; };
    // 1. Spelling and the brand name, in every tab. Web addresses are left alone.
    const forms = brandForms(), swaps = TYPOS.map(([bad,good])=>[new RegExp("\\b"+bad+"\\b","g"),good,"Spelling"])
      .concat(forms ? forms.slice(1).map(([f])=>[new RegExp("(?<![\\w./@-])"+f.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?![\\w/@-]|\\.\\w)","g"),forms[0][0],"Brand name written one way"]) : []);
    sh.tabs.forEach(t => { const aoa = t.aoa || []; if(!BOOK.map[t.name]) return;
      aoa.forEach((row, y) => (row||[]).forEach((cell, x) => { if(typeof cell !== "string" || /^https?:\/\/\S+$/.test(cell.trim())) return;
        let nv = cell, why = ""; swaps.forEach(([re,to,w]) => { const z = nv.replace(re,to); if(z !== nv){ nv = z; why = w; } });
        if(nv !== cell) put(t.name, refOf(t.name, y, x), cell, nv, why); })); });
    // 2. Every open finding the AI can act on, whatever kind of tab it is on: a tracker row, or the cell the finding quotes.
    const units = [], fixed = new Set();
    sh.tabs.forEach(t => { if(!BOOK.map[t.name]) return; const c = t.c;
      if(t.kind === "tracker" && t.rows){ const cols = [c.iT,c.iMT,c.iMD,c.iS].filter(i=>i>=0), notes = {}, note = (n,txt) => { (notes[n] = notes[n]||[]).push(txt); };
        sh.findings.forEach(f => { const m = f.tab===t.name && !f.done && f.src==="ai" && /^row (\d+)\b/.exec(f.where||""); if(m) note(Number(m[1]), `${f.where}: ${f.problem} ${f.fix||""}`); });
        t.rows.forEach(x => { const mt = (x.r[c.iMT]||"").replace(/\s+/g," ").trim().length, md = (x.r[c.iMD]||"").replace(/\s+/g," ").trim().length;
          if(c.iMT>=0 && mt > 60) note(x.n, `“${c.head[c.iMT]}” is ${mt} characters. Shorten it to 60 or fewer and keep the keyword.`); if(c.iMD>=0 && md > 160) note(x.n, `“${c.head[c.iMD]}” is ${md} characters. Shorten it to 160 or fewer.`); });
        t.rows.forEach(x => { if(notes[x.n]) units.push({id:units.length+1,kind:"row",t,x,cols,cells:cols.map(i=>({h:c.head[i],v:(x.r[i]||"").trim().slice(0,1200)})).filter(k=>k.v),remarks:notes[x.n]}); });
        return; }
      const fs = sh.findings.filter(f => f.tab === t.name && !f.done && f.src === "ai").slice(0, 8); if(!fs.length) return;
      const cells = tabCells(t, fs, 12); if(!cells.length) return;
      units.push({id:units.length+1, kind:"cell", tab:t.name, fs, at:{}, cells:cells.map(k => { const ref = refOf(t.name, k.y, k.x); return {h:ref, v:k.v.slice(0,1200), y:k.y, x:k.x}; }).filter(k=>k.h),
        remarks:fs.map(f => `${f.where||""}: ${f.problem} ${f.fix||""}`.trim())}); });
    let aiNote = "";
    for(let i = 0; i < units.length; i += 8){ const b = units.slice(i,i+8); btn.textContent = `Correcting: ${i} of ${units.length}`;
      try{ const d = await api.fn("qc",{step:"revise",client:sh.client,profile:clientFacts(sh.client),units:b.map(u=>({id:u.id,cells:u.cells,remarks:u.remarks}))});
        (d.rows||[]).forEach(r => { const u = b.find(k=>k.id===r.id); if(!u) return;
          (r.changes||[]).forEach(ch => { if(u.kind === "cell"){ const k = u.cells.find(c => c.h === ch.column); if(!k) return;
              if(put(u.tab, k.h, k.v, ch.value, ch.why || "QC remark applied")) (ch.fixes||[]).forEach(n => { const f = u.fs[n-1]; if(f) fixed.add(f.tab+"|"+f.where+"|"+String(f.problem).slice(0,40)); }); return; }
            const ci = u.t.c.head.indexOf(ch.column); if(ci < 0) return;
            if(put(u.t.name, refOf(u.t.name, u.x.n - 1, ci), (u.x.r[ci]||""), ch.value, ch.why || "QC remark applied")) fixed.add(u.t.name+"|"+u.x.n); }); });
      }catch(e){ aiNote = e.message; break; } }
    // 3. What changed, what is still open, and the client's questions.
    const done = log.length - 1;
    if(!done) log.push(["","","","","No cell could be corrected on its own. Every problem is on “Still to fix by hand”."]);
    const left = sh.findings.filter(f => !f.done && !/^B[56]$/.test(f.check) && !(f.check==="B1" && !aiNote)
      && !fixed.has(f.tab+"|"+f.where+"|"+String(f.problem).slice(0,40)) && !(f.src==="ai" && fixed.has(f.tab+"|"+((/^row (\d+)/.exec(f.where||"")||[])[1]))));
    const adds = [{name:"QC changes", aoa:log, widths:[26,10,58,58,34]},
      {name:"Still to fix by hand", aoa:[["Severity","Tab","Where","Problem","Do this"]].concat(left.map(f=>[f.sev,f.tab,f.where,f.problem,f.fix])), widths:[11,22,34,66,58]}];
    if(sh.questions && sh.questions.length) adds.push({name:"Client questions", aoa:questionsAoa(), widths:[6,56,24,48,56,48]});
    btn.textContent = "Writing the file...";
    const out = await xlsxEdit(BOOK.bytes, edits, adds);
    downloadBytes(fileSafe(`${sh.client} ${sh.name} corrected`) + ".xlsx", out, XLSX_TYPE);
    toast(`${plural(done,"cell","cells")} corrected, and ${plural(left.length,"problem is","problems are")} left for a person. Pictures, colours and every other tab are untouched.` + (aiNote ? " Some rows were not corrected: " + aiNote : ""));
  }catch(e){ setStatus("#reportStatus","The corrected file could not be built: " + e.message); }
  btn.disabled = false; btn.textContent = "Download corrected Excel"; }
// A document, part by part: each part with remarks is rewritten by the AI, the rest is kept word for word.
async function revisedDoc(btn){ const sh = S.sheet; btn.disabled = true; const out = []; let changed = 0;
  try{ for(const row of sh.rows){ const x = sh.results.find(y=>y.id===row.id), rem = x && !x.done ? (x.remarks||[]).filter(m=>!m.done).map(m=>`${m.where?m.where+": ":""}${m.problem} ${m.fix||""}`) : [];
      btn.textContent = `Correcting part ${row.id} of ${sh.rows.length}`;
      if(!rem.length){ out.push(row.text); continue; } const d = await api.fn("qc",{step:"rewrite",client:sh.client,profile:clientFacts(sh.client),text:row.text,remarks:rem}); out.push(d.text || row.text); if(d.changed) changed++; }
    let list = false; const body = out.join("\n").split("\n").map(l => { const h = l.match(/^H([1-6]): (.*)$/), li = l.match(/^- (.*)$/), open = li && !list ? "<ul>" : "", close = !li && list ? "</ul>" : ""; list = Boolean(li);
      return close + open + (h ? `<h${h[1]}>${esc(h[2])}</h${h[1]}>` : li ? `<li>${esc(li[1])}</li>` : `<p>${esc(l)}</p>`); }).join("\n") + (list ? "</ul>" : "");
    downloadFile(fileSafe(`${sh.client} ${sh.name} corrected`) + ".doc", `<html xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(sh.name)}</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.5}</style></head><body>${body}</body></html>`, "application/msword");
    toast(`${plural(changed,"part","parts")} corrected. Search the file for [CHECK to see what still needs a person.`);
  }catch(e){ setStatus("#reportStatus","The corrected file could not be built: " + e.message); }
  btn.disabled = false; btn.textContent = "Download corrected Word file"; }

/* ---------- any deliverable (universal QC) ---------- */
// S.sheet for this kind: kind "any", src (the file as loaded), plan (what the tool understood), rows (the rows or parts to check).
const ROLE_SAY = {content_link:"the content",strategy_link:"its brief",page_url:"the live page"};
// Used when the AI is not available to read the layout: go by the column names.
const ROLE_RE = [["meta_title",/meta\s*title|title\s*tag|(new|suggested|proposed|optimi[sz]ed)\s*title/i],["meta_description",/meta\s*desc|description/i],["strategy_link",/\bcs\b|strategy|brief|outline/i],
  ["content_link",/blog\s*(content|link|doc|draft)|content\s*(link|doc|url)|draft|article\s*(link|doc)|doc(ument)?\s*link|write-?up/i],["reference",/reference|competitor|source|inspiration/i],["page_url",/\burl\b|landing|live\s*(link|page)|published|address|\bpage\b/i],
  ["keyword",/keyword|\bkw\b|quer(y|ies)/i],["title",/t+itle|ttile|topic|headline|\bh1\b|blog name/i],["issue",/issue|flag|finding|problem|error|observation/i],["recommendation",/recommend|suggest|action|fix|solution/i]];
const LINK_ROLE = /^(content_link|strategy_link|page_url|reference)$/;
const colHasLink = (src,i) => src.body.some(r=>/https?:\/\//i.test(r[i]||""));
function guessPlan(src){ if(src.type!=="table") return {type:"other",label:"Document",what:"",unit:"document",columns:[],focus:[]};
  const used = new Set(), columns = [];
  src.head.forEach((h,i) => { const hit = ROLE_RE.find(([role,re]) => re.test(h) && !(role==="title" && /check|count|meta|tag/i.test(h)) && (role==="keyword" || !used.has(role)) && (!LINK_ROLE.test(role) || colHasLink(src,i))); if(hit){ used.add(hit[0]); columns.push({i,role:hit[0]}); } });
  const has = r => used.has(r), type = has("content_link") ? "blog_list" : has("meta_title")||has("meta_description") ? "meta_tags" : has("issue") ? "technical_audit" : "other";
  return {type,label:{blog_list:"Content list with linked documents",meta_tags:"Meta tags sheet",technical_audit:"Audit findings",other:"SEO sheet"}[type],what:"",unit:"row",columns,focus:[]}; }
// The AI's reading of the file, kept honest: a link role only stands if that column really holds links.
function mergePlan(ai, src){ const g = guessPlan(src); if(!ai) return g; if(src.type!=="table") return Object.assign({}, ai, {unit:"document",columns:[]});
  const cols = (ai.columns||[]).filter(c => c.i < src.head.length && (!LINK_ROLE.test(c.role) || colHasLink(src,c.i)));
  g.columns.forEach(c => { if(!cols.some(x=>x.i===c.i) && (c.role==="keyword" || !cols.some(x=>x.role===c.role))) cols.push(c); });
  return Object.assign({}, ai, {columns:cols}); }
const linksLost = src => src && src.type==="table" && src.head.some((h,i) => /link|\burl\b|\bdoc\b|\bcs\b|strategy|brief|reference/i.test(h) && src.body.some(r=>r[i]) && !colHasLink(src,i));
const docSrc = (title, text) => ({type:"doc",title,text:text.slice(0,120000),headings:text.slice(0,120000).split("\n").filter(l=>/^H[1-6]: /.test(l)).map(l=>l.replace(/^H\d: /,"")),words:text.split(/\s+/).filter(Boolean).length,truncated:text.length>120000});
function setAny(src, extra){ const sh = S.sheet;
  S.sheet = Object.assign({client:sh.client,name:sh.name,baseUrl:"",link:"",sample:false,kind:"any",src,plan:null,planState:"",note:"",rows:[],results:null,mode:"",runId:null,playSet:false,play:""}, extra||{});
  S.importNote = ""; buildUnits();
  S.sheet.play = S.sheet.play || guessPlay(`${S.sheet.name||""}\n` + S.sheet.rows.slice(0,60).map(r=>`${r.label||""} ${r.text||""} ${(r.cells||[]).map(c=>c.h+" "+c.v).join(" ")}`).join("\n")); }
function afterImport(){ if(S.sheet.kind==="any" && !S.sheet.plan && S.sheet.planState!=="working") understand(); else render(); }
const HEAVY_CAP = 40, LIGHT_CAP = 40, PART_CHARS = 9000, PART_CAP = 14;
// Cuts a long document into parts at its headings, so each part is small enough to review closely.
function docParts(text){ const out = []; let cur = [], size = 0; const push = () => { if(cur.length){ out.push(cur.join("\n")); cur = []; size = 0; } };
  text.split("\n").forEach(l => { if((/^H[1-3]: /.test(l) && size > PART_CHARS*0.5) || size + l.length > PART_CHARS) push(); cur.push(l.slice(0,PART_CHARS)); size += l.length + 1; }); push(); return out; }
function buildUnits(){ const sh = S.sheet, src = sh.src; if(!src) return; const plan = sh.plan || guessPlan(src), notes = [];
  if(src.type==="table" && plan.unit==="row"){ const role = {}; plan.columns.forEach(c => { role[c.i] = c.role; });
    const ci = plan.columns.find(c=>c.role==="content_link"), ti = plan.columns.find(c=>c.role==="title"), heavy = plan.columns.some(c=>/^(content_link|strategy_link)$/.test(c.role));
    let rows = src.body.filter(r=>r.some(Boolean));
    if(ci){ const withLink = rows.filter(r=>/https?:\/\//i.test(r[ci.i]||"")), left = rows.length - withLink.length;
      if(withLink.length && left){ rows = withLink; notes.push(`${plural(left,"item was","items were")} left out because ${left===1?"it has":"they have"} no content link yet.`); } }
    const cap = heavy ? HEAVY_CAP : LIGHT_CAP; if(rows.length > cap) notes.push(`Checking the first ${cap} of ${rows.length} rows. Run the rest as a second sheet.`);
    const noUrl = v => String(v||"").replace(/https?:\/\/\S+/g,"").replace(/\s+/g," ").trim();
    sh.rows = rows.slice(0,cap).map((r,k) => ({id:k+1, label:((ti && noUrl(r[ti.i])) || noUrl(r.find(c=>noUrl(c).split(" ").length >= 3) || r.find(c=>/\p{L}{3}/u.test(noUrl(c)))) || `Row ${k+1}`).slice(0,120),
      cells:src.head.map((h,i)=>({h:h||`Column ${i+1}`,v:r[i]||"",role:role[i]||""})).filter(c=>c.v)}));
  } else { const text = src.type==="doc" ? src.text : [src.head].concat(src.body).map(r=>r.map(c=>String(c||"").replace(/\s+/g," ").trim()).filter(Boolean).join(" | ")).filter(Boolean).join("\n"), ps = docParts(text);
    if(ps.length > PART_CAP) notes.push(`This file is long. Checking the first ${PART_CAP} of ${ps.length} parts.`); if(src.truncated) notes.push("Only the first 120,000 characters of the document were read.");
    sh.rows = ps.slice(0,PART_CAP).map((t,k)=>({id:k+1,label:((t.match(/^H[1-6]: (.+)$/m)||[])[1] || t.split("\n")[0] || `Part ${k+1}`).slice(0,120),text:t})); }
  sh.note = notes.join(" "); }
async function understand(){ const sh = S.sheet, src = sh.src; if(!src) return; sh.planState = "working"; render();
  let plan = null;
  try{ const d = await api.fn("qc", Object.assign({step:"understand",client:sh.client,name:sh.name}, src.type==="table" ? {table:{head:src.head,sample:src.body.slice(0,6),rows:src.body.length}} : {doc:{title:src.title,headings:src.headings.slice(0,40),start:src.text.slice(0,1800)}}));
    plan = d && d.plan; }catch(e){ /* fall back to the column names */ }
  if(S.sheet !== sh) return; // something else was loaded meanwhile
  sh.plan = mergePlan(plan, src); sh.planState = plan ? "ai" : "rules"; buildUnits();
  if(!sh.play && sh.plan && PLAYBOOKS[sh.plan.type]){ sh.play = sh.plan.type; sh.playSet = false; }
  render(); }
const isParts = sh => Boolean(sh.rows[0] && sh.rows[0].text != null);
const unitWords = sh => isParts(sh) ? ["part","parts"] : ["row","rows"];
function anyCard(){ const sh = S.sheet, plan = sh.plan, n = sh.rows.length, uw = unitWords(sh), working = sh.planState==="working";
  const opens = [...new Map(sh.rows.flatMap(r=>(r.cells||[]).filter(c=>ROLE_SAY[c.role] && /https?:\/\//i.test(c.v)).map(c=>[c.h,c.role]))).entries()].map(([h,role])=>`${esc(h)} (${ROLE_SAY[role]})`);
  return `<div class="card noprint"><div class="row"><div><h2>${esc(sh.name||"Untitled deliverable")}</h2><span class="small muted">${esc(sh.client||"No client set")} · ${working?"reading the file":plural(n,uw[0],uw[1])+" to check"}</span></div><button class="primary" type="button" data-act="runAny" id="runGate" ${working||!n?"disabled":""}>${sh.results?"Run the QC again":"Run the QC"}</button></div>
    ${working ? `<p class="note">Reading your file to work out what it is. This takes a few seconds.</p>` : plan ? `<div class="todo"><h4>What the tool understood</h4><p><b>${esc(plan.label)}.</b> ${esc(plan.what||"")}</p>
      ${opens.length?`<p class="small">For each row it opens: ${opens.join(", ")}.</p>`:""}
      ${plan.focus&&plan.focus.length?`<p class="small muted">It looks hardest at: ${plan.focus.map(esc).join(" · ")}.</p>`:""}
      <p class="small muted">Every ${uw[0]} is also checked for brand details, data, SEO, missing parts and language.${sh.planState==="rules"?" The AI was not available to read the layout, so the tool went by the column names.":""}</p></div>` : ""}
    ${sh.note?`<p class="note">${esc(sh.note)}</p>`:""}
    ${/docs\.google\.com\/spreadsheets\//.test(sh.link||"")?`<p class="small">This is one tab of the sheet. <button type="button" data-act="wholeBook">Check every tab of this sheet</button></p>`:""}
    ${sh.client && !(S.profiles||{})[sh.client] ? `<p class="small muted">Brand checks are sharper when the tool knows the client. Add brand names, products and the correct website under <a href="#history">Clients</a>.</p>`:""}
    ${working ? "" : playPicker()}
    <p class="small" id="gateStatus" role="status" style="color:var(--crit);min-height:0"></p>
    <div id="gateProg" class="stack" style="gap:6px" hidden><div class="bar"><i id="gateBar" class="data" style="width:0%"></i></div><span class="small muted" id="gateProgText" role="status"></span></div>
    ${n?`<details><summary>Show the ${plural(n,uw[0],uw[1])}</summary><div class="scroll" style="margin-top:8px"><table><thead><tr><th>#</th><th>${isParts(sh)?"Part":"Row"}</th><th>${isParts(sh)?"Starts with":"What is in it"}</th></tr></thead><tbody>
      ${sh.rows.map(r=>`<tr><td class="num muted">${r.id}</td><td>${esc(r.label)}</td><td class="small muted">${r.text!=null ? esc(r.text.replace(/\s+/g," ").slice(0,140)) : esc(r.cells.filter(c=>c.role!=="title" && !/https?:\/\//i.test(c.v) && /\p{L}/u.test(c.v)).slice(0,3).map(c=>`${c.h}: ${c.v.replace(/\s+/g," ").slice(0,50)}`).join(" · ")) + (r.cells.some(c=>ROLE_SAY[c.role] && /https?:\/\//i.test(c.v)) ? ` · ${plural(r.cells.filter(c=>ROLE_SAY[c.role] && /https?:\/\//i.test(c.v)).length,"link","links")} to open` : "")}</td></tr>`).join("")}
    </tbody></table></div></details>`:""}</div>`; }
// Loads every tab of the Google Sheet whose link is in the box, instead of the one tab the link points to.
async function wholeBook(btn){ const link = String(S.sheet.link||"").replace(/([#?&])gid=\d+/g,"$1"); btn.disabled = true; btn.textContent = "Reading every tab...";
  try{ const x = await api.fn("fetch-sheet",{url:link,format:"xlsx"}), bin = atob(x.base64), bytes = new Uint8Array(bin.length); for(let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const base = (link.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[^/]+/)||[""])[0], tabs = bookTabs(bytes, base); if(tabs.length < 2) throw new Error("This sheet has only one tab.");
    setBook(tabs, {link:S.sheet.link}); render(); toast(`${tabs.length} tabs read.`);
  }catch(e){ btn.disabled = false; btn.textContent = "Check every tab of this sheet"; setStatus("#gateStatus", /large|4\.5|413|payload/i.test(e.message) ? "This workbook is too large to fetch by link. Download it as Excel and upload the file." : e.message); } }
const anyText = sh => (sh.content && sh.content.ok ? sh.content.text : "") || (sh.rows||[]).map(r=>`${r.label} ${r.text||""}`).join("\n") || (sh.cells||[]).map(c=>c.v).join("\n");

async function runAny(btn){ const sh = S.sheet, n = sh.rows.length; if(!n) return;
  if(!sh.client){ setStatus("#gateStatus","Enter the client name at the top first, so the run is saved to the right client."); const c = $("#impClient"); if(c) c.focus(); return; }
  setStatus("#gateStatus",""); btn.disabled = true; btn.textContent = "Running...";
  const heavy = sh.rows.some(r=>(r.cells||[]).some(c=>/^(content_link|strategy_link)$/.test(c.role) && /https?:\/\//i.test(c.v))), size = heavy ? 1 : isParts(sh) ? 2 : 6, uw = unitWords(sh);
  const batches = []; for(let i = 0; i < n; i += size) batches.push(sh.rows.slice(i,i+size));
  const plan = sh.plan || {}, got = []; let mode = "ai", aiError = "", done = 0;
  const base = {step:"review",client:sh.client,name:sh.name,profile:clientFacts(sh.client),plan:{type:plan.type,label:plan.label,what:plan.what,focus:plan.focus},
    checks:customChecks(sh.play || (plan.type && PLAYBOOKS[plan.type] ? plan.type : ""), anyText(sh)), context:isParts(sh) ? sh.rows.map(r=>`${r.id}. ${r.label}`).join("\n").slice(0,3000) : ""};
  const prog = $("#gateProg"), bar = $("#gateBar"); if(prog) prog.hidden = false;
  const show = () => { if(bar) bar.style.width = Math.round(done/n*100) + "%"; setStatus("#gateProgText", done < n ? `${heavy?"Opening documents and checking":"Checking"}: ${done} of ${n} ${uw[1]} done${heavy?". A long document takes up to a minute.":""}` : "Saving the report"); };
  const runBatch = async units => { let last; for(let t = 0; t < 2; t++){ try{ const data = await api.fn("qc", Object.assign({units}, base));
      if(!data || !Array.isArray(data.results)) throw new Error("The server returned an unexpected reply."); return data; }catch(e){ last = e; if(/sign in|session|preview/i.test(e.message)) break; } } throw last; };
  show();
  try{
    let next = 0; const worker = async () => { while(next < batches.length){ const b = batches[next++], data = await runBatch(b);
      got.push(...data.results); if(data.mode !== "ai"){ mode = "rules"; aiError = data.aiError || aiError; } done += b.length; show(); } };
    await Promise.all(heavy ? [worker(), worker(), worker()] : [worker(), worker()]);
    const kwc = kwClashes(sh); sh.kwPairs = kwc.mine; sh.kwExtra = kwc.found.concat(schemaProblems(sh), jumpProblems(sh), wordProblems(sh), mustProblems(sh), totalsProblems(sh), backlinkProblems(sh));
    if(mode === "ai" && ((sh.src && sh.src.pdf) || /^https:\/\/docs\.google\.com\/(document|presentation)\//i.test(sh.link||""))){ setStatus("#gateProgText","Looking at the pages for design and branding");
      try{ sh.kwExtra = sh.kwExtra.concat(await designProblems(sh)); }catch(e){ sh.kwExtra.push({sev:"Verify", tab:sh.name||"This file", where:"Whole file", check:"X12", src:"rule", done:false, kind:"other", rows:[], problem:`The design check did not run: ${e.message}`, fix:"Look over the layout and logo yourself, or run the QC again."}); } }
    if(backlinkTables(sh).length) got.forEach(o => { if(Array.isArray(o.remarks)) o.remarks = o.remarks.filter(m => !LinkCore.RULE_ONLY.has(m.check)); });
    sh.results = sh.rows.map(r => { const o = got.find(x=>Number(x.id)===r.id), blank = {id:r.id,objection:"",evidence:"",page:null,done:false};
      return o ? Object.assign(blank, {res:o.res||{},remarks:Array.isArray(o.remarks)?o.remarks:[],summary:String(o.summary||""),opened:o.opened||{}})
               : Object.assign(blank, {res:{Q0:{s:"skip",note:"No result came back for this item."}},remarks:[],summary:"",opened:{}}); });
    formatFindings(); await finishRun(mode, aiError);
  }catch(e){ btn.disabled = false; btn.textContent = "Run the QC"; if(prog) prog.hidden = true; setStatus("#gateStatus","The QC could not run: " + e.message); }
}
function openedLine(o, what){ if(!o) return ""; const a = /^https:\/\//.test(o.url||"") ? `<a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.h)}</a>` : esc(o.h);
  const where = String(o.url||"").replace(/^https?:\/\/(www\.)?/,"").replace(/[?#].*$/,"");
  return o.ok ? `<p class="small"><span class="src page">Read</span> ${a}, ${what}: ${fmt(o.words)} words${o.headings?`, ${plural(o.headings,"heading","headings")}`:""}${o.section?`, from the section “${esc(o.section.slice(0,70))}” of a longer document`:""}.</p>`
              : `<p class="small"><span class="src">Not read</span> ${a}, ${what}. ${esc(o.note)}.${where?` <span class="muted" style="overflow-wrap:anywhere">Address tried: ${esc(where.slice(0,110))}</span>`:""}</p>`; }
const ckName = id => (chk(id)||{}).name || id;
function anyExhibit(x, row, v){ const part = row.text != null, key = (row.cells||[]).filter(c=>/^(title|keyword|issue|recommendation|meta_title|meta_description)$/.test(c.role)).slice(0,4);
  const rem = x.remarks||[], its = rowItems(x), bare = its.filter(i=>i.k[0]==="c" && i.sev!=="Verify"), ask = its.filter(i=>i.sev==="Verify"), o = x.opened||{}, open = its.some(i=>!i.done) && !x.done;
  return `<article class="exhibit ${v}${x.done?" done":""}">
    <header><span class="rowno">${part?"Part":"Row"} ${String(row.id).padStart(2,"0")}</span><span class="url"><b>${esc(row.label)}</b></span>${x.done?`<span class="pill good">Resolved</span>`:""}<span class="stamp ${v}">${v==="pass" ? (rem.length?"Pass with notes":"Ready") : STAMP[v]}</span></header>
    <div class="cols">
      <div><h4>What was read</h4>${x.summary?`<p>${esc(x.summary)}</p>`:""}
        ${openedLine(o.content,"the content")}${openedLine(o.strategy,"the brief")}${openedLine(o.page,"the live page")}
        ${key.length?`<dl class="kv small">${key.map(c=>`<dt>${esc(c.h)}</dt><dd>${esc(c.v.replace(/\s*\n\s*/g," · ").slice(0,180))}</dd>`).join("")}</dl>`:""}
        ${part?`<p class="small muted">Starts: ${esc(row.text.replace(/\s+/g," ").slice(0,180))}…</p>`:""}</div>
      <div><h4>${its.length?"What was found":"Result"}</h4>
        ${rem.length?`<ol class="remarks">${rem.map(m=>`<li class="${m.done||x.done?"done":""}"><span class="pill ${SEVP[m.severity]||"warn"}">${esc(m.severity)}</span> ${m.where?`<b>${esc(m.where)}:</b> `:""}${esc(m.problem)}${m.fix?`<span class="fixline"><b>Do this:</b> ${esc(m.fix)}</span>`:""}${m.check?`<span class="small muted">${esc(ckName(m.check))} · ${m.check[0]==="R"?"Rule":"AI review"}</span>`:""}</li>`).join("")}</ol>`:""}
        ${bare.length?`<ul class="clean">${bare.map(i=>`<li class="${i.done||x.done?"done":""}"><span class="failed">Failed · ${i.sev}:</span> ${esc(i.problem)}</li>`).join("")}</ul>`:""}
        ${ask.length?`<ul class="clean">${ask.map(i=>`<li class="${i.done||x.done?"done":""}"><span class="undecided">Check yourself:</span> ${esc(i.problem)}</li>`).join("")}</ul>`:""}
        ${!its.length?`<p class="small muted">All ${Object.keys(x.res).length} checks passed.</p>`:""}</div>
    </div>
    ${rem.length || open?`<div class="acts noprint">${rem.length?`<button type="button" data-act="copyRemarks" data-id="${x.id}">Copy remarks</button>`:""}${open?`<button type="button" data-act="markFixed" data-id="${x.id}">Mark this ${part?"part":"row"} resolved</button>`:""}</div>`:""}
  </article>`; }
function anyReportHtml(){ const sh = S.sheet, res = sh.results, items = reportItems(), d = decision(), uw = unitWords(sh), vs = res.map(verdict), rank = {fix:0,manual:1,pass:2};
  const clean = res.filter((x,i)=>vs[i]==="pass" || x.done).length, links = res.flatMap(x=>Object.values(x.opened||{}).filter(Boolean)), opened = links.length ? `${links.filter(l=>l.ok).length} of ${links.length} linked documents and pages opened` : "";
  const cards = res.map((x,i)=>({x,v:vs[i],i})).sort((a,b)=>(rank[a.v]-rank[b.v]) || (a.i-b.i)).map(o=>{ const row = sh.rows.find(y=>y.id===o.x.id); return row ? anyExhibit(o.x,row,o.v) : ""; }).join("");
  return reportBody({d, items, clean:[clean, res.length, `${uw[1]} with no serious problem`], actions:actionsHtml(),
    line:`${sh.plan&&sh.plan.label?`${esc(sh.plan.label)}. `:""}${plural(res.length,uw[0],uw[1])} checked${opened?`, ${opened}`:""}.`,
    rows:`<details class="group safe" id="byRow" ${S.rowsOpen?"open":""}><summary>${isParts(sh)?"Part by part":"Row by row"}: what was read and what was found</summary><div class="group" style="margin-top:10px">${cards}</div></details>`,
    how:`${plural(res.length,uw[0],uw[1])} checked. ${opened?opened+". ":""}${sh.mode==="ai"?"Fixed rules and the AI review ran.":"Fixed rules ran. The AI review did not run."}`}); }
function remarksText(x, row){ const rem = x.remarks||[], extra = Object.entries(x.res).filter(([id,r])=>r.s!=="pass" && !rem.some(m=>m.check===id) && r.note);
  return [row.label].concat(rem.map((m,i)=>`${i+1}. [${m.severity}] ${m.where?m.where+": ":""}${m.problem}${m.fix?" Do this: "+m.fix:""}`), extra.map(([id,r])=>`- ${r.s==="fail"?"Failed":"Verify"}: ${ckName(id)}. ${r.note}`)).join("\n"); }
function anySummary(){ const sh = S.sheet, res = sh.results, vs = res.map(verdict), q = qcScore(), open = res.filter((x,i)=>vs[i]!=="pass" && !x.done).length;
  const lines = [`${sh.name}, ${sh.client} (${fmtD(today())})`, `QC score: ${q.score==null?"n/a":q.score+"/100"}. Decision: ${decision().label}.`, decision().headline + " " + decision().why, ""];
  res.forEach((x,i) => { const row = sh.rows.find(y=>y.id===x.id); if(!row || (vs[i]==="pass" && !(x.remarks||[]).length)) return; lines.push(`${STAMP[vs[i]].toUpperCase()}${x.done?" (resolved)":""} · ` + remarksText(x,row), ""); });
  return lines.join("\n").trim(); }
function anyAoa(){ const sh = S.sheet, head = ["No.","Item","Verdict","Resolved","Severity","Where","Problem","Do this","Check","Document"];
  const rows = sh.results.flatMap(x => { const row = sh.rows.find(y=>y.id===x.id); if(!row) return []; const v = STAMP[verdict(x)], doc = ((x.opened||{}).content||(x.opened||{}).page||{}).url || "", rem = x.remarks||[];
    const extra = Object.entries(x.res).filter(([id,r])=>r.s!=="pass" && !rem.some(m=>m.check===id) && r.note).map(([id,r])=>[row.id,row.label,v,x.done?"Yes":"",r.s==="fail"?sev(id):"Verify","",r.note,"",ckName(id),doc]);
    const out = rem.map(m=>[row.id,row.label,v,x.done||m.done?"Yes":"",m.severity,m.where,m.problem,m.fix,m.check?ckName(m.check):"",doc]).concat(extra);
    return out.length ? out : [[row.id,row.label,v,"","","","No issues found","","",doc]]; });
  return [head].concat(rows); }
const anyCsv = () => anyAoa().map(r=>r.map(csvCell).join(",")).join("\r\n");

/* ---------- report output ---------- */
function summaryText(){ const sh = S.sheet, res = sh.results, vs = res.map(verdict), c = k => vs.filter(v=>v===k).length, open = res.filter((x,i)=>vs[i]!=="pass" && !x.done).length;
  const q = qcScore();
  const lines = [`${sh.name}, ${sh.client} (${fmtD(today())})`, `QC score: ${q.score==null?"n/a":q.score+"/100"}. Decision: ${decision().label}.`, `Open issues: ${q.open.Critical} critical, ${q.open.Major} major, ${q.open.Minor} minor. ${q.verify} to verify by hand.`, decision().headline + " " + decision().why,
    `Pass ${c("pass")} · Fix ${c("fix")} · False flag ${c("false_flag")} · Check by hand ${c("manual")}`, ""];
  VORDER.filter(k=>k!=="pass").forEach(k => { const items = res.filter((x,i)=>vs[i]===k); if(!items.length) return; lines.push(VHEAD[k][0].toUpperCase());
    items.forEach(x => { const row = sh.rows.find(y=>y.id===x.id); if(!row) return;
      const why = Object.entries(x.res).filter(([,r])=>r.s==="fail").map(([id,r])=>`${(chk(id)||{}).name||id}${r.note?": "+r.note:""}`).join("; ");
      lines.push(`- ${row.url}${x.done?" (resolved)":""}`, `  Flag: ${row.flag}`, ...(why?[`  Problem: ${why}`]:[]), ...(x.evidence?[`  Do this: ${x.evidence}`]:[])); });
    lines.push(""); });
  return lines.join("\n").trim(); }
// Rows that can go to the client: the ones that passed, plus the ones a person resolved.
function clearedCsv(){ const sh = S.sheet, head = ["URL","Flag","Recommendation","Sessions per month","Status"];
  const rows = sh.results.map(x => { const row = sh.rows.find(y=>y.id===x.id), v = verdict(x); if(!row || (v!=="pass" && !x.done)) return null;
    return [fullUrl(row)||row.url, row.flag, row.rec, row.sessions||"", v==="pass" ? "Passed every check" : "Resolved by a person. Confirm the wording was updated in the sheet."]; }).filter(Boolean);
  return [head].concat(rows).map(r=>r.map(csvCell).join(",")).join("\r\n"); }
function toast(msg, actionLabel, fn){ let t = document.getElementById("toast");
  if(!t){ t = document.createElement("div"); t.id = "toast"; t.className = "noprint"; t.setAttribute("role","status"); document.body.appendChild(t); }
  t.textContent = ""; const s = document.createElement("span"); s.textContent = msg; t.appendChild(s);
  if(actionLabel){ const b = document.createElement("button"); b.type = "button"; b.textContent = actionLabel; b.onclick = () => { t.classList.remove("show"); fn(); }; t.appendChild(b); }
  t.classList.add("show"); clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove("show"), actionLabel ? 8000 : 3200); }
// The sheet in progress survives a page reload within the same browser tab.
const DRAFT = "vakil-draft-v1";
function saveDraft(){ try{ if(S.user && S.sheet.rows.length) sessionStorage.setItem(DRAFT, JSON.stringify({u:S.user.id,sheet:S.sheet})); else sessionStorage.removeItem(DRAFT); }catch(e){ /* storage blocked or full */ } }
function loadDraft(){ try{ const d = JSON.parse(sessionStorage.getItem(DRAFT) || "null"); if(d && d.u === S.user.id && d.sheet && Array.isArray(d.sheet.rows)) S.sheet = d.sheet; }catch(e){ /* ignore */ } }
function csvCell(v){ v = String(v == null ? "" : v); if(/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g,'""') + '"' : v; }
function reportCsv(){ const sh = S.sheet, head = ["Row","URL","Verdict","Resolved","Flag","Recommendation","Sessions per month","Live page","Highest severity","Failed checks","Verification required","Client will ask","Do this"];
  const rows = sh.results.map(x => { const row = sh.rows.find(y=>y.id===x.id); if(!row) return null; const e = Object.entries(x.res);
    return [row.id, fullUrl(row)||row.url, STAMP[verdict(x)], x.done?"Yes":"", row.flag, row.rec, row.sessions||"", x.page ? (x.page.ok ? `Read. ${x.page.title||""}` : `Not read: ${x.page.note}`) : "Not opened",
      (["Critical","Major","Minor"].find(s=>e.some(([id,r])=>r.s==="fail"&&sev(id)===s))||""),
      e.filter(([,r])=>r.s==="fail").map(([id,r])=>`${RULE[id]?RULE[id]+" ":""}${(chk(id)||{}).name||id} [${sev(id)}]${r.note?": "+r.note:""}`).join(" | "), e.filter(([,r])=>r.s==="skip").map(([id])=>(chk(id)||{}).name||id).join(" | "), x.objection, x.evidence]; }).filter(Boolean);
  return [head].concat(rows).map(r=>r.map(csvCell).join(",")).join("\r\n"); }
/* ---------- the report as a PDF file ---------- */
// Built in the browser with pdfmake (public/vendor), which is loaded only when the button is pressed.
// Its font draws Latin, Greek and Cyrillic letters and the rupee sign. Anything else is swapped or shown as "?".
let pdfReady = null;
const loadScript = src => new Promise((res,rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("a file the PDF needs did not load")); document.head.appendChild(s); });
const loadPdf = () => pdfReady || (pdfReady = loadScript("vendor/pdfmake.min.js").then(() => loadScript("vendor/vfs_fonts.js")).catch(e => { pdfReady = null; throw e; }));
const PDF_SWAP = {"→":"->","←":"<-","↑":"up","↓":"down","✓":"yes","✔":"yes","✗":"no","✘":"no"," ":" "," ":" ","​":"","﻿":"","\t":" "};
const PDF_BAD = /[^\n\u0020-\u007e\u00a0-\u017f\u018f\u0192\u01a0\u01a1\u01af\u01b0\u01f0\u01fa-\u01ff\u0218-\u021b\u0237\u0259\u02bc\u02c6\u02c7\u02c9\u02d8-\u02dd\u02f3\u0300\u0301\u0303\u0309\u030f\u0323\u0384-\u038a\u038c\u038e-\u03a1\u03a3-\u03ce\u03d1\u03d2\u03d6\u0400-\u0486\u0488-\u0513\u1e00\u1e01\u1e3e\u1e3f\u1e80-\u1e85\u1e9e\u1ea0-\u1ef9\u1f4d\u2000-\u200b\u2010\u2011\u2013-\u2015\u2017-\u201e\u2020-\u2022\u2025-\u2027\u2030\u2032\u2033\u2039\u203a\u203c\u2044\u2070\u2074-\u208e\u20a3\u20a4\u20a6-\u20ac\u20b1\u20b9\u20ba\u20bc\u20bd\u20c1\u2105\u2113\u2116\u2122\u2126\u212e\u215b-\u215e\u2202\u2206\u220f\u2211\u2212\u221a\u221e\u222b\u2248\u2260\u2264\u2265\u25a0\u25ca\u25cb\u25cf\uee01\uee02\uf6c3\ufb01-\ufb04\ufeff\ufffc\ufffd]/g;
const pdfT = v => String(v == null ? "" : v).replace(/[→←↑↓✓✔✗✘  ​﻿\t]/g, c => PDF_SWAP[c]).replace(/\r/g,"").replace(PDF_BAD, "?");
// Scripts the font cannot draw at all, such as Devanagari, Arabic or Chinese. A report with these opens the print window instead.
const PDF_NO = /[֐-᳿⺀-퟿豈-﫿]/;
// The whole report as one document: decision, counts, every problem, the client's questions, the sign-offs.
function pdfDoc(){ const sh = S.sheet, d = decision(), items = reportItems(), open = items.filter(i=>!i.done), done = items.filter(i=>i.done), run = S.runs.find(r=>r.id===sh.runId), ap = sh.approvals||{}, qs = sh.questions||[], b = sh.brief;
  const seen = [sh.client, sh.name].concat(items.flatMap(i=>[i.group,i.where,i.problem,i.fix]), qs.flatMap(q=>[q.question,q.about,q.why,q.answer,q.fix]), b ? [b.state,b.pattern,b.prevent] : []).join(" ");
  if(PDF_NO.test(seen)) return null;
  const T = pdfT, C = {ink:"#101233",muted:"#5c6184",line:"#dfe3f0",soft:"#f1f3fa",navy:"#0f1130",blue:"#cc0000",blueSoft:"#fde8e8",crit:"#c2261d",critSoft:"#fde4e1",warn:"#9a5b00",warnSoft:"#fdecc8",good:"#137a4b",goodSoft:"#dcf5e8"};
  const tone = {crit:[C.crit,C.critSoft],warn:[C.warn,C.warnSoft],good:[C.good,C.goodSoft]}[d.tone], sevTone = s => s==="Critical" ? [C.crit,C.critSoft] : s==="Major" ? [C.warn,C.warnSoft] : s==="Verify" ? [C.blue,C.blueSoft] : [C.muted,C.soft];
  const sevSay = s => s==="Verify" ? "To verify" : s, nth = checkNo(sh), date = fmtD(run ? run.date : today());
  const h2 = (t, top) => ({text:t, fontSize:12.5, bold:true, headlineLevel:1, margin:[0, top == null ? 18 : top, 0, 7]});
  const plain = {hLineWidth:()=>0, vLineWidth:()=>0, paddingLeft:()=>0, paddingRight:()=>0, paddingTop:()=>2, paddingBottom:()=>2};
  const lined = {hLineWidth:(i,node)=>i===0 || i===node.table.body.length ? 0 : .6, vLineWidth:()=>0, hLineColor:()=>C.line, paddingLeft:()=>6, paddingRight:()=>6, paddingTop:()=>6, paddingBottom:()=>6, fillColor:i=>i===0 ? C.soft : null};
  const head = t => ({text:t, bold:true, fontSize:8.5, color:C.muted});
  const r = 44, circ = 2*Math.PI*r, sc = d.score == null ? 0 : Math.max(0, Math.min(100, d.score));
  const ring = `<svg xmlns="http://www.w3.org/2000/svg" width="112" height="112" viewBox="0 0 112 112"><circle cx="56" cy="56" r="${r}" fill="#ffffff" stroke="${C.line}" stroke-width="10"/>${sc?`<circle cx="56" cy="56" r="${r}" fill="none" stroke="${tone[0]}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(sc/100*circ).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 56 56)"/>`:""}</svg>`;
  const c = d.counts, tiles = [["Critical",c.Critical,"Stops the file"],["Major",c.Major,"Fix before sending"]].concat(c.Verify?[["Verify",c.Verify,"A person has to check"]]:[], [["Minor",c.Minor,"Good to fix"]]);
  const cl = sh.kind==="book" ? [bookScore().clean, bookScore().total, "blogs and tabs with no serious problem"] : [(sh.results||[]).filter(x=>verdict(x)==="pass" || x.done).length, (sh.results||[]).length, "items with no serious problem"];
  if(cl[1] > 1) tiles.push(["Clean", `${cl[0]} of ${cl[1]}`, cl[2]]);
  const by = new Map(); open.forEach(i => { const name = i.check ? ckName(i.check) : i.sev==="Verify" ? "Not checked yet" : "Other remarks", o = by.get(name) || {name, n:0, rank:9, sev:i.sev}; o.n++; if(SEV_RANK[i.sev] < o.rank){ o.rank = SEV_RANK[i.sev]; o.sev = i.sev; } by.set(name, o); });
  const most = [...by.values()].sort((x,y)=>(y.n-x.n) || (x.rank-y.rank)).slice(0,5), mx = most.length ? most[0].n : 1;
  const row = (i,k,dim) => [{text:String(k+1), color:C.muted}, {text:sevSay(i.sev), bold:true, color:dim?C.muted:sevTone(i.sev)[0]},
    {stack:[{text:T(i.group), bold:true}].concat(i.where?[{text:T(i.where), color:C.muted, fontSize:8.5, margin:[0,2,0,0]}]:[])},
    {stack:[{text:T(i.problem), color:dim?C.muted:C.ink}].concat(i.fix && !dim?[{text:[{text:"Do this: ", bold:true}, T(i.fix)], margin:[0,4,0,0]}]:[], [{text:(i.src==="rule"?"Rule":"AI review") + (i.check && ckName(i.check)!==i.check ? ": " + T(ckName(i.check)) : ""), fontSize:7.5, color:C.muted, margin:[0,4,0,0]}])}];
  const table = (list, dim) => ({table:{headerRows:1, dontBreakRows:true, widths:[18,46,140,"*"], body:[[head("No."),head("Level"),head("Where"),head(dim?"Problem":"Problem and what to do")]].concat(list.map((i,k)=>row(i,k,dim)))}, layout:lined});
  const content = [
    {text:"QC report", color:C.muted, bold:true, fontSize:9.5},
    {text:T(sh.name), fontSize:21, bold:true, margin:[0,2,0,5]},
    {text:[{text:"Client  ", color:C.muted}, {text:T(sh.client), bold:true}, {text:"      Checked  ", color:C.muted}, {text:T(date) + (run && run.by ? " by " + T(run.by) : ""), bold:true}].concat(nth > 1 ? [{text:"      Check  ", color:C.muted}, {text:`${nth} of this file`, bold:true}] : []), margin:[0,0,0,12]},
    {table:{widths:[66,"*"], body:[[
        {stack:[{svg:ring, width:62}, {text:d.score == null ? "n/a" : String(d.score), alignment:"center", bold:true, fontSize:17, margin:[0,-46,0,0]}, {text:"out of 100", alignment:"center", fontSize:6, color:C.muted, margin:[0,-1,0,21]}], fillColor:tone[1], margin:[10,10,0,6]},
        {stack:[{text:d.label.toUpperCase(), bold:true, fontSize:9, color:tone[0], characterSpacing:.6}, {text:d.headline, bold:true, fontSize:18, margin:[0,2,0,3]}, {text:T(d.why), color:C.ink}], fillColor:tone[1], margin:[10,13,10,8]}]]}, layout:{hLineWidth:()=>0, vLineWidth:()=>0, paddingLeft:()=>0, paddingRight:()=>0, paddingTop:()=>0, paddingBottom:()=>0}},
    {table:{widths:tiles.map(()=>"*"), body:[tiles.map(t=>{ const col = t[0]==="Clean" ? C.good : sevTone(t[0])[0]; return {stack:[{text:String(t[1]), fontSize:19, bold:true, color:t[0]==="Clean" ? C.ink : t[1] ? col : C.muted}, {text:sevSay(t[0]), bold:true}, {text:t[2], color:C.muted, fontSize:8}], margin:[8,7,8,7], border:[false,true,false,false], borderColor:[C.line,col,C.line,C.line], fillColor:C.soft}; })]}, layout:{hLineWidth:i=>i===0?2.5:0, vLineWidth:()=>0, paddingLeft:()=>0, paddingRight:()=>0, paddingTop:()=>0, paddingBottom:()=>0}, margin:[0,10,0,0]}
  ];
  if(most.length > 1) content.push(h2("Checks that failed most"), {table:{widths:[190,"*",22], body:most.map(m=>[{text:T(m.name)}, {canvas:[{type:"rect", x:0, y:3, w:300, h:6, r:3, color:C.soft}, {type:"rect", x:0, y:3, w:Math.max(8, Math.round(m.n/mx*300)), h:6, r:3, color:sevTone(m.sev)[0]}]}, {text:String(m.n), bold:true, alignment:"right"}])}, layout:plain});
  if(b && (b.state || b.pattern || b.prevent)) content.push(h2("The reviewer's read"), {table:{widths:[120,"*"], body:[["Where it stands",b.state],["The pattern behind it",b.pattern],["How to stop it next time",b.prevent]].filter(x=>x[1]).map(x=>[{text:x[0], color:C.muted, bold:true}, {text:T(x[1])}])}, layout:plain},
    {text:"An AI's judgement from the problems below. Weigh it against what you know of the account.", color:C.muted, fontSize:8, margin:[0,4,0,0]});
  content.push(h2(open.length ? `Problems to fix (${open.length})` : "Problems to fix"), open.length ? table(open, false) : {text:"Nothing is open.", color:C.muted});
  if(done.length) content.push(h2(`Resolved (${done.length})`), table(done, true));
  if(qs.length) content.push(h2("What the client may ask"), ...qs.map((q,i)=>({unbreakable:true, margin:[0,0,0,9], stack:[{text:`${i+1}. ${T(q.question)}`, bold:true}, {text:T([q.about,q.why].filter(Boolean).join(" · ")), color:C.muted, fontSize:8.5, margin:[0,2,0,2]}].concat(q.answer?[{text:[{text:"Answer to have ready: ", bold:true}, T(q.answer)]}]:[], q.fix?[{text:[{text:"Or change the file: ", bold:true}, T(q.fix)], margin:[0,2,0,0]}]:[])})));
  content.push({unbreakable:true, stack:[h2("Sign-off"), {table:{widths:["*","*","*"], body:[LEVELS.map((l,i)=>({stack:[{text:`${i+1}. ${l[1]}`, bold:true}, {text:SIGN_SAY[l[0]], color:C.muted, fontSize:8, margin:[0,2,0,8]}, ap[l[0]] ? {text:[{text:"Signed by ", color:C.muted}, {text:T(ap[l[0]].by), bold:true}, {text:" on " + T(fmtD(ap[l[0]].at)), color:C.muted}]} : {text:"Not signed yet", color:C.muted}], margin:[8,8,8,8], fillColor:ap[l[0]] ? C.goodSoft : C.soft}))]}, layout:{hLineWidth:()=>0, vLineWidth:i=>i===1||i===2?4:0, vLineColor:()=>"#ffffff", paddingLeft:()=>0, paddingRight:()=>0, paddingTop:()=>0, paddingBottom:()=>0}}]});
  content.push({text:`How this was checked: ${sh.mode==="ai"?"fixed rules and an AI review ran.":"fixed rules ran. The AI review did not run."} A problem marked “Rule” is the same every time. One marked “AI review” is a reviewer's judgement, so check it if you disagree.`, color:C.muted, fontSize:8, margin:[0,14,0,0]});
  return {pageSize:"A4", pageMargins:[36,62,36,46], pageBreakBefore:(node, after) => node.headlineLevel === 1 && after.filter(n => n.startPosition && n.startPosition.top < 790).length < 2, info:{title:T(`QC report: ${sh.client}, ${sh.name}`), author:"GARUD"}, content,
    header:() => ({stack:[{table:{widths:["*","auto"], body:[[{text:"GARUD", color:"#ffffff", bold:true, fontSize:13, margin:[63,13,0,11], fillColor:C.navy}, {text:"Quality check before the client sees it", color:"#b9bfee", fontSize:8.5, margin:[0,17,36,11], fillColor:C.navy}]]}, layout:{hLineWidth:()=>0, vLineWidth:()=>0, paddingLeft:()=>0, paddingRight:()=>0, paddingTop:()=>0, paddingBottom:()=>0}},
      {canvas:[{type:"rect", x:36, y:-29, w:19, h:19, r:5, color:"#ffe45c"}]}, {text:"P", bold:true, fontSize:12, color:C.ink, absolutePosition:{x:41.8, y:13.5}}]}),
    footer:(page, pages) => ({columns:[{text:T(`${sh.client} · ${sh.name} · ${date}`), color:C.muted, fontSize:8}, {text:`Page ${page} of ${pages}`, alignment:"right", color:C.muted, fontSize:8}], margin:[36,16,36,0]}),
    defaultStyle:{font:"Roboto", fontSize:9.5, color:C.ink, lineHeight:1.2}}; }
async function downloadPdf(btn){ const sh = S.sheet, old = btn.textContent; btn.disabled = true; btn.textContent = "Building the PDF...";
  try{ const dd = pdfDoc();
    if(!dd){ printReport(); toast("This report has text the PDF font cannot draw, so the print window opened instead. Choose “Save as PDF” there."); }
    else { await loadPdf(); const blob = await new Promise((res,rej) => { const t = setTimeout(() => rej(new Error("it took too long")), 45000); try{ window.pdfMake.createPdf(dd).getBlob(x => { clearTimeout(t); res(x); }); }catch(e){ clearTimeout(t); rej(e); } });
      downloadBytes(fileSafe(reportName(sh)) + ".pdf", blob, "application/pdf"); toast("PDF downloaded."); }
  }catch(e){ setStatus("#reportStatus", `The PDF could not be built: ${e.message}. Use More, then Print, and choose “Save as PDF”.`); }
  btn.disabled = false; btn.textContent = old; }
function printReport(){ const shut = [...document.querySelectorAll("#allFind, #byRow, details.safe")].filter(d=>d.tagName==="DETAILS" && !d.open); shut.forEach(d => { d.open = true; });
  window.print(); setTimeout(() => shut.forEach(d => { d.open = false; }), 800); }
function copyText(text, btn, done){ const old = btn.textContent; const ok = () => { btn.textContent = done; setTimeout(()=>{ btn.textContent = old; }, 1600); }, no = () => { btn.textContent = "Copy failed"; };
  try{ navigator.clipboard.writeText(text).then(ok, no); }catch(e){ no(); } }
function downloadFile(name, text, type){ const a = document.createElement("a"), url = URL.createObjectURL(new Blob(["﻿" + text], {type}));
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url), 2000); }
const reportName = sh => `${sh.client} ${sh.name}${/\bQC\b/i.test(sh.name||"") ? " report" : " QC report"}`;
const fileSafe = s => String(s||"report").replace(/[^A-Za-z0-9 ._-]+/g," ").replace(/\s+/g," ").trim().slice(0,60) || "report";

/* ---------- import ---------- */
function textToAoa(t){ const lines = t.split(/\r?\n/);
  if(lines[0].includes("\t")) return lines.map(l=>l.split("\t"));
  if(window.XLSX){ const wb = XLSX.read(t,{type:"string"}); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:false}); }
  return lines.map(l=>l.split(",")); }
// One worksheet as rows. Where a cell is linked text or a file chip, the address behind it is added to the cell.
// base: the workbook's own address. A link to another tab of the same workbook ("#gid=12" or "#'Tab name'!A1") is turned into a full address the server can open.
// FILLS: the cell colours of every row read from an Excel or Google Sheets copy, keyed by the row's text, so the
// backlinks QC can compare a row's colour with its status. A CSV copy carries no colours; then there are none.
const FILLS = new Map();
function keepFills(ws, aoa){ try{ const rg = XLSX.utils.decode_range(ws["!ref"]); aoa.forEach((r,i) => { const k = rowKey(r); if(!k) return; const out = [];
    r.forEach((_,j) => { const c = ws[XLSX.utils.encode_cell({r:rg.s.r+i, c:rg.s.c+j})], f = c && c.s && c.s.patternType && c.s.patternType !== "none" && c.s.fgColor;
      out[j] = f ? (f.rgb ? String(f.rgb).slice(-6).toUpperCase() : f.theme != null ? `theme${f.theme}:${f.tint||0}` : "") : ""; });
    if(out.some(Boolean)) FILLS.set(k, out); }); }catch(e){ /* no range or no styles */ } }
function wsAoa(ws, base){ const aoa = XLSX.utils.sheet_to_json(ws,{header:1,raw:false,defval:"",blankrows:true});
  const full = t => { if(/^https?:\/\//i.test(t)) return t; if(!base || t[0] !== "#") return "";
    if(/^#gid=\d+/.test(t)) return base + "/edit" + t; const m = t.slice(1).match(/^'((?:[^']|'')+)'!|^([^!]+)!/); return m ? base + "/edit#sheet=" + encodeURIComponent((m[1]||m[2]).replace(/''/g,"'")) : ""; };
  try{ const rg = XLSX.utils.decode_range(ws["!ref"]); Object.keys(ws).forEach(k => { const c = ws[k]; if(k[0]==="!" || !c || !c.l) return; const t = full(String(c.l.Target||"")); if(!t) return;
    const a = XLSX.utils.decode_cell(k), row = aoa[a.r-rg.s.r]; if(!row) return; const i = a.c-rg.s.c, cur = String(row[i]==null?"":row[i]); if(!/https?:\/\//i.test(cur)) row[i] = (cur ? cur+" " : "") + t; }); }catch(e){ /* an empty sheet has no range */ }
  keepFills(ws, aoa); return aoa; }
const rowKey = r => (r||[]).map(c=>String(c==null?"":c).replace(/https?:\/\/\S+/g,"").trim()).filter(Boolean).join("|");
// like: the header row of the tab the person meant, used to find that tab in a workbook with several.
function bytesToAoa(bytes, like, base){ if(!window.XLSX) return textToAoa(new TextDecoder().decode(bytes));
  const wb = XLSX.read(bytes,{type:"array",cellStyles:true}), all = wb.SheetNames.map(n=>wsAoa(wb.Sheets[n], base));
  return like ? all.find(a => a.slice(0,12).some(r => rowKey(r) === like)) || [] : all[0] || []; }
// Reads files out of a zip with the browser's own decompressor. Word and PowerPoint files are zips.
async function unzip(bytes, want){ const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = {}; let e = bytes.length - 22;
  while(e >= 0 && dv.getUint32(e,true) !== 0x06054b50) e--; if(e < 0) return out;
  const n = dv.getUint16(e+10,true); let p = dv.getUint32(e+16,true);
  for(let i = 0; i < n && dv.getUint32(p,true) === 0x02014b50; i++){ const method = dv.getUint16(p+10,true), size = dv.getUint32(p+20,true), nl = dv.getUint16(p+28,true), el = dv.getUint16(p+30,true), cl = dv.getUint16(p+32,true), off = dv.getUint32(p+42,true);
    const name = new TextDecoder().decode(bytes.subarray(p+46,p+46+nl)); p += 46+nl+el+cl; (out.__names = out.__names || []).push(name); if(!want(name)) continue;
    const start = off + 30 + dv.getUint16(off+26,true) + dv.getUint16(off+28,true), data = bytes.subarray(start, start+size);
    out[name] = method === 0 ? new TextDecoder().decode(data) : await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text(); }
  return out; }
const xmlText = v => v.replace(/<[^>]+>/g,"").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&");
// A Word or PowerPoint file as plain lines, headings marked "H2: text". Returns null for any other kind of file.
async function officeDoc(bytes, title){ if(bytes[0] !== 0x50 || bytes[1] !== 0x4b) return null;
  const z = await unzip(bytes, n => /^word\/(document\.xml|_rels\/document\.xml\.rels|header\d*\.xml)$|^ppt\/slides\/slide\d+\.xml$|^ppt\/slide(Masters\/slideMaster|Layouts\/slideLayout)\d+\.xml$/.test(n)), lines = [];
  if(z["word/document.xml"]){ const rels = {}; (z["word/_rels/document.xml.rels"]||"").replace(/<Relationship\b[^>]*>/g, m => { const id = (m.match(/\bId="([^"]+)"/)||[])[1], t = xmlText((m.match(/\bTarget="([^"]+)"/)||[])[1]||""); if(id && /^https?:/i.test(t)) rels[id] = t; return ""; });
    const para = x => { const style = (x.match(/<w:pStyle\b[^>]*w:val="([^"]+)"/)||[])[1]||"", lvl = /^Title$/i.test(style) ? "1" : (style.match(/^Heading\s?([1-6])$/i)||[])[1];
      const t = (x.replace(/<w:hyperlink\b[^>]*r:id="([^"]+)"[^>]*>([\s\S]*?)<\/w:hyperlink>/g, (m,id,inner) => inner + (rels[id] ? `<w:t> (${rels[id].replace(/&/g,"&amp;")})</w:t>` : "")).replace(/<w:(tab|br)\/>/g,"<w:t> </w:t>").match(/<w:t\b[^>]*>[\s\S]*?<\/w:t>/g)||[]).map(xmlText).join("").replace(/\s+/g," ").trim();
      return !t ? "" : lvl ? `H${lvl}: ${t}` : (/<w:numPr>/.test(x) ? "- " : "") + t; };
    z["word/document.xml"].replace(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/g, blk => { if(blk.startsWith("<w:tbl>")) (blk.match(/<w:tr\b[\s\S]*?<\/w:tr>/g)||[]).forEach(tr => { const cells = (tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g)||[]).map(tc => (tc.match(/<w:p\b[\s\S]*?<\/w:p>/g)||[]).map(para).filter(Boolean).join(" ")); if(cells.some(Boolean)) lines.push(cells.join(" | ")); });
      else { const l = para(blk); if(l) lines.push(l); } return ""; });
  } else { const slides = Object.keys(z).map(n => [Number((n.match(/slide(\d+)\.xml$/)||[])[1]), z[n]]).filter(x => x[0]).sort((a,b)=>a[0]-b[0]); if(!slides.length) return null;
    slides.forEach(([n,xml]) => { lines.push(`H2: Slide ${n}`); (xml.match(/<a:p\b[\s\S]*?<\/a:p>/g)||[]).forEach(x => { const t = (x.match(/<a:t\b[^>]*>[\s\S]*?<\/a:t>/g)||[]).map(xmlText).join("").replace(/\s+/g," ").trim(); if(t) lines.push(t); }); }); }
  if(!lines.length) return null; const src = docSrc(title, lines.join("\n")), names = z.__names || [], word = Boolean(z["word/document.xml"]), xml = re => Object.keys(z).filter(n=>re.test(n)).map(n=>z[n]).join(" "), pic = /<a:blip|<v:imagedata|<p:pic\b/;
  src.format = {kind: word ? "Word" : "PowerPoint", images: names.filter(n=>/^(word|ppt)\/media\//.test(n)).length, logo: word ? pic.test(xml(/^word\/header/)) : pic.test(xml(/^ppt\/slide(Masters|Layouts)\//)) || pic.test(z["ppt/slides/slide1.xml"] || ""),
    fonts: [...new Set(((word ? z["word/document.xml"] : xml(/^ppt\/slides\//)).match(word ? /w:ascii="[^"]+"/g : /typeface="[^"+][^"]*"/g) || []).map(m=>m.replace(/^[^"]*"|"$/g,"")))]};
  return src; }
// A PDF as plain lines, with a "[Page n]" line where each page starts. Big type becomes a heading, so the checks can find sections.
// pdf.js is loaded only when a PDF is opened. Fonts are never evaluated as code (isEvalSupported:false).
let pdfjsReady = null;
const loadPdfjs = () => pdfjsReady || (pdfjsReady = import(new URL("vendor/pdfjs/pdf.min.js", location.href).href).then(m => { m.GlobalWorkerOptions.workerSrc = new URL("vendor/pdfjs/pdf.worker.min.js", location.href).href; return m; }).catch(e => { pdfjsReady = null; throw e; }));
const isPdf = bytes => bytes && bytes.length > 4 && bytes[0]===0x25 && bytes[1]===0x50 && bytes[2]===0x44 && bytes[3]===0x46;
const PDF_PAGE_CAP = 80;
let PDF_FILE = null; // the last PDF opened, kept for the design check
async function pdfDoc(bytes, title){ if(!isPdf(bytes)) return null; PDF_FILE = bytes.slice();
  const lib = await loadPdfjs(), pdf = await lib.getDocument({data: bytes.slice(), isEvalSupported:false, disableFontFace:true}).promise;
  const lines = [], pages = Math.min(pdf.numPages, PDF_PAGE_CAP), sizes = [], perPage = [];
  for(let n = 1; n <= pages; n++){ const page = await pdf.getPage(n), tc = await page.getTextContent(), rows = [];
    tc.items.forEach(it => { if(!it.str || !it.transform) return; const y = Math.round(it.transform[5]), h = Math.round(Math.hypot(it.transform[2], it.transform[3]) || it.height || 0);
      let r = rows.find(r => Math.abs(r.y - y) <= Math.max(2, h*0.4)); if(!r){ r = {y, h, parts:[]}; rows.push(r); } r.h = Math.max(r.h, h); r.parts.push([it.transform[4], it.str]); });
    rows.sort((a,b) => b.y - a.y).forEach(r => { r.text = r.parts.sort((a,b)=>a[0]-b[0]).map(p=>p[1]).join(" ").replace(/\s+/g," ").trim(); if(r.text) sizes.push(r.h); });
    let links = []; try{ links = (await page.getAnnotations()).filter(a => a.subtype==="Link" && /^https?:/i.test(a.url||"")).map(a => a.url); }catch(e){ /* no links */ }
    perPage.push({n, rows: rows.filter(r=>r.text), links}); }
  const body = sizes.slice().sort((a,b)=>a-b)[Math.floor(sizes.length/2)] || 10;
  perPage.forEach(pg => { lines.push(`[Page ${pg.n}]`);
    pg.rows.forEach(r => { const big = r.h >= body*1.6 ? 2 : r.h >= body*1.25 ? 3 : 0; lines.push(big && r.text.length < 140 ? `H${big}: ${r.text}` : r.text); });
    [...new Set(pg.links)].slice(0,40).forEach(u => lines.push(`Link: ${u}`)); });
  const textLines = lines.filter(l => !/^\[Page \d+\]$/.test(l));
  if(!textLines.length) return {scanned:true, pages:pdf.numPages};
  const src = docSrc(title, lines.join("\n")); src.pdf = {pages: pdf.numPages, read: pages};
  if(pdf.numPages > pages) src.truncated = true;
  return src; }
// Design check: pictures of up to 8 pages (first, last and evenly between), sent to the AI to look at.
const DESIGN_PAGES = 8, DESIGN_BUDGET = 1_500_000;
async function pagePictures(bytes){ const lib = await loadPdfjs(), pdf = await lib.getDocument({data: bytes.slice(), isEvalSupported:false}).promise, n = pdf.numPages;
  const pick = n <= DESIGN_PAGES ? Array.from({length:n},(_,i)=>i+1) : [...new Set(Array.from({length:DESIGN_PAGES},(_,i)=>1+Math.round(i*(n-1)/(DESIGN_PAGES-1))))];
  const shots = [];
  for(const no of pick){ const page = await pdf.getPage(no), v0 = page.getViewport({scale:1}), scale = Math.min(2, 1000 / Math.max(v0.width, v0.height*0.75)), v = page.getViewport({scale});
    const c = document.createElement("canvas"); c.width = Math.round(v.width); c.height = Math.round(v.height); const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0,0,c.width,c.height);
    await page.render({canvasContext:ctx, viewport:v}).promise; shots.push({page:no, canvas:c}); }
  let q = 0.7, out = [];
  for(let t = 0; t < 4; t++){ out = shots.map(x => ({page:x.page, data:x.canvas.toDataURL("image/jpeg", q).split(",")[1]})); if(out.reduce((a,x)=>a+x.data.length,0) <= DESIGN_BUDGET) break; q -= 0.15; }
  return {pages: out.filter(x => x.data.length <= 700000), total: n}; }
// The file as a PDF: the one that was opened, or Google's PDF copy of a linked Doc or Slides file.
async function designBytes(sh){ if(sh.src && sh.src.pdf && PDF_FILE) return PDF_FILE;
  if(/^https:\/\/docs\.google\.com\/(document|presentation)\//i.test(sh.link||"")){ const x = await api.fn("fetch-sheet", {url:sh.link, format:"pdf"}); const b = Uint8Array.from(atob(x.base64||""), c => c.charCodeAt(0)); return isPdf(b) ? b : null; }
  return null; }
async function designProblems(sh){ if(api.kind === "demo") return [];
  let bytes; try{ bytes = await designBytes(sh); }catch(e){ return [{sev:"Verify", tab:sh.name||"This file", where:"Whole file", check:"X12", src:"rule", done:false, kind:"other", rows:[], problem:`The pages could not be looked at: ${e.message}`, fix:"Upload the file as a PDF to have the design checked."}]; }
  if(!bytes) return [];
  const pics = await pagePictures(bytes); if(!pics.pages.length) return [];
  const b = brandOf(sh.client), facts = [b.site ? `Website: ${b.site}` : "", b.terms ? `Brand names: ${b.terms}` : "", b.rivals ? `Competitors (their logos must not appear): ${b.rivals}` : "", pics.total > pics.pages.length ? `The file has ${pics.total} pages; ${pics.pages.length} are shown.` : ""].filter(Boolean).join("\n");
  const d = await api.fn("design-check", {pages:pics.pages, name:sh.name, client:sh.client, facts});
  sh.design = {looked: d.looked || pics.pages.map(p=>p.page), total: pics.total, summary: d.summary || "", mode: d.mode};
  if(d.mode !== "ai") return [];
  return (d.findings||[]).map(f => ({sev:f.severity, tab:sh.name||"This file", where:`Page ${f.page}`, check:"X12", src:"ai", done:false, kind:"other", rows:[], problem:f.problem, fix:f.fix||"Fix it in the file."})); }
// Any file Drive or the computer hands over: Word, PowerPoint or PDF. Returns null for anything else.
async function anyDoc(bytes, title){ if(isPdf(bytes)){ const d = await pdfDoc(bytes, title); if(d && d.scanned) throw new Error(`This PDF has ${plural(d.pages,"page","pages")} but no text in it, so it is probably a scan. Open it in Google Docs (which reads the text from the images) and paste that link.`); return d; }
  return officeDoc(bytes, title); }
// Many sheets spread one item over several rows: the title on the first row, more keywords and links on the rows under it.
// This folds each such group into one row, so one blog is one item.
function mergeBlocks(head, body){ const ti = head.findIndex(h=>/t+itle|ttile|topic|blog name/i.test(h) && !/meta|tag|check|count/i.test(h)), filled = body.filter(r=>r.some(Boolean)); if(ti < 0) return filled;
  const loose = filled.filter(r=>!r[ti]).length; if(loose < filled.length*0.15) return filled;
  const out = []; filled.forEach(r => { if(r[ti] || !out.length){ out.push(r.slice()); return; } const top = out[out.length-1]; r.forEach((v,i) => { if(v) top[i] = ((top[i] ? top[i] + "\n" : "") + v).slice(0,1500); }); });
  return out; }
function fileToAoa(file){ return new Promise((resolve,reject) => { const r = new FileReader();
  r.onload = () => { try{ resolve(bytesToAoa(new Uint8Array(r.result))); }catch(e){ reject(new Error("That file could not be read. Save it as CSV or .xlsx and try again.")); } };
  r.onerror = () => reject(new Error("That file could not be read."));
  r.readAsArrayBuffer(file); }); }
// A client typed a little differently from one that exists ("go stop" for "goSTOPS") would split its history in two.
const normName = s => String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"").replace(/s$/,"");
function editDist(a, b){ let prev = Array.from({length:b.length+1},(_,i)=>i); for(let i = 1; i <= a.length; i++){ const cur = [i]; for(let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j]+1, cur[j-1]+1, prev[j-1]+(a[i-1]===b[j-1]?0:1)); prev = cur; } return prev[b.length]; }
// The client that v was probably meant to be. A name already on record is left alone unless its twin has at least as much history.
function nearClient(v){ const n = normName(v), mine = S.clients.includes(v); if(n.length < 3) return "";
  const twin = S.clients.find(c => { if(c === v) return false; const m = normName(c); return m === n || (Math.min(m.length,n.length) >= 5 && editDist(m,n) <= 1); }) || "";
  return twin && (!mine || runsFor(twin).length >= runsFor(v).length) ? twin : ""; }
const clientHint = v => { const c = nearClient(v); if(!c) return ""; const use = `<button type="button" class="link" data-act="useClient" data-id="${esc(c)}">Use ${esc(c)}</button>`;
  return S.clients.includes(v) ? `“${esc(v)}” and “${esc(c)}” look like the same client, so its history is split in two. ${use}, or <a href="#history">merge them under Clients</a>.` : `Did you mean <b>${esc(c)}</b>? It is already in your clients, with its history. ${use}`; };
// A file name as a person would write it: no extension, no underscores.
const niceName = s => String(s||"").replace(/\.[A-Za-z0-9]{2,5}$/,"").replace(/_+/g," ").replace(/\s+/g," ").replace(/\s+([,.])/g,"$1").trim().slice(0,80);
const cellOf = (r,i) => i<0 ? "" : String(r[i]==null?"":r[i]).trim();
function setRows(rows, note, extra){ const sh = S.sheet; S.sheet = Object.assign({client:sh.client,name:sh.name,baseUrl:sh.baseUrl,link:"",sample:false,rows:rows.map((r,k)=>Object.assign({id:k+1},r)),results:null,mode:"",runId:null}, extra||{}); S.importNote = note || ""; }
function importAoa(aoa, extra){ aoa = (aoa||[]).filter(r=>r && r.some(c=>String(c==null?"":c).trim()));
  if(aoa.length<2) return "No rows found. The sheet needs a header row and at least one row under it.";
  const head = Array.from(aoa[0], c=>String(c==null?"":c)), used = new Set();
  const find = re => { const i = head.findIndex((h,j)=>!used.has(j) && re.test(h)); if(i>=0) used.add(i); return i; };
  const iSnap = find(/evidence|heading|snapshot|page text|content/i), iSes = find(/session|click|traffic|visit/i), iRec = find(/recommend|action|suggest|fix/i),
        iFlag = find(/flag|issue|remark|observation|finding|problem|comment/i), iUrl = find(/url|link|page|blog/i);
  // A QC sheet of flags has real addresses in its URL column and written problems in its flag column.
  // Anything else (a tracker, a blog list, a strategy) is read in its own layout instead.
  const share = (i,ok) => { const v = aoa.slice(1).map(r=>cellOf(r,i)).filter(Boolean); return v.length ? v.filter(ok).length / v.length : 0; };
  const flagSheet = iUrl>=0 && iFlag>=0 && share(iUrl, v=>/^(https?:\/\/\S+|\/\S*|[\w-]+(\.[\w-]+)+(\/\S*)?)$/i.test((v.match(/https?:\/\/\S+/)||[v])[0])) >= 0.6 && share(iFlag, v=>!/https?:\/\//i.test(v) && v.split(/\s+/).length >= 2) >= 0.6;
  if(!flagSheet){ const filled = r => r.filter(c=>String(c==null?"":c).trim()).length, top = aoa.slice(0,8), most = Math.max(...top.map(filled));
    const hi = Math.max(0, top.findIndex(r => filled(r) >= Math.max(2, most*0.6))), h = Array.from(aoa[hi], c=>String(c==null?"":c).trim());
    setAny({type:"table",head:h,body:mergeBlocks(h, aoa.slice(hi+1,hi+2001).map(r=>h.map((_,i)=>cellOf(r,i).slice(0,1500)))).slice(0,300)}, extra); return ""; }
  const urlOf = v => (v.match(/https?:\/\/\S+/)||[v])[0];
  const body = aoa.slice(1).filter(r=>cellOf(r,iUrl) && cellOf(r,iFlag));
  if(!body.length) return "No rows had both a URL and a flag.";
  const rows = body.slice(0,40).map(r=>({url:urlOf(cellOf(r,iUrl)),flag:cellOf(r,iFlag),rec:cellOf(r,iRec),snap:cellOf(r,iSnap),sessions:Number(cellOf(r,iSes).replace(/[^0-9.]/g,""))||0}));
  setRows(rows, `${body.length>40?`Using the first 40 of ${body.length} rows. `:""}${iSes<0?"No sessions column was found, so traffic risk cannot be measured unless you add Search Console clicks.":""}`.trim(), extra);
  return ""; }
async function importLink(){ const input = $("#impLink"), btn = $("#linkBtn"), link = input.value.trim();
  if(!link){ setStatus("#impStatus","Paste the link to the sheet first."); input.focus(); return; }
  btn.disabled = true; btn.textContent = "Opening..."; setStatus("#impStatus","Opening the link.");
  const toBytes = b64 => { const bin = atob(b64), out = new Uint8Array(bin.length); for(let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };
  try{
    if(!/^https:\/\/(docs\.google\.com\/spreadsheets\/|drive\.google\.com\/|[a-z0-9-]+\.sharepoint\.com\/|1drv\.ms\/|onedrive\.live\.com\/)/i.test(link)){ // a Google Doc, Slides file or web page
      const gfile = (link.match(/^https:\/\/docs\.google\.com\/(?:document|presentation)\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{20,})/)||[])[1], uploaded = gfile && /[?&]rtpof=true/.test(link);
      // A Word or PowerPoint file that was uploaded to Drive: take the file itself, so the logo and font checks can run.
      const asFile = async () => { const x = await api.fn("fetch-sheet",{url:link}), o = await anyDoc(toBytes(x.base64), ""); if(!o) throw new Error("This file could not be read. Download it and drop it on this page instead."); setAny(o, {link}); if(!S.sheet.name && x.name) S.sheet.name = niceName(x.name); afterImport(); toast("File opened."); };
      if(uploaded){ try{ await asFile(); return; }catch(e){ /* fall back to reading it as a Google file */ } }
      let d; try{ d = await api.fn("qc",{step:"read",url:link}); }catch(e){ if(gfile && !uploaded){ try{ await asFile(); return; }catch(e2){ /* show the first error */ } } throw e; }
      if(!d || !d.text) throw new Error("The server returned an unexpected reply.");
      setAny({type:"doc",title:d.title||"",text:d.text,headings:(d.headings||[]).map(h=>h.text),words:d.words||0,truncated:Boolean(d.truncated)},{link});
      if(!S.sheet.name && d.title) S.sheet.name = d.title.replace(/ - Google (Docs|Slides)$/,"").slice(0,80);
      afterImport(); toast("Link opened."); return; }
    const data = await api.fn("fetch-sheet",{url:link});
    if(!data || !data.base64) throw new Error("The server returned an unexpected reply.");
    // The file's own name in Drive becomes the file name here, unless one was typed. A sheet's CSV copy is named "Title - Tab".
    const fname = niceName(/\.csv$/i.test(data.name||"") && data.kind==="sheet" ? String(data.name).replace(/ - [^-]+\.csv$/i,"") : data.name), named = () => { if(!S.sheet.name && fname) S.sheet.name = fname; };
    const bytes = toBytes(data.base64);
    const base = (link.match(/^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/[^/]+/)||[""])[0].replace(/\/u\/\d+/,"");
    const office = /csv|text\/plain/i.test(data.contentType||"") ? null : await anyDoc(bytes, "");
    if(office){ setAny(office, {link}); named(); afterImport(); toast("File opened."); return; }
    if(!/csv|text\/plain/i.test(data.contentType||"") && window.XLSX){ let tabs = []; try{ tabs = bookTabs(bytes, base); }catch(e){ /* not a workbook */ } if(tabs.length >= 3){ setBook(tabs, {link}); named(); render(); toast(`${tabs.length} tabs read.`); return; } }
    const aoa = /csv|text\/plain/i.test(data.contentType||"") ? textToAoa(new TextDecoder().decode(bytes)) : bytesToAoa(bytes, "", base);
    const err = importAoa(aoa, {link});
    if(err){ btn.disabled = false; btn.textContent = "Open it"; setStatus("#impStatus", err); return; }
    // A CSV copy of a sheet drops the address behind linked text and file chips. An Excel copy keeps it.
    if(S.sheet.kind==="any" && linksLost(S.sheet.src)){ setStatus("#impStatus","Reading the links inside the sheet.");
      try{ const x = await api.fn("fetch-sheet",{url:link,format:"xlsx"}), aoa2 = bytesToAoa(toBytes(x.base64), rowKey(S.sheet.src.head), base); if(aoa2.length > 1) importAoa(aoa2, {link}); }catch(e){ /* keep the first copy */ } }
    named(); afterImport(); toast("Sheet opened.");
  }catch(e){ btn.disabled = false; btn.textContent = "Open it"; setStatus("#impStatus", e.message); }
}
const normPath = u => { let p = String(u||"").trim(); try{ p = new URL(p, "https://x.invalid").pathname; }catch(e){} return p.replace(/\/+$/,"") || "/"; };
function mergeGsc(aoa){ aoa = (aoa||[]).filter(r=>r && r.length);
  if(aoa.length<2) return "The export has no rows.";
  const head = Array.from(aoa[0], c=>String(c==null?"":c)), iUrl = head.findIndex(h=>/page|url|landing/i.test(h)), iClk = head.findIndex(h=>/click|session/i.test(h));
  if(iUrl<0 || iClk<0) return "Could not find a page column and a clicks column in the export.";
  const map = {}; aoa.slice(1).forEach(r => { const k = normPath(cellOf(r,iUrl)); if(k) map[k] = (map[k]||0) + (Number(cellOf(r,iClk).replace(/[^0-9.]/g,""))||0); });
  let hit = 0; S.sheet.rows.forEach(r => { const v = map[normPath(r.url)]; if(v != null){ r.sessions = v; hit++; } });
  S.sheet.results = null; S.sheet.runId = null;
  S.importNote = `Matched ${hit} of ${S.sheet.rows.length} rows to the Search Console export. Sessions now show clicks from that export.`;
  return ""; }

async function addCheck(){ const text = $("#ckText").value.trim(), client = $("#ckClient").value || "a client", btn = $("#ckBtn"); if(!text) return;
  btn.disabled = true; btn.textContent = "Adding...";
  let name, how;
  try{ const o = await api.fn("make-check",{text}); name = String(o.name||"").trim(); how = String(o.how||"").trim(); if(!name || !how) throw new Error("bad"); }
  catch(err){ name = text.length > 60 ? text.slice(0,57)+"..." : text; how = "Fail if this happens again: " + text; }
  let n = 1; while(S.checks.some(c=>c.id==="C"+n)) n++;
  try{
    const row = await api.insert("checks",{code:"C"+n,name,how,type:"ai",origin:`Added after a client objection · ${client} · ${fmtD(today())}`,active:true});
    S.checks.push({id:row.code,dbid:row.id,name:row.name,how:row.how,type:row.type,origin:row.origin,on:row.active}); render(); toast("Check added. It runs on every sheet from now on.");
  }catch(e){ fail(e); }
}

/* ---------- auth + shell ---------- */
function authView(){ const tab = S.authTab, up = tab === "up", reset = tab === "reset";
  const form = reset ? `
      <h1>Reset your password</h1><p class="muted">Enter your work email. You will get a link to set a new password.</p>
      <label>Work email<input id="auEmail" type="email" autocomplete="email" required></label>
      <p class="small" id="authMsg" role="alert" style="min-height:18px;color:var(--crit)"></p>
      <button class="primary" type="submit" id="authBtn">Send the reset link</button>
      <p class="small"><button type="button" class="link" data-act="authTab" data-id="in">Back to sign in</button></p>` : `
      <h1>${up?"Create your account":"Sign in"}</h1>
      <div class="tabs"><button type="button" class="${up?"":"on"}" data-act="authTab" data-id="in">Sign in</button><button type="button" class="${up?"on":""}" data-act="authTab" data-id="up">Create account</button></div>
      ${up?`<label>Full name<input id="auName" autocomplete="name" required></label>
      <label>Role<select id="auRole"><option>SEO</option><option>Content</option><option>Account management</option><option>Delivery lead</option><option>Other</option></select></label>`:""}
      <label>Work email<input id="auEmail" type="email" autocomplete="email" required></label>
      <label>Password${up?" (at least 8 characters)":""}<input id="auPass" type="password" autocomplete="${up?"new-password":"current-password"}" required minlength="8"></label>
      ${up?`<label>Type the password again<input id="auPass2" type="password" autocomplete="new-password" required minlength="8"></label>`:""}
      <label style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="auShow" style="width:auto">Show password</label>
      <p class="small" id="authMsg" role="alert" style="min-height:18px;color:var(--crit)"></p>
      <button class="primary" type="submit" id="authBtn">${up?"Create account":"Sign in"}</button>
      ${!up && api.canReset?`<p class="small"><button type="button" class="link" data-act="authTab" data-id="reset">Forgot your password?</button></p>`:""}
      <p class="small muted">${api.kind==="local"?"Local version: accounts and data are stored on this computer, in data/db.json.":"Your team's runs, checks and history are shared with everyone who signs in."}</p>`;
  return `<div class="login">
    <section class="pitch"><div class="logo"><i aria-hidden="true"></i><span class="wm">GARUD</span></div>
      <div class="stack" style="gap:18px"><span class="eyebrow">Agency intelligence and operations</span><h1>See everything. <em>Miss nothing.</em></h1><p>Every blog list, strategy, audit and report is checked the same way before it is sent: against fixed rules, the live pages, the brief, and what this client complained about last time.</p></div>
      <div class="mock" aria-hidden="true"><div class="row"><span class="mono">Sample report · Blog strategy workbook</span><span class="decide" style="background:#c2261d;color:#fff">Blocked</span></div>
        <div class="row" style="justify-content:flex-start;gap:18px;flex-wrap:nowrap">${scoreRing(46,"false_flag",96)}<div class="stack" style="gap:7px"><span><b>6</b> critical problems caught before the client saw them</span><span><b>3</b> questions the client would ask, with answers</span><span><b>1</b> click to a PDF report and a corrected file</span></div></div></div>
      <div class="proof"><div><b>1</b><span>Add a link or drop a file</span></div><div><b>2</b><span>Rules and an AI reviewer check it</span></div><div><b>3</b><span>Fix, sign off, send</span></div></div>
    </section>
    <section class="signin">${api.kind==="demo"?`<div class="box"><h1>Preview workspace</h1><p class="muted">This preview runs in your browser with fictional clients and sheets. It shows how the hosted tool looks and works. It cannot open websites or Google links, so it uses the evidence written in the sheet.</p><button class="primary" type="button" data-act="demoEnter">Open the preview</button><p class="small muted">You enter as a sample user, Meera Nair. No email or password is asked for.</p></div>`:`<form class="box" id="authForm" novalidate>${form}</form>`}</section></div>`; }
const TITLES = {overview:"Dashboard",gate:"GARUD Shield",checks:"Checklist",history:"Clients",failures:"Repeat problems",guide:"Help"};
// A finished run must land on its own report. The AI's read arrives a moment later and re-renders the
// page, which loses the scroll, so the intent is held open for a second rather than fired once.
const goToReport = () => { S.toReport = Date.now() + 1800; };
function render(){
  if(!S.booted){ $("#root").innerHTML = `<p style="padding:24px" class="muted">Loading...</p>`; return; }
  if(!S.user){ $("#root").innerHTML = authView(); return; }
  const r = route(), pfOpen = processFailures().filter(p => (S.proc[p.key]||"Open") !== "Fixed").length;
  // Drawing the page again (after a box saves, a toggle, a refresh) must not move the person: same page, same
  // scroll, same box with the cursor where it was.
  const keep = S.drawnRoute === r ? holdPlace() : null; S.drawnRoute = r;
  const empty = r==="overview" && !S.runs.length;
  $("#root").innerHTML = `<div class="app">
    <aside class="rail"><div class="logo"><i aria-hidden="true"></i><span class="wm">GARUD</span></div>
      <nav>${NAV.map(n=>n[0][0]==="#"?`<span class="navsec">${esc(n[1])}</span>`:`<a href="#${n[0]}" class="${n[0]===r?"on":""}">${IC[n[0]]}<span>${TITLES[n[0]]}</span>${n[0]==="failures"&&pfOpen?`<span class="count">${pfOpen}</span>`:""}${n[0]==="today"&&window.opsBadge?(k=>k?`<span class="count">${k}</span>`:"")(window.opsBadge()):""}</a>`).join("")}</nav>
      <div class="railfoot">${lookPanel()}${S.aiOn==null?"":`<span class="pill ${S.aiOn?"good":"neutral"}" style="align-self:flex-start">AI checks: ${S.aiOn?"on":"off"}</span>`}<span>${api.kind==="demo"?"Preview, fictional data":api.kind==="local"?"Local workspace":"Team workspace"} · ${plural(S.clients.length,"client","clients")}</span><button type="button" data-act="refresh">Refresh data</button></div></aside>
    <div class="col"><header class="top"><h1>${TITLES[r]}</h1>
      <div class="tools">${r==="overview"&&S.clients.length?`<select id="filter" aria-label="Client filter"><option value="all">All clients</option>${S.clients.map(c=>`<option ${S.filter===c?"selected":""}>${esc(c)}</option>`).join("")}</select>`:""}
        ${r!=="gate"?`<a href="#gate"><button class="primary" type="button">Check a file</button></a>`:""}
        <span class="userchip"><span class="avatar">${esc(S.user.name.split(/\s+/).map(w=>w[0]||"").join("").slice(0,2).toUpperCase())}</span><span><b>${esc(S.user.name)}</b><br><span class="muted small">${esc(S.user.role||S.user.email)}</span></span></span>
        <button type="button" data-act="signout">Sign out</button></div></header>
      <main><div class="wrap">${S.error?`<div class="banner" role="alert"><span>${esc(S.error)}</span><button type="button" data-act="dismiss">Dismiss</button></div>`:""}
        ${S.recovery?`<form id="newPassForm" class="card noprint"><h2>Set a new password</h2><div class="grid g2"><label>New password (at least 8 characters)<input id="npPass" type="password" autocomplete="new-password" required minlength="8"></label><label>Type it again<input id="npPass2" type="password" autocomplete="new-password" required minlength="8"></label></div><div class="row"><span class="small" id="npMsg" role="alert" style="color:var(--crit)"></span><button class="primary" type="submit">Save the new password</button></div></form>`:""}
        ${empty?`<div class="card"><h2 style="font-size:24px">Welcome, ${esc(S.user.name.split(/\s+/)[0])}. <span class="hi">Nothing has been checked yet.</span></h2><p class="muted">Add anything your team is about to send: a blog list, a content strategy, meta tags, an audit, a report. The tool reads it in your own format, checks it and keeps the result here.</p><div><a href="#gate"><button class="primary" type="button">Check your first file</button></a></div></div>`:V[r]()}</div></main></div></div>`;
  if(keep) putBack(keep);
  { const nv = document.querySelector(".rail nav"), on = nv && nv.querySelector("a.on");
    if(on && nv.scrollWidth > nv.clientWidth) nv.scrollLeft = Math.max(0, on.offsetLeft - (nv.clientWidth - on.offsetWidth) / 2); }
  if(S.toReport && Date.now() < S.toReport) requestAnimationFrame(() => {
    const rp = $("#report"); if(rp && rp.scrollIntoView) rp.scrollIntoView({block:"start"}); });
  saveDraft();
}
// Where the person is on the page: the scroll of the main pane and the window, and the box that has focus.
function boxKey(el){ if(!el || el === document.body || !el.closest || !el.closest("#root")) return "";
  if(el.id) return "#" + CSS.escape(el.id);
  const d = el.dataset || {}, part = (k, v) => v == null ? "" : `[data-${k}="${CSS.escape(v)}"]`;
  return d.act ? el.tagName.toLowerCase() + part("act", d.act) + part("id", d.id) + part("client", d.client) : ""; }
function holdPlace(){ const m = document.querySelector("main"), a = document.activeElement, key = boxKey(a);
  let sel = null; try{ if(a && typeof a.selectionStart === "number") sel = [a.selectionStart, a.selectionEnd]; }catch(e){ /* not a text box */ }
  const typing = a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(checkbox|radio|file|button|submit)$/i.test(a.type || "") ? a.value : null;
  return {main: m ? m.scrollTop : 0, x: window.scrollX, y: window.scrollY, key, sel, typing}; }
function putBack(k){ const m = document.querySelector("main"); if(m) m.scrollTop = k.main; window.scrollTo(k.x, k.y);
  if(!k.key) return; const el = document.querySelector(k.key); if(!el || el.disabled) return;
  // What the person was typing and had not saved yet is theirs: the box keeps it.
  if(k.typing != null && "value" in el && el.value !== k.typing) el.value = k.typing;
  try{ el.focus({preventScroll:true}); if(k.sel && typeof el.setSelectionRange === "function") el.setSelectionRange(k.sel[0], k.sel[1]); }catch(e){ /* some inputs have no selection */ } }
function route(){ const h = location.hash.replace("#","").split("?")[0]; return V[h] ? h : V.today ? "today" : "gate"; }
// Google sends the person back with the code in the address; take it, then clean the address.
function googleHash(){ if(!/^#google\?/.test(location.hash)) return false;
  const q = new URLSearchParams(location.hash.slice(8));
  const run = () => S.user ? googleReturn(q) : setTimeout(run, 300); setTimeout(run, 300); return true; }
googleHash();
function setStatus(id, text){ const el = $(id); if(!el) return; el.textContent = text; if(id==="#impStatus") el.classList.toggle("err", Boolean(text) && !/^(Opening|Reading)/.test(text)); }
window.addEventListener("hashchange", () => { if(googleHash()) return; render(); const m = document.querySelector("main"); if(m) m.scrollTop = 0; });
async function enter(user){ S.user = user; S.booted = false; render(); await loadAll(); await loadGoogle(); if(api.kind !== "demo") loadKeys().then(render); loadDraft(); S.sheet.asking = false; S.aiOn = await api.aiOn(); S.booted = true;
  if(S.sheet.kind==="any" && !S.sheet.plan && S.sheet.src) understand(); else render(); }
async function submitAuth(){ const tab = S.authTab, up = tab === "up", msg = $("#authMsg"), btn = $("#authBtn"), email = $("#auEmail").value.trim();
  msg.style.color = "var(--crit)";
  if(tab === "reset"){
    if(!email){ msg.textContent = "Enter your email."; return; }
    btn.disabled = true;
    try{ await api.resetPassword(email); msg.style.color = "var(--good)"; msg.textContent = "If an account exists for that email, a reset link is on its way. Check your inbox."; }
    catch(e){ msg.textContent = e.message; }
    btn.disabled = false; return; }
  const password = $("#auPass").value;
  if(!email || !password || (up && !$("#auName").value.trim())){ msg.textContent = "Fill in every field."; return; }
  if(up && password.length < 8){ msg.textContent = "Use a password of at least 8 characters."; return; }
  if(up && password !== $("#auPass2").value){ msg.textContent = "The two passwords do not match."; return; }
  btn.disabled = true; msg.textContent = "";
  try{
    if(up){ const out = await api.signUp({email,password,name:$("#auName").value.trim(),role:$("#auRole").value});
      if(out.user) await enter(out.user); else { S.authTab = "in"; render(); $("#authMsg").style.color = "var(--good)"; $("#authMsg").textContent = out.message || "Account created. Sign in."; } }
    else await enter(await api.signIn(email,password));
  }catch(e){ btn.disabled = false; msg.textContent = e.message; }
}
async function submitNewPassword(){ const a = $("#npPass").value, b = $("#npPass2").value, msg = $("#npMsg");
  if(a.length < 8){ msg.textContent = "Use a password of at least 8 characters."; return; }
  if(a !== b){ msg.textContent = "The two passwords do not match."; return; }
  try{ await api.updatePassword(a); S.recovery = false; render(); }catch(e){ msg.textContent = e.message; } }

/* ---------- chart hover ---------- */
document.addEventListener("mousemove", ev => { const box = ev.target.closest && ev.target.closest(".chart"); document.querySelectorAll(".chart .tip").forEach(t => { if(!box || t.parentNode !== box){ t.hidden = true; const l = t.parentNode.querySelector(".xh"); if(l) l.setAttribute("visibility","hidden"); } });
  if(!box) return; const d = CH[box.dataset.chart]; if(!d) return; const svg = box.querySelector("svg"), rc = svg.getBoundingClientRect(), W = +box.dataset.w, L = +box.dataset.l, R = +box.dataset.r, n = d.labels.length;
  const sx = (ev.clientX - rc.left) / rc.width * W, i = n > 1 ? Math.max(0, Math.min(n-1, Math.round((sx-L)/((W-L-R)/(n-1))))) : 0, px = n > 1 ? L + i*(W-L-R)/(n-1) : L + (W-L-R)/2;
  const line = box.querySelector(".xh"); line.setAttribute("x1",px); line.setAttribute("x2",px); line.setAttribute("visibility","visible");
  const tip = box.querySelector(".tip"), rowsT = d.series.filter(s=>s.pts[i]!=null).sort((a,b)=>b.pts[i]-a.pts[i]);
  tip.innerHTML = `<b>${esc(d.labels[i])}</b>` + (rowsT.length ? rowsT.map(s=>`<div><span><i class="dot" style="background:${s.color}"></i>${esc(s.name)}</span><b>${s.pts[i]}%</b></div>`).join("") : `<div><span>No runs</span></div>`);
  tip.hidden = false; const left = px / W * rc.width; tip.style.left = (left > rc.width/2 ? left - tip.offsetWidth - 12 : left + 12) + "px"; tip.style.top = "8px"; });

/* ---------- events ---------- */
const blankSheet = () => ({client:"",name:"",baseUrl:"",link:"",sample:false,rows:[],results:null,mode:"",runId:null});
document.addEventListener("click", ev => { const b = ev.target.closest("[data-act]"); if(!b) return; const a = b.dataset.act, id = b.dataset.id, sh = S.sheet;
  if(a==="authTab"){ S.authTab = id; render(); }
  else if(a==="demoEnter"){ b.disabled = true; api.signIn().then(enter); }
  else if(a==="signout"){ api.signOut().finally(() => { S.user = null; S.recovery = false; S.sheet = blankSheet(); try{ sessionStorage.removeItem(DRAFT); }catch(e){} render(); }); }
  else if(a==="refresh"){ b.disabled = true; loadAll().then(render); }
  else if(a==="look"){ const [k,v] = id.split(":"); setLook(k, v); const d = b.closest("details"); const open = d && d.open; render(); if(open){ const n = document.querySelector("details.look"); if(n) n.open = true; } }
  else if(a==="dismiss"){ S.error = ""; render(); }
  else if(a==="runGate") runGate(b);
  else if(a==="runAny") runAny(b);
  else if(a==="runBook") runBook(b);
  else if(a==="askClient") askClient(b);
  else if(a==="fileRemove"){ const r0 = S.runs.find(r=>String(r.id)===id); if(!r0) return; if(b.dataset.sure !== "1"){ b.dataset.sure = "1"; b.textContent = "Click again to remove"; return; }
    const same = S.runs.filter(r=>r.client===r0.client && r.name.trim().toLowerCase()===r0.name.trim().toLowerCase()), ids = new Set(same.map(r=>r.id)); b.disabled = true;
    Promise.all(same.map(r=>api.update("runs", r.id, {mode:"removed"}))).then(() => { S.runs = S.runs.filter(r=>!ids.has(r.id)); render(); toast(`“${r0.name}” was taken off the dashboard.`); }).catch(e => { b.disabled = false; toast("Could not remove: " + e.message); }); }
  else if(a==="runRemove"){ b.disabled = true; api.update("runs", id, {mode:"removed"}).then(() => { S.runs = S.runs.filter(r=>String(r.id)!==id); render(); toast("Removed from history. The numbers no longer count it."); }).catch(e => { b.disabled = false; toast("Could not remove: " + e.message); }); }
  else if(a==="fbRemove"){ api.update("runs", id, {mode:"feedback-removed"}).then(() => { S.notes = (S.notes||[]).filter(n=>String(n.id)!==id); render(); toast("Removed."); }).catch(e => toast("Could not remove: " + e.message)); }
  else if(a==="revisedBook") revisedBook(b);
  else if(a==="revisedDoc") revisedDoc(b);
  else if(a==="reportXlsx") reportXlsx();
  else if(a==="wholeBook") wholeBook(b);
  else if(a==="itemDone"){ // one problem resolved: a finding of a workbook, or a remark or check on a row
    if(sh.kind==="book"){ const f = sh.findings[Number(id.slice(1))]; if(f) f.done = true; }
    else { const cut = id.indexOf(":"), x = sh.results.find(y=>String(y.id)===id.slice(0,cut)), k = id.slice(cut+1);
      if(x && k[0]==="r"){ const m = (x.remarks||[])[Number(k.slice(1))]; if(m) m.done = true; }
      else if(x){ x.ok = x.ok || {}; if(k==="off") Object.entries(x.res).forEach(([cid,r]) => { if(r.s==="skip" && OFF_RE.test(r.note||"")) x.ok[cid] = true; }); else x.ok[k.slice(1)] = true; } }
    saveRun(); render(); }
  else if(a==="copyRemarks"){ const x = sh.results.find(y=>String(y.id)===id), row = x && sh.rows.find(r=>r.id===x.id); if(x && row) copyText(remarksText(x,row), b, "Copied"); }
  else if(a==="openRun") openRun(id, b);
  else if(a==="approve"){ const why = signBlock(id); if(why){ setStatus("#reportStatus", why); return; } sh.approvals = sh.approvals || {}; sh.approvals[id] = {by:S.user.name, at:today()}; saveRun(); render(); toast(id==="L3" ? "All three have signed. Approved for the client." : "Signed."); signAlert(id); }
  else if(a==="togglePaste"){ S.showPaste = !S.showPaste; render(); }
  else if(a==="useClient"){ S.sheet.client = id; render(); }
  else if(a==="googleConnect"){ googleConnect(b); }
  else if(a==="googleForget"){ googleForget(b); }
  else if(a==="googleCheck"){ googleCheck(b); }
  else if(a==="toClient"){ S.histClient = b.dataset.client; location.hash = "#history"; }
  else if(a==="briefLoad"){ briefLoad(b); }
  else if(a==="alertTest"){ const c = S.histClient; b.disabled = true; b.textContent = "Sending...";
    teamAlert(c, `GARUD is connected to this channel for ${c}`, ["Alerts for this client will come here: a blocked file, the next person's turn to sign, and approval."]).then(ok => { b.disabled = false; b.textContent = "Send a test message"; if(ok) toast("Test message sent. Check the channel."); }); }
  else if(a==="projectCreate"){ projectCreate(b); }
  else if(a==="draftClear"){ S.draft = null; render(); }
  else if(a==="srcToggle"){ setSource(b.dataset.client || S.histClient, b.dataset.id, b.checked); }
  else if(a==="clientRemove"){ const name = S.histClient, id = S.clientIds[name]; if(!id) return;
    if(b.dataset.sure !== "1"){ b.dataset.sure = "1"; b.textContent = `Click again to remove ${name}`; return; } b.disabled = true;
    api.update("clients", id, {name:`[removed] ${name} ${Date.now().toString(36)}`})
      .then(async () => { if(S.sheet.client === name) S.sheet.client = ""; if(S.filter === name) S.filter = "all"; S.histClient = ""; await loadAll(); render(); toast(`${name} removed.`); })
      .catch(e => { b.disabled = false; setStatus("#removeStatus", "Could not remove: " + e.message); }); }
  else if(a==="mergeClient"){ const from = S.histClient, to = ($("#mergeInto")||{}).value, fromId = S.clientIds[from], toId = S.clientIds[to]; if(!fromId || !toId || from === to) return;
    if(b.dataset.sure !== "1"){ b.dataset.sure = "1"; b.textContent = `Click again to move it all into ${to}`; return; } b.disabled = true;
    Promise.all((S.rawRuns||[]).filter(x=>x.client_id===fromId).map(x=>api.update("runs", x.id, {client_id:toId})))
      .then(() => api.update("clients", fromId, {name:`[merged] ${from} ${Date.now().toString(36)}`}))
      .then(async () => { if(S.sheet.client === from) S.sheet.client = to; if(S.filter === from) S.filter = "all"; S.histClient = to; await loadAll(); render(); toast(`${from} is now part of ${to}.`); })
      .catch(e => { b.disabled = false; setStatus("#mergeStatus", "Could not merge: " + e.message); }); }
  else if(a==="loadSample"){ setRows(SAMPLE_ROWS, "Sample rows. They are fictional and have no live site, so the gate uses the evidence written in the sheet.", {sample:true,baseUrl:""}); if(!S.sheet.name) S.sheet.name = "Sample blog QC sheet"; if(!S.sheet.client) S.sheet.client = "Sample client"; render(); }
  else if(a==="dropFalse"){ const ids = sh.results.filter(x=>verdict(x)==="false_flag").map(x=>x.id), before = {rows:sh.rows, results:sh.results};
    sh.rows = sh.rows.filter(r=>!ids.includes(r.id)); sh.results = sh.results.filter(x=>!ids.includes(x.id)); if(S.reportFilter==="false_flag") S.reportFilter = "all"; syncRun(); render();
    toast(`${plural(ids.length,"false flag","false flags")} removed from the sheet.`, "Undo", () => { sh.rows = before.rows; sh.results = before.results; syncRun(); render(); }); }
  else if(a==="filter"){ S.reportFilter = id; render(); const el = (sh.kind==="book" || sh.kind==="any") && $("#allFind") || $("#report"); if(el && el.scrollIntoView) el.scrollIntoView({block:"start"}); }
  else if(a==="downloadClean"){ if(api.kind==="demo") copyText(clearedCsv(), b, "Copied"); else downloadFile(fileSafe(`${sh.client} ${sh.name} cleared rows`) + ".csv", clearedCsv(), "text/csv;charset=utf-8"); }
  else if(a==="markFixed"){ const x = sh.results.find(y=>String(y.id)===id); if(x) x.done = true; syncRun(); render(); }
  else if(a==="makeShare"){ b.disabled = true; b.textContent = "Making the link...";
    api.fn("make-share", shareSummary()).then(x => { sh.shareUrl = location.origin + "/s/" + x.token; sh.shareExp = x.expires; render(); toast("Client link ready."); })
      .catch(e => { b.disabled = false; b.textContent = "Share with client"; toast(e.message); }); }
  else if(a==="copyShare") copyText(sh.shareUrl||"", b, "Copied");
  else if(a==="copyReport") copyText(sh.kind==="book" ? bookSummary() : sh.kind==="any" ? anySummary() : summaryText(), b, "Copied");
  else if(a==="downloadCsv"){ const csv = sh.kind==="book" ? bookCsv() : sh.kind==="any" ? anyCsv() : reportCsv(); if(api.kind==="demo") copyText(csv, b, "Copied"); else downloadFile(fileSafe(reportName(sh)) + ".csv", csv, "text/csv;charset=utf-8"); }
  else if(a==="printReport") printReport();
  else if(a==="downloadPdf") downloadPdf(b);
  else if(a==="importPaste"){ const t = $("#impPaste").value; if(!t.trim()){ setStatus("#impStatus","Paste the rows first, including the header row."); return; }
    const first = t.trim().split(/\r?\n/)[0];
    if(!first.includes("\t") && (first.match(/,/g)||[]).length < 2){ S.showPaste = false; setAny(docSrc("", t)); afterImport(); return; } // plain text, not a table
    const err = importAoa(textToAoa(t)); if(err) setStatus("#impStatus",err); else { S.showPaste = false; afterImport(); } }
});
document.addEventListener("submit", ev => { ev.preventDefault(); const id = ev.target.id;
  if(id==="fbForm"){ saveFeedback(ev.target); return; }
  if(id==="profileForm"){ const c = S.histClient, text = $("#profileText").value.trim().slice(0,2000);
    api.update("clients", S.clientIds[c], {profile:text}).then(() => { S.profiles[c] = text; setStatus("#profileStatus","Saved. The next run for this client will use it."); }).catch(e => setStatus("#profileStatus", /profile/i.test(e.message) ? "The database needs one small update before this can be saved. See \"Client notes\" in the README." : e.message)); return; }
  if(id==="checkForm") addCheck(); else if(id==="authForm") submitAuth(); else if(id==="linkForm") importLink(); else if(id==="newPassForm") submitNewPassword(); });
document.addEventListener("change", ev => { const t = ev.target;
  if(t.id==="scopePer"){ S.scopePer = t.value; renderSoon(); return; }
  if(t.dataset && t.dataset.act === "scopeSet"){ setScopeDone(S.histClient, S.scopePer || perNow(), t.dataset.id, t.value); return; }
  if(t.dataset && t.dataset.act === "draftSet"){ draftSet(t.dataset.id, t.value.trim()); return; }
  if(t.dataset && t.dataset.act === "brandSet"){ saveBrand(S.histClient, t.dataset.id, t.value.trim()); return; }
  if(t.dataset && t.dataset.act === "acctSet"){ saveAccount(S.histClient, t.dataset.id, t.value.trim()); return; }
  if(t.id==="sendTeam"){ S.sendTeam = t.value; return; }
  if(t.id==="playPick"){ S.sheet.play = t.value; S.sheet.playSet = !!t.value; render(); return; }
  if(t.id==="histClient"){ S.histClient = t.value; render(); }
  else if(t.id==="filter"){ S.filter = t.value; render(); }
  else if(t.id==="auShow"){ ["#auPass","#auPass2"].forEach(s => { const el = $(s); if(el) el.type = t.checked ? "text" : "password"; }); }
  else if(t.dataset && t.dataset.sheet){ let v = t.value.trim();
    if(t.dataset.sheet==="client"){ const same = S.clients.find(c=>c.toLowerCase()===v.toLowerCase()); if(same && same !== v){ v = same; t.value = same; } // the spelling already on record wins
      const h = $("#clientHint"); if(h){ h.innerHTML = clientHint(v); h.hidden = !nearClient(v); } }
    S.sheet[t.dataset.sheet] = v; }
  else if(t.dataset && t.dataset.qc){ S.sheet.qc = S.sheet.qc || {}; S.sheet.qc[t.dataset.qc] = t.checked; syncRun(); render(); }
  else if(t.dataset && t.dataset.toggle){ const c = chk(t.dataset.toggle); if(c){ c.on = t.checked; api.update("checks", c.dbid, {active:c.on}).catch(fail); } }
  else if(t.dataset && t.dataset.proc){ const [client,code] = t.dataset.proc.split("|"); S.proc[t.dataset.proc] = t.value; render();
    api.setProc({client_id:S.clientIds[client],check_code:code,status:t.value}).catch(fail); }
  else if(t.id==="impFile" && t.files && t.files[0]){ const f = t.files[0], base = niceName(f.name);
    if(/\.(doc|ppt)$/i.test(f.name)){ setStatus("#impStatus","This is the old Word or PowerPoint format. Save it as .docx or .pptx and upload it again."); t.value = ""; return; }
    if(/\.(docx|pptx|pdf)$/i.test(f.name)){ if(/pdf$/i.test(f.name)) setStatus("#impStatus","Reading the PDF."); f.arrayBuffer().then(b => anyDoc(new Uint8Array(b), base)).then(src => { if(!src){ setStatus("#impStatus","No text could be read from that file."); return; } setStatus("#impStatus","");  setAny(src); if(!S.sheet.name) S.sheet.name = base; afterImport(); }).catch(e => setStatus("#impStatus", e && e.message && /scan|PDF/.test(e.message) ? e.message : "That file could not be read.")); return; }
    if(/\.(txt|md)$/i.test(f.name)){ f.text().then(txt => { setAny(docSrc(base, txt)); if(!S.sheet.name) S.sheet.name = base; afterImport(); }).catch(() => setStatus("#impStatus","That file could not be read.")); return; }
    if(/\.xls[xm]?$/i.test(f.name) && window.XLSX){ f.arrayBuffer().then(b => { const tabs = bookTabs(new Uint8Array(b), ""); if(tabs.length < 3) throw 0; setBook(tabs); if(!S.sheet.name) S.sheet.name = base; render(); toast(`${tabs.length} tabs read.`); })
      .catch(() => fileToAoa(f).then(aoa => { const err = importAoa(aoa); if(err) setStatus("#impStatus",err); else { if(!S.sheet.name) S.sheet.name = base; afterImport(); } }).catch(e => setStatus("#impStatus",e.message))); return; }
    fileToAoa(f).then(aoa => { const err = importAoa(aoa); if(err) setStatus("#impStatus",err); else { if(!S.sheet.name) S.sheet.name = base; afterImport(); } }).catch(e => setStatus("#impStatus",e.message)); }
  else if(t.id==="gscFile" && t.files && t.files[0]){ fileToAoa(t.files[0]).then(aoa => { const err = mergeGsc(aoa); if(err) setStatus("#gateStatus",err); else render(); }).catch(e => setStatus("#gateStatus",e.message)); }
});

/* ---------- look: light/dark and the accent colour, kept per browser ---------- */
const LOOK_KEY = "piq-look";
const ACCENTS = [["red","GARUD red"],["iris","Iris"],["blue","Blue"],["emerald","Emerald"],["rose","Rose"],["amber","Amber"],["graphite","Graphite"]];
// Red is the brand. Someone who had the old default (iris) moves to red once; a colour picked after that stays.
function getLook(){ try{ const l = Object.assign({mode:"system",accent:"red"}, JSON.parse(localStorage.getItem(LOOK_KEY)||"{}"));
  if(!l.v2){ if(l.accent === "iris") l.accent = "red"; l.v2 = 1; try{ localStorage.setItem(LOOK_KEY, JSON.stringify(l)); }catch(e){} } return l; }catch(e){ return {mode:"system",accent:"red"}; } }
function applyLook(){ const l = getLook(), r = document.documentElement;
  if(l.mode === "system") r.removeAttribute("data-theme"); else r.setAttribute("data-theme", l.mode);
  r.setAttribute("data-accent", l.accent); }
function setLook(k, v){ const l = getLook(); l[k] = v; try{ localStorage.setItem(LOOK_KEY, JSON.stringify(l)); }catch(e){} applyLook(); }
function lookPanel(){ const l = getLook();
  return `<details class="look"><summary><span class="sw" data-c="${l.accent}"></span>Theme and colour</summary>
    <div class="lookbody"><div class="seg" role="group" aria-label="Light or dark">${[["light","Light"],["dark","Dark"],["system","Auto"]].map(m=>`<button type="button" data-act="look" data-id="mode:${m[0]}" class="${l.mode===m[0]?"on":""}" aria-pressed="${l.mode===m[0]}">${m[1]}</button>`).join("")}</div>
    <div class="swatches" role="group" aria-label="Accent colour">${ACCENTS.map(a=>`<button type="button" data-act="look" data-id="accent:${a[0]}" data-c="${a[0]}" class="sw${l.accent===a[0]?" on":""}" title="${a[1]}" aria-label="${a[1]}" aria-pressed="${l.accent===a[0]}"></button>`).join("")}</div></div></details>`; }
applyLook();

/* ---------- boot ---------- */
async function boot(){ const cfg = window.VAKIL_CONFIG = window.VAKIL_CONFIG || {};
  // ?demo opens the preview: the sample month in this browser only, never the team's workspace.
  if(/[?&]demo\b/.test(location.search)) cfg.BACKEND = "demo";
  try{
    if(!cfg.BACKEND){ // ask the server which backend this deployment uses
      let r = null, remote = null;
      try{ r = await fetch("/api/config"); remote = await r.json(); }catch(e){ /* handled below */ }
      if(!r || !r.ok) throw new Error((remote && remote.error) || "Could not read /api/config. Is the server running?");
      Object.assign(cfg, remote);
    }
    if(cfg.BACKEND === "supabase"){
      if(!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) throw new Error("config.js is set to supabase but SUPABASE_URL or SUPABASE_ANON_KEY is empty.");
      if(!window.supabase) await new Promise((res,rej) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js"; s.onload = res; s.onerror = () => rej(new Error("Could not load the Supabase library.")); document.head.appendChild(s); });
    }
    api = window.VakilApi.create();
    if(api.onRecovery) api.onRecovery(() => { S.recovery = true; render(); });
    const user = await api.session();
    if(user) await enter(user); else { S.booted = true; render(); }
  }catch(e){ $("#root").innerHTML = `<p style="padding:24px">The app could not start: ${esc(e.message)}</p>`; }
}
// Every script on the page (the 2.0 screens in ops.js among them) is in place before the app starts.
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

// The list of all findings stays open once opened, and a file can be dropped anywhere on the check page.
document.addEventListener("toggle", ev => { const t = ev.target; if(t && t.id === "allFind") S.allOpen = t.open; else if(t && t.id === "byRow") S.rowsOpen = t.open; }, true);
document.addEventListener("dragover", ev => { if(!$("#impFile")) return; ev.preventDefault(); const z = $("#dropZone"); if(z) z.classList.add("over"); });
document.addEventListener("dragleave", ev => { const z = $("#dropZone"); if(z && !ev.relatedTarget) z.classList.remove("over"); });
document.addEventListener("drop", ev => { const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0], inp = $("#impFile"), z = $("#dropZone"); if(z) z.classList.remove("over"); if(!f || !inp) return; ev.preventDefault();
  try{ const dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files; inp.dispatchEvent(new Event("change",{bubbles:true})); }catch(e){ setStatus("#impStatus","This file could not be dropped. Click “choose one” and pick it instead."); } });
