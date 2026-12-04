"use strict";
/* PerformIQ web app. Views render from the in-memory state S, which is loaded from the backend (see api.js). */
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
  teams:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 4L3 11l6 2.5L11.5 20 14 14z"/><path d="M9 13.5L21 4"/></svg>',
  failures:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.01"/></svg>'
};
const NAV = [["overview","Overview"],["gate","Check a deliverable"],["checks","Checks library"],["history","Client history"],["failures","Process failures"],["teams","Teams and mail"],["guide","How it works"]];
const PROCFIX = {
  C1:"Flags are being raised without opening the live page. Make a page screenshot or heading list a required column in the QC template.",
  C2:"Recommendations are written without a traffic check. Add Search Console clicks to the template and require sign-off for any Draft, noindex or delete action.",
  C3:"Recommendations default to the heaviest fix. Add a severity column and a rule that the smallest fix that solves the issue goes first.",
  C4:"Rows reach review without proof. Block the sheet from review until every row has a readable URL or its own evidence.",
  C5:"Rows are flagged without a next step. Make the recommendation column mandatory.",
  C6:"Overlap is handled without comparing rankings. Add both URLs' positions to the row before recommending which one to keep.",
  C7:"Sheets include URLs that no longer load. Re-crawl the URL list on the day the sheet is sent, not the day it was started."
};
let api = null;
let S = { user:null, booted:false, error:"", aiOn:null, authTab:"in", filter:"all", clients:[], clientIds:{}, histClient:"", proc:{}, importNote:"", checks:[], runs:[],
  showPaste:false, recovery:false, profiles:{}, reportFilter:"all",
  sheet:{client:"",name:"",baseUrl:"",link:"",sample:false,rows:[],results:null,mode:"",runId:null} };

/* ---------- calculations ---------- */
const chk = id => S.checks.find(c => c.id === id) || ANYC[id];
const everyCheck = () => S.checks.concat(Object.values(ANYC));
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
function verdict(x){ const v = Object.entries(x.res);
  if(x.res.C1 && x.res.C1.s === "fail") return "false_flag";
  if(v.some(([id,r]) => r.s === "fail" && sev(id) !== "Minor")) return "fix"; // minor notes alone do not hold a row back
  if(v.some(([,r]) => r.s === "skip")) return "manual";
  return "pass"; }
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
V.overview = () => { const all = fRuns(), rs = latestRuns(all), ms = months(all), fails = r => Object.values(r.fails).reduce((a,b)=>a+b,0);
  const waiting = rs.filter(r=>!r.cleared).reverse(), ready = rs.filter(r=>r.cleared).reverse(), toFix = waiting.reduce((s,r)=>s+fails(r),0);
  const bySev = {Critical:0,Major:0,Minor:0}; waiting.forEach(r=>Object.entries(r.fails).forEach(([id,n]) => { bySev[sev(id)] += n; }));
  const pf = processFailures().filter(p => (S.proc[p.key]||"Open") !== "Fixed" && (S.filter==="all" || p.client===S.filter));
  // The check that hurt a file most: the most serious one first, then the most frequent.
  const worst = r => { const e = Object.entries(r.fails).filter(([,n])=>n).sort((a,b)=>(WEIGHT[sev(b[0])]-WEIGHT[sev(a[0])]) || (b[1]-a[1]))[0]; return e ? ckName(e[0]) : ""; };
  const shown = S.filter==="all" ? S.clients.filter(c=>runsFor(c).length).slice(0,8) : [S.filter];
  const series = shown.map(c=>({name:c,color:cColor(c),pts:ms.map(m=>rate(S.runs.filter(r=>r.client===c && r.date.slice(0,7)===m)))}));
  const board = S.clients.filter(c=>runsFor(c).length).map(c=>{ const r = runsFor(c), l = latestRuns(r); return {c,n:l.length,open:l.filter(x=>!x.cleared).length,last:r[r.length-1].date}; }).sort((x,y)=>(y.open-x.open) || x.c.localeCompare(y.c));
  const byCheck = everyCheck().map(k=>({k,n:rs.reduce((s,r)=>s+(r.fails[k.id]||0),0)})).filter(x=>x.n).sort((a,b)=>b.n-a.n), mx = byCheck.length ? byCheck[0].n : 1;
  const failRow = x => `<div class="row" style="flex-wrap:nowrap"><span style="flex:1 1 230px">${esc(x.k.name)} <span class="pill ${SEVP[sev(x.k.id)]}" style="font-size:11px">${sev(x.k.id)}</span></span><div style="flex:1;min-width:70px"><div class="bar"><i class="data" style="width:${Math.round(x.n/mx*100)}%"></i></div></div><span class="num" style="flex:0 0 34px;text-align:right">${x.n}</span></div>`;
  const runRow = r => { const n = fails(r); return `<div class="row runrow"><span style="flex:1 1 240px;min-width:0"><i class="dot" style="background:${cColor(r.client)}"></i> <b>${esc(r.name)}</b><br><span class="small muted">${esc(r.client)} · ${esc(fmtD(r.date))}${r.times>1?` · checked ${r.times} times, this is the latest`:""}</span></span>
      <span class="small" style="flex:1 1 220px">${r.cleared ? "Nothing left to fix" : n ? `<b>${plural(n,"problem","problems")} found.</b>${worst(r)?` Main check failed: ${esc(worst(r))}.`:""}` : "A person has to check this one."}</span>
      ${r.cleared?`<span class="pill good">Ready to send</span>`:`<span class="pill crit">Not ready</span>`}<button type="button" data-act="openRun" data-id="${r.id}">Open</button><button type="button" data-act="fileRemove" data-id="${r.id}" title="Take this file off the dashboard, for example a test">Remove</button></div>`; };
  return `
  <div class="card ${waiting.length?"attn":""}"><div><h2>${waiting.length?`${plural(waiting.length,"file is","files are")} not ready to send`:"Every file is ready to send"}</h2><span class="small muted">${waiting.length?"These were checked and still have problems. Open one to see what to fix.":rs.length?"Nothing is waiting on you.":"Check your first file to see it here."}</span></div>
    ${waiting.slice(0,6).map(runRow).join("")}${waiting.length>6?`<a href="#history" class="small">And ${waiting.length-6} more in client history</a>`:""}</div>
  <div class="grid g4">
    <div class="card tile"><span class="l">Files checked</span><div class="row"><span class="n">${rs.length}</span></div><span class="small muted">${plural(all.length,"check","checks")} run in total</span></div>
    <div class="card tile"><span class="l">Ready to send</span><div class="row"><span class="n">${ready.length}</span></div><span class="small muted">${waiting.length} not ready yet</span></div>
    <div class="card tile"><span class="l">Problems still to fix</span><div class="row"><span class="n">${fmt(toFix)}</span></div><span class="small muted">${bySev.Critical} critical · ${bySev.Major} major · ${bySev.Minor} minor</span></div>
    <div class="card tile"><span class="l">Repeat problems</span><div class="row"><span class="n">${pf.length}</span>${pf.length?`<span class="pill crit">Needs an owner</span>`:`<span class="pill good">None</span>`}</div><span class="small muted">The same mistake in 3 or more checks</span></div>
  </div>
  <div class="grid g21">
    <div class="card">${ms.length >= 2 ? `<div><h2>Clean on the first check, by month</h2><span class="small muted">Share of items with no problem the first time a file was checked</span></div>
      ${lineChart("trend", ms.map(mLabel), series, "First-time pass rate by month")}
      <div class="legend">${series.map(s=>`<span><i class="dot" style="background:${s.color}"></i>${esc(s.name)}</span>`).join("")}</div>`
      : `<div><h2>Ready to send</h2><span class="small muted">Files with nothing left to fix, newest first</span></div>${ready.length ? ready.slice(0,6).map(runRow).join("") : `<p class="muted">No file is ready yet. Fix the problems on a file and mark them resolved, and it moves here.</p>`}`}</div>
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

V.checks = () => { const mx = Math.max(1,...S.checks.map(c=>failTotal(c.id)));
  return `
  <p class="muted" style="max-width:70ch">Each check is a test that runs on every row of every deliverable. When a client catches something the gate missed, it becomes a check and cannot slip through the same way again.</p>
  <div class="grid g3">${S.checks.map(c=>`<div class="card"><div class="row" style="align-items:flex-start;flex-wrap:nowrap"><div><h3>${esc(c.name)}</h3><span class="small muted">${esc(c.id)} · ${c.type==="rule"?"Rule, same result every time":"AI check"} · ${sev(c.id)}</span></div><input type="checkbox" class="switch" id="on-${c.id}" data-toggle="${c.id}" ${c.on?"checked":""} aria-label="Active: ${esc(c.name)}"></div>
    <p class="small">${esc(c.how)}</p>
    <div class="row" style="flex-wrap:nowrap"><div style="flex:1"><div class="bar"><i class="data" style="width:${Math.round(failTotal(c.id)/mx*100)}%"></i></div></div><span class="small num"><b>${failTotal(c.id)}</b> caught</span></div>
    <span class="pill ${c.origin==="Core"?"neutral":"warn"}" style="align-self:flex-start;white-space:normal">${esc(c.origin)}</span></div>`).join("")}</div>
  <div class="card"><h2>Checks for any deliverable</h2><p class="small muted" style="max-width:75ch">When a file is not a URL-and-flag QC sheet, the tool reads it in its own layout and runs these on every row or part. Checks added from client objections run there too.</p>
    <div class="scroll"><table><thead><tr><th>Code</th><th>What must be true</th><th>Severity</th><th>Decided by</th><th>Caught</th></tr></thead><tbody>${ANY_CHECKS.map(c=>`<tr><td class="mono">${c[0]}</td><td>${esc(c[1])}</td><td><span class="pill ${SEVP[c[2]]}">${c[2]}</span></td><td class="small muted">${c[0][0]==="R"?"Rule, same result every time":"AI review"}</td><td class="num">${failTotal(c[0])}</td></tr>`).join("")}</tbody></table></div></div>
  <form id="checkForm" class="card"><h2>Add your own check</h2><p class="small muted" style="max-width:75ch">Write a rule in your own words, or paste what a client complained about. It joins the checklist and runs on every file from then on. Example: “Every report must name the reporting period on the first page.”</p>
    <div class="grid g2"><label>Client<select id="ckClient">${S.clients.map(c=>`<option>${esc(c)}</option>`).join("")}</select></label><span></span></div>
    <label>Your rule, or what the client said<textarea id="ckText" required placeholder="The client pointed out that we recommended redirecting a page that is still running a paid campaign."></textarea></label>
    <div class="row"><span class="small muted" id="ckStatus">The AI turns the objection into a general test. Without AI the text is saved as the check as written.</span><button class="primary" type="submit" id="ckBtn">Add check</button></div></form>`;
};

V.history = () => { if(!S.clients.includes(S.histClient)) S.histClient = S.clients[0]; const c = S.histClient, rs = runsFor(c);
  const used = everyCheck().filter(k => rs.some(r => r.fails[k.id])), max = Math.max(1,...used.map(k=>rs.reduce((s,r)=>s+(r.fails[k.id]||0),0)));
  const first = rs.length ? pct(rs[0].pass,rs[0].rows) : null, last = rs.length ? pct(rs[rs.length-1].pass,rs[rs.length-1].rows) : null;
  return `
  <div class="row"><label style="min-width:240px">Client<select id="histClient">${S.clients.map(x=>`<option ${x===c?"selected":""}>${esc(x)}</option>`).join("")}</select></label></div>
  ${c?feedbackHtml(c,""):""}
  ${c?`<form id="profileForm" class="card"><div class="stack" style="gap:4px"><h2>What the gate should know about ${esc(c)}</h2><p class="small muted">Official brand and product names, the correct domains, competitors, things this client has objected to before. The AI checks read this on every run for this client.</p></div>
    <textarea id="profileText" maxlength="2000" placeholder="Example: Two separate sites. Product names are always written in capitals. Never recommend deleting model pages. The client checks every title change against the brand sheet.">${esc((S.profiles||{})[c]||"")}</textarea>
    <div class="row"><span class="small muted" id="profileStatus" role="status">Do not paste passwords or anything confidential here.</span><button type="submit">Save</button></div></form>`:""}
  ${rs.length ? `<div class="grid g21">
    <div class="card"><div class="row"><div><h2>${esc(c)}: rows passing first time</h2><span class="small muted">One point per run</span></div>${rs.length>1?`<span class="pill ${last>=first?"good":"crit"}">${last>=first?"Up":"Down"} ${Math.abs(last-first)} points since the first run</span>`:""}</div>
      ${lineChart("hist", rs.map(r=>fmtD(r.date,true)), [{name:c,color:cColor(c),pts:rs.map(r=>pct(r.pass,r.rows))}], "First-time pass rate per run for "+c)}</div>
    <div class="card"><h2>Rows failed, by check</h2>
      ${used.length ? used.map(k=>{const n=rs.reduce((s,r)=>s+(r.fails[k.id]||0),0);return `<div class="stack" style="gap:4px"><div class="row"><span>${esc(k.name)}</span><b class="num">${n}</b></div><div class="bar"><i class="data" style="width:${Math.round(n/max*100)}%"></i></div></div>`}).join("") : `<p class="muted">No failed rows on record.</p>`}</div></div>
  <div class="card"><h2>Runs</h2><div class="scroll"><table><thead><tr><th>Date</th><th>Deliverable</th><th>Rows</th><th>Passed first time</th><th>Checks that failed</th><th>Run by</th><th>Status</th><th></th></tr></thead><tbody>
    ${rs.slice().reverse().map(r=>`<tr><td class="num">${esc(fmtD(r.date))}</td><td>${esc(r.name)}</td><td class="num">${r.rows}</td><td class="num">${r.pass} (${pct(r.pass,r.rows)}%)</td><td class="small">${Object.entries(r.fails).filter(([,n])=>n).map(([id,n])=>`${esc((chk(id)||{}).name||id)} × ${n}`).join("<br>")||"None"}</td><td class="small muted">${esc(r.by||"")}</td><td>${r.cleared?`<span class="pill good">Cleared to send</span>`:`<span class="pill crit">Blocked</span>`}</td><td><button type="button" data-act="openRun" data-id="${r.id}">Open</button> <button type="button" data-act="runRemove" data-id="${r.id}" title="Take this run out of the history and the numbers, for example a test run">Remove</button></td></tr>`).join("")}
  </tbody></table></div></div>` : `<div class="card"><p class="muted">No runs yet for this client. Run the gate on one of its sheets.</p></div>`}`;
};

V.failures = () => { const pf = processFailures();
  return `
  <p class="muted" style="max-width:70ch">When the same check fails in three or more runs for one client, the cause is the process, not one person's mistake. Each one gets a fix and a status.</p>
  ${pf.length ? `<div class="grid g2">${pf.map(p=>{const st=S.proc[p.key]||"Open";return `<div class="card verdict ${st==="Fixed"?"pass":st==="Fix agreed"?"fix":"false_flag"}"><div class="row" style="align-items:flex-start"><div><h2>${esc(p.check.name)}</h2><span class="small muted"><i class="dot" style="background:${cColor(p.client)}"></i> ${esc(p.client)}</span></div><label style="min-width:130px">Status<select data-proc="${esc(p.key)}" id="pr-${esc(p.check.id)}-${S.clients.indexOf(p.client)}">${["Open","Fix agreed","Fixed"].map(s=>`<option ${s===st?"selected":""}>${s}</option>`).join("")}</select></label></div>
    <div class="row" style="justify-content:flex-start;gap:22px"><span><b class="num" style="font:700 22px var(--display)">${p.runs} of ${p.of}</b><br><span class="small muted">runs failed</span></span><span><b class="num" style="font:700 22px var(--display)">${p.rows}</b><br><span class="small muted">rows affected</span></span></div>
    <p class="small"><b>Likely cause and fix.</b> ${esc(PROCFIX[p.check.id] || "This error keeps coming back after it was first caught. Add the check to the QC template so it is done before the sheet reaches review.")}</p></div>`}).join("")}</div>` : `<div class="card"><p class="muted">No check has failed in three or more runs for the same client.</p></div>`}`;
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
function reportHtml(){ const sh = S.sheet, res = sh.results, vs = res.map(verdict), c = k => vs.filter(v=>v===k).length;
  const open = res.filter((x,i)=>vs[i]!=="pass" && !x.done).length, nChecks = res.length ? Object.keys(res[0].res).length : 0;
  const risk = res.filter(x=>!x.done && x.res.C2 && x.res.C2.s==="fail").reduce((s,x)=>{const r=sh.rows.find(y=>y.id===x.id);return s+(r?Number(r.sessions)||0:0)},0);
  const read = res.filter(x=>x.page && x.page.ok).length;
  const said = [c("false_flag")?`${plural(c("false_flag"),"row is","rows are")} wrong and should be removed`:"", c("fix")?`${plural(c("fix"),"row needs","rows need")} a fix`:"", c("manual")?`${plural(c("manual"),"row needs","rows need")} a person to check`:"", c("pass")?`${plural(c("pass"),"row is","rows are")} safe`:""].filter(Boolean).join(". ");
  const hasCrit = x => !x.done && Object.entries(x.res).some(([id,r])=>r.s==="fail" && sev(id)==="Critical");
  const flt = S.reportFilter || "all", keep = o => flt==="all" || (flt==="critical" ? hasCrit(o.x) : o.v===flt);
  const tally = {}; res.forEach((x,i) => { if(!x.done) Object.entries(x.res).forEach(([id,r]) => { if(r.s==="fail" && !(vs[i]==="false_flag" && id!=="C1")) tally[id] = (tally[id]||0)+1; }); });
  const top = Object.entries(tally).sort((p,q)=>(WEIGHT[sev(q[0])]-WEIGHT[sev(p[0])]) || (q[1]-p[1]))[0], notes = res.filter((x,i)=>vs[i]==="pass" && Object.values(x.res).some(r=>r.s==="fail")).length, onPage = res.filter(x=>x.res.C1 && x.res.C1.src==="page").length;
  const chips = [["all","All rows",res.length],["critical","Critical",res.filter(hasCrit).length],["false_flag","False flags",c("false_flag")],["fix","Fix",c("fix")],["manual","Verify",c("manual")],["pass","Safe",c("pass")]];
  const groups = VORDER.map(k => { const items = res.map((x,i)=>({x,v:vs[i]})).filter(o=>o.v===k && keep(o)); if(!items.length) return "";
    const cards = items.map(o=>{const row=sh.rows.find(y=>y.id===o.x.id); return row?exhibit(o.x,row,o.v):""}).join("");
    const head = `<header><h2>${VHEAD[k][0]} <span class="muted num">(${items.length})</span></h2><span class="small muted">${VHEAD[k][1]}</span></header>`;
    return k==="pass" ? `<details class="group safe" ${flt==="pass"?"open":""}><summary>${VHEAD[k][0]} (${items.length})${notes?`, ${notes} with minor notes`:""}. Show these rows</summary><div class="group" style="margin-top:10px">${cards}</div></details>` : `<section class="group">${head}${cards}</section>`; }).join("");
  const q = qcScore(), ap = sh.approvals || {};
  const nFF = res.filter((x,i)=>vs[i]==="false_flag" && !x.done).length, nFix = res.filter((x,i)=>vs[i]==="fix" && !x.done).length, nMan = res.filter((x,i)=>vs[i]==="manual" && !x.done).length;
  const nextLevel = LEVELS.find(l=>!ap[l[0]]);
  const todo = [
    nFF ? `<b>Remove ${plural(nFF,"wrong row","wrong rows")}.</b> The page already has what these rows say is missing, or the flag is not true. Press “Remove the false flags”.` : "",
    nFix ? `<b>Correct ${plural(nFix,"row","rows")} in your own sheet.</b> Each card below says what is wrong and what to write instead under “Do this”. When a row is corrected, press “Mark resolved” on its card.` : "",
    nMan ? `<b>Check ${plural(nMan,"row","rows")} yourself.</b> The gate could not decide these. Open the page, check the flag, then press “Mark resolved”.` : "",
    !open && nextLevel ? `<b>Get the ${nextLevel[0]} sign-off.</b> Scroll to Sign-off below. ${nextLevel[1]} is next.` : "",
    !open && !nextLevel ? `<b>Send it.</b> All three sign-offs are in. This deliverable is approved for the client.` : ""
  ].filter(Boolean);
  return `<div class="card report" id="report">
      <div class="row" style="align-items:flex-start"><div class="stack" style="gap:6px;flex:1;min-width:260px"><h4>QC report · ${esc(sh.client)} · ${esc(sh.name)} · ${esc(fmtD(today()))}</h4>
        <p class="headline"><span class="hi">${open?"Do not send this yet.":"Cleared to send."}</span></p>
        <p>${said}.</p>
        <p><span class="stamp ${q.decision[2]}" style="font-size:13px;padding:2px 11px">${q.decision[0]}</span>${q.decision[1]?` <span class="small muted" style="margin-left:6px">${q.decision[1]}</span>`:""}</p></div>
        <div class="stack" style="gap:4px;align-items:center">${scoreRing(q.score, q.decision[2])}<h4>QC score</h4></div></div>
      <div class="todo"><h4>What to do now</h4><ol>${todo.map(t=>`<li>${t}</li>`).join("")}</ol>${open?`<p class="small muted">When no row is left open, this turns to “Cleared to send” and the sign-offs unlock.</p>`:""}</div>
      <div class="counts"><div><b>${q.open.Critical}</b><span class="pill crit">Critical</span></div><div><b>${q.open.Major}</b><span class="pill warn">Major</span></div><div><b>${q.open.Minor}</b><span class="pill neutral">Minor</span></div><div><b>${q.verify}</b><span class="small muted">checks to verify by hand</span></div><div><b>${fmt(risk)}</b><span class="small muted">sessions a month at risk in open rows</span></div></div>
      <p class="small muted">${plural(res.length,"row","rows")} checked against ${plural(nChecks,"check","checks")}. ${api.kind==="demo"||sh.sample?"":`${read} of ${res.length} live pages read. `}${sh.mode==="ai"?"Rule checks and AI checks ran.":"Rule checks ran. AI checks did not run."} Saved to client history.</p>
      ${top||onPage?`<p class="small">${top?`Biggest problem: <b>${esc((chk(top[0])||{}).name||top[0])}</b> (${sev(top[0])}, ${plural(top[1],"row","rows")}). `:""}${onPage?`${plural(onPage,"flag was","flags were")} settled by facts read from the live page, with no AI involved.`:""}</p>`:""}
      ${sh.aiError?`<p class="note warn">AI checks did not run: ${esc(sh.aiError)}</p>`:""}
      <div class="chips noprint" role="group" aria-label="Show rows">${chips.map(ch=>`<button type="button" class="${flt===ch[0]?"on":""}" data-act="filter" data-id="${ch[0]}" ${ch[2]||ch[0]==="all"?"":"disabled"}>${ch[1]} <span class="num">${ch[2]}</span></button>`).join("")}</div>
      <div class="row noprint"><span class="small muted" id="reportStatus"></span><span class="row">${res.some((x,i)=>vs[i]==="false_flag"&&!x.done)?`<button class="primary" type="button" data-act="dropFalse">Remove the false flags</button>`:""}
        <button type="button" data-act="downloadCsv">${api.kind==="demo"?"Copy report as CSV":"Download report (CSV)"}</button>${api.kind==="demo"?"":`<button type="button" data-act="printReport">Print or save as PDF</button>`}<button type="button" data-act="downloadClean" ${res.some((x,i)=>vs[i]==="pass"||x.done)?"":"disabled"}>${api.kind==="demo"?"Copy cleared rows":"Download cleared rows"}</button><button type="button" data-act="copyReport">Copy summary</button></span></div>
    </div>${groups || `<p class="note">No rows match this filter.</p>`}${qcHtml()}`; }
V.gate = () => { const sh = S.sheet, n = sh.rows.length, act = S.checks.filter(c=>c.on).length;
  const needBase = n && !sh.sample && api.kind!=="demo" && sh.rows.some(r=>!/^https?:\/\//i.test(r.url));
  return `
  <div class="card noprint"><div class="stack" style="gap:4px"><h2>Add the file your team is about to send</h2><p class="muted">Paste its link, or drop the file anywhere on this page. The tool reads it, runs the whole checklist and tells you what to fix before the client sees it.</p></div>
    <div class="grid g2"><label>Client<input id="impClient" data-sheet="client" value="${esc(sh.client)}" list="clientList" placeholder="Who is this deliverable for?"><datalist id="clientList">${S.clients.map(c=>`<option value="${esc(c)}">`).join("")}</datalist></label>
      <label>Deliverable name<input id="impName" data-sheet="name" value="${esc(sh.name)}" placeholder="Blog content, December"></label></div>
    <form id="linkForm" class="linkrow"><input id="impLink" type="url" inputmode="url" autocomplete="off" placeholder="Paste a Google Sheets, Docs, Slides or Drive link" aria-label="Link to the deliverable" value="${esc(sh.link||"")}"><button class="primary" type="submit" id="linkBtn">Open it</button></form>
    <p class="small"><a href="#guide">New here? See how it works in four steps.</a></p>
    <p class="small muted" id="impStatus" role="status">Works with Google Sheets, Docs and Slides, Excel, Word and PowerPoint files, and web pages. No template needed. Google files must be shared as “Anyone with the link can view”, and so must the documents a sheet links to.</p>
    <div class="row" style="justify-content:flex-start"><span class="small muted">No link?</span>
      <label class="filebtn">Upload a file<input class="vh" type="file" id="impFile" accept=".csv,.tsv,.xlsx,.xls,.docx,.pptx,.txt,.md,.doc,.ppt,.pdf"></label>
      <button type="button" data-act="togglePaste">${S.showPaste?"Hide paste box":"Paste it"}</button><button type="button" data-act="loadSample">Try sample rows</button></div>
    ${S.showPaste?`<label>Rows copied from a sheet (with the header row), or the text of any document<textarea id="impPaste"></textarea></label><div><button type="button" data-act="importPaste">Use this</button></div>`:""}
  </div>
  ${sh.kind==="book" ? bookCard() : sh.kind==="any" ? anyCard() : n ? `<div class="card noprint"><div class="row"><div><h2>${esc(sh.name||"Untitled deliverable")}</h2><span class="small muted">${esc(sh.client||"No client set")} · ${plural(n,"row","rows")} loaded</span></div><button class="primary" type="button" data-act="runGate" id="runGate">${sh.results?"Run the gate again":"Run the gate"}</button></div>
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

/* ---------- agency QC checklist, severity and sign-off ---------- */
const SEV = {C1:"Critical",C2:"Critical",C3:"Major",C4:"Major",C5:"Major",C6:"Critical",C7:"Major",C8:"Major",C9:"Minor",C10:"Major",C11:"Minor"};
const sev = id => SEV[id] || "Major";
// Checks for any deliverable (universal QC): [code, name, severity].
// The server runs them (supabase/functions/_shared/qc.js). Codes and names must match that file.
const ANY_CHECKS = [["Q1","Brand and client details are right","Critical"],["Q2","Facts, numbers and data are right","Critical"],["Q3","Matches the live page","Critical"],["Q4","SEO work is correct","Major"],["Q5","Follows the brief","Major"],["Q6","Recommendations are safe and specific","Major"],["Q7","Nothing is missing","Major"],["Q8","Language and formatting are clean","Minor"],
  ["R1","Every linked document opens","Major"],["R2","Target keywords are used","Major"],["R3","No placeholder text is left","Major"],["R4","Word count matches the brief","Major"],["R5","Title and description lengths are right","Minor"],["R6","Logo is on the file","Major"],["R7","Fonts are consistent","Minor"]];
const ANYC = {}; ANY_CHECKS.forEach(c => { ANYC[c[0]] = {id:c[0],name:c[1],how:"",type:c[0][0]==="R"?"rule":"ai",origin:"Core",on:true}; SEV[c[0]] = c[2]; });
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
// QC score: share of check results that pass, weighted by severity. Results that could not be decided are left out.
function qcScore(){ const res = S.sheet.results || []; let earned = 0, possible = 0; const open = {Critical:0,Major:0,Minor:0}; let verify = 0;
  res.forEach(x => { const ff = verdict(x) === "false_flag";
    Object.entries(x.res).forEach(([id,r]) => { const w = WEIGHT[sev(id)];
      if(ff && id !== "C1") return; // the row is being removed; its other notes are not separate problems
      if(r.s === "skip"){ if(!x.done && !/^Not checked/.test(r.note||"")) verify++; return; } // "Not checked" waits on a broken link, which is already counted as a failure
      possible += w; if(r.s === "pass" || x.done) earned += w; else open[sev(id)]++; }); });
  const score = possible ? Math.round(earned/possible*100) : null;
  // Known failures decide first. "Verification required" is only the answer when nothing else holds the deliverable back.
  const decision = open.Critical ? ["Rejected","An unresolved critical error rejects the deliverable, whatever the score.","false_flag"]
    : score == null ? ["Verification required","No check could be decided.","manual"]
    : score < 70 ? ["Rejected","The score is below 70.","false_flag"] : score < 85 ? ["Major corrections required","","fix"] : score < 95 ? ["Minor corrections required","","fix"]
    : verify ? ["Verification required","Some checks could not be decided. A person has to verify them.","manual"] : ["Approved, subject to sign-off","","pass"];
  return {score, open, verify, decision}; }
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
function gateOpen(){ const res = S.sheet.results || []; return res.filter(x => verdict(x) !== "pass" && !x.done).length; }
function signBlock(level){ const ap = S.sheet.approvals || {}, i = LEVELS.findIndex(l=>l[0]===level);
  if(gateOpen()) return "Clear every open row first.";
  if(i > 0 && !ap[LEVELS[i-1][0]]) return `${LEVELS[i-1][0]} has to sign first.`;
  if(level === "L2" && api.kind !== "demo" && ap.L1 && ap.L1.by === S.user.name) return "L2 must be a different person from L1. Ask a teammate to sign in and open this run from Clients.";
  return ""; }
function qcHtml(){ const sh = S.sheet, ap = sh.approvals || {}, done = qcCount(), p = Math.round(done/QC_TOTAL*100), approved = Boolean(ap.L3);
  return `<div class="card" id="signoff"><div class="row" style="align-items:flex-start"><div class="stack" style="gap:4px"><h2>Sign-off</h2><p class="small muted">Three people approve a deliverable before it goes to the client. The gate has to be clear first.</p></div>${approved?`<span class="stamp pass" style="font-size:14px;padding:3px 12px">Approved for client delivery</span>`:""}</div>
      <div class="grid g3">${LEVELS.map(l=>{ const a = ap[l[0]], why = a ? "" : signBlock(l[0]);
        return `<div class="stack" style="border:1px solid var(--line);border-radius:10px;padding:12px;gap:6px"><h4>${l[0]} · ${l[1]}</h4><p class="small muted">${l[2]}</p>
          ${a ? `<p><span class="pill good">Signed</span> ${esc(a.by)} · ${esc(fmtD(a.at))}</p>` : `<div class="noprint"><button type="button" class="${why?"":"primary"}" data-act="approve" data-id="${l[0]}" ${why?"disabled":""}>Sign ${l[0]} as ${esc(S.user.name)}</button></div>${why?`<p class="small muted">${esc(why)}</p>`:""}`}</div>`; }).join("")}</div>
      <details ${done&&!approved?"open":""}><summary>QC checklist: ${done} of ${QC_TOTAL} done (${p}%)</summary>
        <div class="stack" style="margin-top:10px"><div class="bar" role="img" aria-label="${p}%"><i class="good" style="width:${p}%"></i></div>
        <p class="small muted">The gate ticks the items it can verify by itself. A person ticks the rest. Skip what does not apply to this kind of deliverable.</p>
        ${QC.map((q,si)=>{ const ids = q[1].map((_,ii)=>`${si+1}.${ii+1}`), n = ids.filter(qcTicked).length;
          return `<details><summary>${si+1}. ${q[0]} <span class="muted num">(${n}/${ids.length})</span></summary><div class="stack" style="gap:6px;margin:8px 0 4px 4px">
            ${q[1].map((t,ii)=>{ const id = ids[ii], auto = qcAuto(id);
              return `<label style="flex-direction:row;align-items:flex-start;gap:8px;font-size:14px;color:var(--ink)"><input type="checkbox" id="qc-${si+1}-${ii+1}" style="width:auto;margin-top:4px" ${auto==null?`data-qc="${id}"`:"disabled"} ${qcTicked(id)?"checked":""}><span>${esc(t)}${auto==null?"":` <span class="pill ${auto?"good":"crit"}">${auto?"Checked by the gate":"Gate found a problem"}</span>`}</span></label>`; }).join("")}</div></details>`; }).join("")}</div></details></div>`; }

/* ---------- guide ---------- */
V.teams = () => { const ts = S.teams||[];
  return `
  <p class="muted" style="max-width:70ch">Add each team once. After any check, you can post the result in that team's Microsoft Teams channel or open it as an Outlook email, with one click.</p>
  <div class="card"><h2>Your teams</h2>
    ${ts.length ? ts.map(t=>`<div class="row"><span><b>${esc(t.name)}</b><br><span class="small muted">${t.email?`Email: ${esc(t.email)}`:"No email"} · ${t.hook?"Teams channel: connected":"Teams channel: not connected"}</span></span>
      <span class="row">${t.hook?`<button type="button" data-act="teamTest" data-id="${esc(t.id)}">Send a test to Teams</button>`:""}<button type="button" data-act="teamRemove" data-id="${esc(t.id)}">Remove</button></span></div>`).join("") : `<p class="muted">No teams yet. Add the first one below.</p>`}
    <span class="small muted" id="sendStatus" role="status"></span></div>
  <form id="teamForm" class="card"><h2>Add a team</h2>
    <div class="grid g2"><label>Team name<input id="tmName" type="text" placeholder="Content team" maxlength="60" required></label>
      <label>Email address (for Outlook)<input id="tmEmail" type="text" placeholder="content@yourcompany.com" autocomplete="off"></label></div>
    <label>Teams channel link (optional)<input id="tmHook" type="password" placeholder="Paste the link from the Workflows app in Teams" autocomplete="off"></label>
    <div class="row"><span class="small" id="tmStatus" role="alert" style="color:var(--crit)"></span><button class="primary" type="submit">Add team</button></div></form>
  <div class="card"><h2>How to get the Teams channel link</h2>
    <ol class="small" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px"><li>In Microsoft Teams, open the channel where the team wants the results.</li><li>Click the three dots next to the channel name and choose <b>Workflows</b>.</li><li>Search for <b>webhook</b> and pick the template that posts to a channel when a webhook request is received.</li><li>Follow the steps. At the end, Teams shows a long link. Copy it.</li><li>Paste the link in the box above and press Add team. Then press Send a test to Teams.</li></ol>
    <p class="small muted">Treat this link like a password: anyone who has it can post in that channel. Paste it only here. If Workflows is not available, ask your IT team to allow it.</p>
    <p class="small muted">Outlook needs no setup. The Email button opens your own mail app with the message already written, and you press Send.</p></div>`;
};

V.guide = () => `
  <div class="card"><h2 style="font-size:24px">Before a sheet goes to the client, this tool <span class="hi">checks it the way the client would.</span></h2>
    <p class="muted" style="max-width:70ch">Give it anything your team is about to send: a blog list, a content strategy, meta tags, an audit, a report, a QC sheet. You do not have to say what it is or use a template. The tool reads the file in your own layout, works out what it is, opens the documents and pages it links to, and tells you what a strict client would catch.</p></div>
  <div class="grid g2">
    <div class="card"><h4>Step 1</h4><h3>Give it the sheet</h3><p>On <a href="#gate">Check a deliverable</a>, type the client name, then paste the link to a Google Sheet, Doc or Slides file, or a file in Drive. You can also upload an Excel, Word or PowerPoint file, or paste text. The tool then tells you what it understood the file to be.</p></div>
    <div class="card"><h4>Step 2</h4><h3>Press Run</h3><p>For every row or part the tool opens what it links to (the blog, its brief, the live page) and runs each check: brand details, data, SEO, the brief, missing parts, language. Some checks are fixed rules, some are an AI reviewer acting as a strict client. This takes a few seconds per row.</p></div>
    <div class="card"><h4>Step 3</h4><h3>Read the report</h3><p>Every row lands in one of four groups. The box “What to do now” at the top of the report tells you the next action in plain words.</p></div>
    <div class="card"><h4>Step 4</h4><h3>Fix, sign off, send</h3><p>Correct the rows in your own sheet and mark them resolved. When nothing is open, three people sign off (L1, L2, L3). Then it is approved for the client.</p></div>
  </div>
  <div class="card"><h2>Two kinds of file, one tool</h2><dl class="kv">
    <dt>Any deliverable</dt><dd>A blog list, strategy, meta tags, audit or report in your own format. The tool lists what to fix on each row or part, with a “Do this” for every remark.</dd>
    <dt>A QC sheet of flags</dt><dd>A sheet with a URL column and a Flag column. Here the tool checks whether each flag your team raised is true on the live page, and strikes out the false ones.</dd>
    <dt>Client notes</dt><dd>Under <a href="#history">Clients</a> you can write what the tool should know about a client: brand and product names, the right website, things the client objected to before. Brand checks use this on every run.</dd></dl></div>
  <div class="card"><h2>The four groups in a report</h2>
    <div class="scroll"><table><thead><tr><th>Stamp</th><th>What it means</th><th>What you do</th></tr></thead><tbody>
      <tr><td><span class="stamp false_flag">False flag</span></td><td>Your row is wrong. Example: the row says “meta description missing” but the page has one.</td><td>Remove the row from the sheet.</td></tr>
      <tr><td><span class="stamp fix">Fix</span></td><td>The problem may be real, but the row is risky as written. Example: it says to delete a page that gets traffic.</td><td>Rewrite the row using “Do this”, then mark it resolved.</td></tr>
      <tr><td><span class="stamp manual">Verify</span></td><td>The tool could not decide, usually because the page could not be read or the AI is off.</td><td>Check it yourself, then mark it resolved.</td></tr>
      <tr><td><span class="stamp pass">Pass</span></td><td>Nothing holds the row back.</td><td>Nothing. It is safe to send.</td></tr>
    </tbody></table></div></div>
  <div class="card"><h2>Words you will see</h2><dl class="kv">
    <dt>QC score</dt><dd>How much of the sheet passed, out of 100. Serious checks count more than small ones.</dd>
    <dt>Critical, Major, Minor</dt><dd>How serious a failed check is. One open Critical issue rejects the whole sheet. Minor notes never block it.</dd>
    <dt>Rejected / Cleared</dt><dd>Rejected means do not send yet. Cleared to send means no row is left open.</dd>
    <dt>Verified on the live page</dt><dd>The tool read this fact from the page itself. It is not an opinion.</dd>
    <dt>AI review</dt><dd>The AI reviewer's judgement. Treat it as a strict colleague's opinion and check it if you disagree.</dd>
    <dt>Sessions at risk</dt><dd>Monthly traffic of pages that a row tells the client to delete, draft or noindex.</dd>
    <dt>Sign-off L1, L2, L3</dt><dd>The person who made the sheet, a subject expert, and the project owner each approve it. L2 must be a different person from L1.</dd>
    <dt>Repeat problem</dt><dd>The same check failed in three or more sheets for one client. That points to a process gap, not one person's mistake.</dd>
    <dt>Checks</dt><dd>The list of tests. When a client catches a new kind of mistake, add it on the <a href="#checks">Checks</a> page and it runs on every sheet from then on.</dd></dl></div>
  <div class="card"><h2>What it cannot do yet</h2><ul class="clean"><li>It reads Google Sheets, Docs and Slides, Excel, Word and PowerPoint files, web pages and pasted text. It does not read PDF files yet.</li><li>It checks what is written. It cannot see your Search Console or GA4, so it cannot confirm that a traffic number is the real one.</li><li>It does not judge logos, fonts or layout.</li><li>Pages that build their content with JavaScript may not be readable.</li><li>It can be wrong. A person still makes the final call on every open row.</li></ul></div>`;

/* ---------- data ---------- */
const codeNum = c => Number(String(c).replace(/\D/g,"")) || 0;
async function loadAll(){ S.error = "";
  try{
    let [c,k,r,p] = await Promise.all([api.list("clients"),api.list("checks"),api.list("runs"),api.list("process_status")]);
    const byId = {}; c.forEach(x => { byId[x.id] = x.name; });
    c.sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)) || a.name.localeCompare(b.name));
    S.clients = c.map(x=>x.name); S.clientIds = {}; S.profiles = {}; c.forEach(x => { S.clientIds[x.name] = x.id; S.profiles[x.name] = x.profile || ""; });
    for(const e of EXTRA_CORE){ if(!k.some(x=>x.code===e.code)){ try{ k.push(await api.insert("checks", Object.assign({origin:"Core",active:true}, e))); }catch(err){ /* another person added it first, or the workspace is read-only */ } } }
    S.teams = k.filter(x=>x.origin==="Team" && x.active).map(teamOf).sort((a,b)=>a.name.localeCompare(b.name)); k = k.filter(x=>x.origin!=="Team");
    S.checks = k.map(x=>({id:x.code,dbid:x.id,name:x.name,how:x.how,type:x.type,origin:x.origin,on:x.active})).sort((a,b)=>codeNum(a.id)-codeNum(b.id));
    S.notes = r.filter(x=>byId[x.client_id] && x.mode === "feedback").map(x=>({id:x.id,client:byId[x.client_id],text:x.name,type:(x.fails||{}).type||"client",about:(x.fails||{}).about||"",date:String(x.run_date).slice(0,10),by:x.by_name||"",at:String(x.created_at||"")}));
    S.runs = r.filter(x=>byId[x.client_id] && !/^(feedback|removed)/.test(x.mode||"")).map(x=>({id:x.id,client:byId[x.client_id],name:x.name,date:String(x.run_date).slice(0,10),rows:x.row_count,pass:x.pass_count,fails:x.fails||{},cleared:x.cleared,mode:x.mode,by:x.by_name||"",at:String(x.created_at||"")}))
      .sort((a,b)=>(a.date+a.at).localeCompare(b.date+b.at));
    S.proc = {}; p.forEach(x => { if(byId[x.client_id]) S.proc[byId[x.client_id]+"|"+x.check_code] = x.status; });
    if(S.filter !== "all" && !S.clients.includes(S.filter)) S.filter = "all";
  }catch(e){ S.error = "Could not load the workspace: " + e.message; }
}
async function ensureClient(name){ if(S.clientIds[name]) return S.clientIds[name];
  const row = await api.insert("clients",{name}); S.clientIds[name] = row.id; if(!S.clients.includes(name)) S.clients.push(name); return row.id; }
function fail(e){ S.error = e && e.message ? e.message : String(e); render(); }

/* ---------- gate run ---------- */
function runState(){ const sh = S.sheet; return { cleared: !sh.results.some(x => verdict(x) !== "pass" && !x.done), results: {rows: sh.rows, results: sh.results, qc: sh.qc||{}, approvals: sh.approvals||{}, baseUrl: sh.baseUrl||"", mode: sh.mode||"", aiError: sh.aiError||"", kind: sh.kind||"", plan: sh.plan||null, questions: sh.questions||[], brief: sh.brief||null} }; }
function syncRun(){ const sh = S.sheet; if(!sh.runId || !sh.results) return; const st = runState(), run = S.runs.find(r=>r.id===sh.runId); if(run) run.cleared = st.cleared;
  api.update("runs", sh.runId, st).catch(fail); }
async function openRun(id, btn){ if(btn){ btn.disabled = true; btn.textContent = "Opening..."; }
  try{ const run = S.runs.find(r=>r.id===id), full = await api.getRun(id), d = full && full.results;
    if(run && d && d.kind === "book" && Array.isArray(d.findings)){ S.sheet = {client:run.client,name:run.name,baseUrl:"",link:"",sample:false,kind:"book",tabs:d.tabs||[],findings:d.findings,rows:[],results:null,mode:d.mode||"",aiError:d.aiError||"",runId:id,questions:d.questions||[],brief:d.brief||null,pageNote:d.pageNote||""}; BOOK = null; S.reportFilter = "all"; S.view = "gate"; location.hash = "gate"; render(); return; }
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
  const cid = await ensureClient(client), st = runState(), pass = sh.results.filter(x=>verdict(x)==="pass").length;
  const row = await api.insert("runs",{client_id:cid,name,run_date:today(),row_count:n,pass_count:pass,fails,cleared:st.cleared,mode,results:st.results,by_name:S.user.name});
  sh.runId = row.id; S.runs.push({id:row.id,client,name,date:today(),rows:n,pass,fails,cleared:st.cleared,mode,by:S.user.name,at:""});
  S.importNote = ""; render(); const rp = $("#report"); if(rp && rp.scrollIntoView) rp.scrollIntoView({block:"start"}); autoClient(); }

/* ---------- a whole workbook: every tab checked, one list of findings ---------- */
// S.sheet for this kind: kind "book", tabs [{name, kind, aoa, count}], findings [{sev, tab, where, problem, fix, check, src, done}].
const TYPOS = [["Anwer","Answer"],["Takeway","Takeaway"],["Conclution","Conclusion"],["Introdution","Introduction"],["Recieve","Receive"],["Accomodation","Accommodation"],["Itenary","Itinerary"],["Itinery","Itinerary"],["Seperate","Separate"],["Definately","Definitely"],["Occured","Occurred"],["Enviroment","Environment"],["Goverment","Government"],["Begining","Beginning"],["Untill","Until"]];
const BOOK_CHECKS = {B8:"Status in the sheet matches the findings",B9:"One keyword, one blog idea",B7:"Live page matches the sheet",B1:"Meta title and description fit the length",B2:"Published link goes to the right blog",B3:"URLs are clean and consistent",B4:"No duplicate blogs",B5:"No spelling mistakes in the strategies",B6:"Brand name is written one way"};
Object.keys(BOOK_CHECKS).forEach(id => { ANYC[id] = {id,name:BOOK_CHECKS[id],how:"",type:"rule",origin:"Core",on:true}; });
Object.assign(SEV, {B8:"Major",B9:"Minor",B7:"Major",B1:"Minor",B2:"Critical",B3:"Minor",B4:"Major",B5:"Major",B6:"Major"});
const KIND_SAY = {tracker:"Tracker",strategy:"Strategies",ideas:"Idea lists",other:"Other tabs"};
function tabKind(aoa){ const h = aoa.slice(0,3).map(r=>r.join(" | ")).join(" | ").toLowerCase();
  return /meta\s*title/.test(h) && /publish|url|slug/.test(h) ? "tracker" : /content outline|word limit|seo inputs/.test(h) ? "strategy" : /keyword/.test(h) && /idea|title|topic|cs link/.test(h) ? "ideas" : "other"; }
function bookTabs(bytes, base){ const wb = XLSX.read(bytes,{type:"array"}), map = {};
  wb.SheetNames.forEach(n => { const rg = wb.Sheets[n]["!ref"] ? XLSX.utils.decode_range(wb.Sheets[n]["!ref"]) : {s:{r:0,c:0}}; map[n.trim()] = {sheet:n,r0:rg.s.r,c0:rg.s.c}; }); BOOK = {bytes, map};
  return wb.SheetNames.map(n => { const aoa = wsAoa(wb.Sheets[n], base).map(r=>r.map(c=>String(c==null?"":c))); return {name:n.trim(),aoa,kind:tabKind(aoa),count:0}; }).filter(t=>t.aoa.some(r=>r.some(c=>c.trim()))); }
function setBook(tabs, extra){ const sh = S.sheet;
  S.sheet = Object.assign({client:sh.client,name:sh.name,baseUrl:"",link:"",sample:false,kind:"book",tabs,findings:null,rows:[],results:null,mode:"",runId:null}, extra||{});
  trackerRows(); S.importNote = ""; }
// The rows of each tracker tab, with the columns that say what a blog is.
function trackerRows(){ const col = (head,re,not) => head.findIndex(h=>re.test(h) && !(not && not.test(h)));
  S.sheet.tabs.forEach(t => { if(t.kind !== "tracker" || !t.aoa){ if(t.kind !== "tracker" && t.aoa) t.count = 1; return; } const hi = Math.max(0, t.aoa.findIndex(r=>/meta\s*title/i.test(r.join("|")))), head = t.aoa[hi].map(c=>c.trim());
    t.c = {hi, head, iT:col(head,/t+itle|ttile|topic|blog name/i,/meta|check|tag/i), iMT:col(head,/meta\s*title/i,/check/i), iMD:col(head,/meta\s*desc/i,/check/i), iS:col(head,/url structure|slug|permalink/i), iP:col(head,/publish/i,/date/i), iTC:col(head,/title\s*check/i), iMC:col(head,/desc\w*\s*check/i)};
    t.rows = t.aoa.map((r,i)=>({r,n:i+1})).slice(hi+1).filter(x=>t.c.iT >= 0 && (x.r[t.c.iT]||"").trim()); t.count = t.rows.length; }); }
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
function bookCard(){ const sh = S.sheet, by = k => sh.tabs.filter(t=>t.kind===k), tr = by("tracker"), blogs = tr.reduce((s,t)=>s+(t.count||0),0);
  const parts = [tr.length?`${plural(tr.length,"tracker","trackers")} with ${plural(blogs,"blog","blogs")}`:"", by("strategy").length?plural(by("strategy").length,"content strategy","content strategies"):"", by("ideas").length?plural(by("ideas").length,"idea list","idea lists"):"", by("other").length?plural(by("other").length,"other tab","other tabs"):""].filter(Boolean);
  return `<div class="card noprint"><div class="row"><div><h2>${esc(sh.name||"Untitled workbook")}</h2><span class="small muted">${esc(sh.client||"No client set")} · ${plural(sh.tabs.length,"tab","tabs")} read</span></div><button class="primary" type="button" data-act="runBook" id="runGate">${sh.findings?"Run the QC again":"Run the QC"}</button></div>
    <div class="todo"><h4>What the tool understood</h4><p><b>A workbook with ${parts.join(", ")}.</b></p>
      <p class="small muted">Fixed rules check every tab: lengths, links, URLs, duplicates, spelling, brand name. Each published page is opened and compared with the sheet. Then the AI reads every tracker row and every strategy. A large workbook takes a few minutes.</p></div>
    <p class="small" id="gateStatus" role="status" style="color:var(--crit);min-height:0"></p>
    <div id="gateProg" class="stack" style="gap:6px" hidden><div class="bar"><i id="gateBar" class="data" style="width:0%"></i></div><span class="small muted" id="gateProgText" role="status"></span></div></div>`; }
const bookOpen = () => (S.sheet.findings||[]).filter(f=>!f.done && f.sev !== "Minor").length;
const bookState = () => { const sh = S.sheet; return {kind:"book",findings:sh.findings,tabs:sh.tabs.map(t=>({name:t.name,kind:t.kind,count:t.count||0})),mode:sh.mode||"",aiError:sh.aiError||"",questions:sh.questions||[],brief:sh.brief||null,pageNote:sh.pageNote||""}; };
async function runBook(btn){ const sh = S.sheet; if(!sh.tabs.some(t=>t.aoa)){ setStatus("#gateStatus","This is a saved report. Load the file again to run a new check."); return; }
  if(!sh.client){ setStatus("#gateStatus","Enter the client name at the top first. It is also how the tool knows the brand name."); const c = $("#impClient"); if(c) c.focus(); return; }
  setStatus("#gateStatus",""); btn.disabled = true; btn.textContent = "Running..."; const F = bookRules(), units = [];
  sh.tabs.forEach(t => { if(t.kind !== "tracker" || !t.rows) return; const c = t.c, cols = [c.iT,c.iMT,c.iMD,c.iS,c.iP].filter(i=>i >= 0);
    t.rows.forEach(x => units.push({tab:t.name,id:units.length+1,n:x.n,label:(x.r[c.iT]||"").trim().slice(0,120),cells:cols.map(i=>({h:c.head[i],v:(x.r[i]||"").trim().slice(0,400),role:""})).filter(k=>k.v)})); });
  const n = units.length, batches = []; for(let i = 0; i < n; i += 5) batches.push(units.slice(i,i+5));
  const base = {step:"review",covered:"Meta title and meta description length. Spaces, capitals and trailing slashes in URLs. A published URL that is written differently from the planned URL, or has a full link pasted inside it. Duplicate rows. Report a published link only when it goes to a different topic or place than the title.",client:sh.client,name:sh.name,profile:clientFacts(sh.client),checks:customChecks(),context:"",
    plan:{type:"other",label:"Blog tracker",what:"Each row is one blog: its title, meta title, meta description, planned URL and the link it was published at.",focus:["Title, meta title and meta description name the same place and topic","Place and brand names are spelt right","Nothing is copied from another row by mistake"]}};
  const prog = $("#gateProg"), bar = $("#gateBar"); if(prog && n) prog.hidden = false; let done = 0, mode = n ? "ai" : "rules", aiError = "", missed = 0; const A = [];
  const live = units.map(u => { const t = sh.tabs.find(k=>k.name===u.tab), x = t.rows.find(r=>r.n===u.n), url = ((x.r[t.c.iP]||"").match(/https?:\/\/\S+/)||[""])[0]; return url ? {t,x,url} : null; }).filter(Boolean);
  const strat = sh.tabs.filter(t=>t.kind==="strategy" && t.aoa), total = live.length + n + strat.length; let extra = 0, phase = "";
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
    const sbase = {step:"review",client:sh.client,name:sh.name,profile:clientFacts(sh.client),checks:customChecks(),context:"",covered:"Spelling of common words and how the brand name is written.",
      plan:{type:"content_strategy",label:"Content strategy for one blog",what:"One item is one strategy tab: the blog title, keywords with search volumes, the content outline with its headings, SEO inputs and the word limit.",focus:["The outline answers the title and the primary keyword","Headings are in a sensible order with no repeats or gaps","Years, places and facts in the outline are right and consistent","Instructions to the writer are clear and do not contradict each other"]}};
    const worker = async () => { while(next < strat.length){ const b = strat.slice(next, next += 2); phase = `AI is reading the strategies: ${seen} of ${strat.length}`; show();
        try{ const d = await api.fn("qc", Object.assign({units:b.map((t,i)=>({id:i+1,label:t.name,text:t.aoa.map(r=>r.filter(Boolean).join(" | ")).filter(Boolean).join("\n").slice(0,11000)}))}, sbase));
          if(d.mode !== "ai") lost += b.length; else d.results.forEach(o => { const t = b[Number(o.id)-1]; if(t) (o.remarks||[]).filter(m=>m.severity !== "Minor").slice(0,3).forEach(m => F.push({sev:m.severity,tab:t.name,where:m.where||"",problem:m.problem,fix:m.fix,check:m.check||"Q4",src:"ai",done:false,kind:"strategy"})); });
        }catch(e){ lost += b.length; } seen += b.length; extra += b.length; } };
    await Promise.all([worker(), worker(), worker()]); phase = ""; show();
    if(lost) aiError = (aiError ? aiError + " " : "") + `The AI could not read ${lost} of ${strat.length} strategies.`; }
  sh.tabs.forEach(t => { if(t.kind !== "tracker" || !t.rows) return; const iQ = t.c.head.findIndex(h=>/seo qc|qc status|^status$|approval/i.test(h)); if(iQ < 0) return; const bad = new Set();
    F.forEach(f => { if(f.tab === t.name && f.sev !== "Minor") itemRows(f).forEach(n=>bad.add(n)); });
    const ns = t.rows.filter(x=>/good to go|approved|ready|done/i.test(x.r[iQ]||"") && bad.has(x.n)).map(x=>x.n); if(!ns.length) return;
    F.push({sev:"Major",tab:t.name,where:`${rowList(ns)} · ${t.c.head[iQ]}`,problem:`${plural(ns.length,"blog is","blogs are")} marked “${(t.rows.find(x=>x.n===ns[0]).r[iQ]||"").trim()}” in the sheet but ${ns.length===1?"has":"have"} a critical or major problem.`,fix:"Take the status back on these rows until they are fixed. The team's own check is passing work that is not ready.",check:"B8",src:"rule",done:false,kind:"tracker",rows:ns}); });
  const rank = {Critical:0,Major:1,Minor:2}; F.sort((a,b)=>rank[a.sev]-rank[b.sev]);
  sh.findings = F; sh.mode = mode; sh.aiError = aiError; sh.questions = []; sh.brief = null; S.reportFilter = "all"; S.allOpen = false;
  try{ const client = sh.client, name = sh.name || "Untitled workbook"; sh.name = name; const cid = await ensureClient(client), fails = {}; F.forEach(f => { fails[f.check] = (fails[f.check]||0)+1; });
    const total = n + sh.tabs.filter(t=>t.kind !== "tracker").length, bad = new Set(F.map(f=>f.tab+"|"+f.where.split(" · ")[0])).size, cleared = !bookOpen();
    const row = await api.insert("runs",{client_id:cid,name,run_date:today(),row_count:total,pass_count:Math.max(0,total-bad),fails,cleared,mode,results:bookState(),by_name:S.user.name});
    sh.runId = row.id; S.runs.push({id:row.id,client,name,date:today(),rows:total,pass:Math.max(0,total-bad),fails,cleared,mode,by:S.user.name,at:""});
  }catch(e){ toast("The report is ready but could not be saved: " + e.message); }
  render(); const rp = $("#report"); if(rp && rp.scrollIntoView) rp.scrollIntoView({block:"start"}); autoClient(); }
function bookReportHtml(){ const sh = S.sheet, F = sh.findings, live = F.filter(f=>!f.done), cnt = s => live.filter(f=>f.sev===s).length, open = bookOpen(), flt = S.reportFilter || "all", bs = bookScore();
  const kindOf = f => f.kind || (sh.tabs.find(t=>t.name===f.tab)||{}).kind || "other", kinds = ["tracker","strategy","ideas"].filter(k=>F.some(f=>kindOf(f)===k)), keep = f => flt==="all" || f.sev===flt || kindOf(f)===flt;
  // One finding: where it is, what is wrong, what to do. Nothing else.
  const card = (f,i,n) => `<article class="finding ${SEVP[f.sev]||""}${f.done?" done":""}"><p class="small"><span class="fnum">${n}</span><span class="pill ${SEVP[f.sev]||"warn"}">${esc(f.sev)}</span> <b>${esc(f.tab)}</b>${f.where?` <span class="muted">· ${esc(f.where)}</span>`:""} <span class="src ${f.src==="rule"?"rule":"ai"}" title="${esc(ckName(f.check))}">${f.src==="rule"?"Rule":"AI"}</span>${f.done?` <span class="pill good">Resolved</span>`:""}</p>
      <p class="fprob">${esc(f.problem)}</p><div class="fixbox row"><span>${f.fix?`<b>Do this:</b> ${esc(f.fix)}`:""}</span>${f.done?"":`<button type="button" class="noprint" data-act="bookDone" data-id="${i}">Mark resolved</button>`}</div></article>`;
  const all = F.map((f,i)=>({f,i})), first = all.filter(o=>!o.f.done && o.f.sev!=="Minor").slice(0,5), firstIds = new Set(first.map(o=>o.i)), restAll = all.filter(o=>!firstIds.has(o.i)), rest = restAll.filter(o=>keep(o.f)); let num = first.length;
  const nOf = test => restAll.filter(o=>test(o.f)).length, chips = [["all","All",restAll.length],["Critical","Critical",nOf(f=>f.sev==="Critical")],["Major","Major",nOf(f=>f.sev==="Major")],["Minor","Minor",nOf(f=>f.sev==="Minor")]].concat(kinds.map(k=>[k,KIND_SAY[k],nOf(f=>kindOf(f)===k)]));
  const read = ["tracker","strategy","ideas","other"].map(k=>{ const ts = sh.tabs.filter(t=>t.kind===k); return ts.length ? (k==="tracker" ? `${plural(ts.reduce((s,t)=>s+(t.count||0),0),"blog","blogs")} in the tracker` : `${ts.length} ${KIND_SAY[k].toLowerCase()}`) : ""; }).filter(Boolean).join(", ");
  return `<div class="card report" id="report"><div class="row" style="align-items:flex-start"><div class="stack" style="gap:6px;flex:1;min-width:260px"><h4>QC report · ${esc(sh.client)} · ${esc(sh.name)} · ${esc(fmtD(today()))}</h4>
        <p class="headline"><span class="hi">${open?"Do not send this yet.":"Cleared to send."}</span></p>
        <p><span class="stamp ${bs.decision[2]}" style="font-size:13px;padding:2px 11px">${bs.decision[0]}</span></p>
        <p>${live.length?`<b>${plural(live.length,"thing","things")} to fix:</b> ${cnt("Critical")} critical, ${cnt("Major")} major, ${cnt("Minor")} minor. ${bs.clean} of ${bs.total} blogs and tabs have no serious problem.`:"Nothing is left to fix."}</p></div>
        <div class="stack" style="gap:4px;align-items:center">${scoreRing(bs.score, bs.decision[2])}<h4>QC score</h4></div></div>
      ${sh.aiError?`<p class="note warn">${sh.mode==="ai"?"":"The AI review did not run: "}${esc(sh.aiError)}</p>`:""}
      <div class="acts2 noprint"><button class="primary" type="button" data-act="revisedBook" ${BOOK?"":`disabled title="Load the file again to build a corrected copy"`}>Download corrected Excel</button><button type="button" data-act="reportXlsx">Download report (Excel)</button><button type="button" data-act="printReport">Save as PDF</button>
        <details class="more"><summary>More</summary><div class="acts2" style="margin-top:8px"><button type="button" data-act="downloadCsv">Download remarks (CSV)</button><button type="button" data-act="copyReport">Copy all remarks</button><button type="button" data-act="askClient">Ask the client's questions again</button></div></details></div>
      <span class="small muted" id="reportStatus" role="status"></span>
    </div>
    ${briefHtml()}
    ${first.length?`<section class="group"><header><h2>Fix these first</h2><span class="small muted">${first.length===1?"The most serious problem.":`The ${first.length} most serious problems.`} Each says where it is and what to do.</span></header>${first.map((o,k)=>card(o.f,o.i,k+1)).join("")}</section>`:""}
    ${questionsHtml()}
    ${restAll.length?`<details class="group safe" id="allFind" ${S.allOpen || flt!=="all" || !first.length?"open":""}><summary>${first.length?`Show the other ${plural(restAll.length,"finding","findings")}`:`Show all ${plural(restAll.length,"finding","findings")}`}</summary><div class="group" style="margin-top:10px">
      <div class="chips noprint" role="group" aria-label="Show">${chips.map(ch=>`<button type="button" class="${flt===ch[0]?"on":""}" data-act="filter" data-id="${ch[0]}" ${ch[2]||ch[0]==="all"?"":"disabled"}>${ch[1]} <span class="num">${ch[2]}</span></button>`).join("")}</div>
      ${rest.map(o=>card(o.f,o.i,++num)).join("") || `<p class="note">Nothing matches this filter.</p>`}</div></details>`:""}
    <details class="group safe"><summary>How this was checked</summary><div class="card" style="margin-top:10px"><p class="small">${plural(sh.tabs.length,"tab","tabs")} read: ${read}. ${sh.mode==="ai"?"Fixed rules ran on every tab, and the AI read every tracker row and every strategy.":"Fixed rules ran on every tab. The AI review did not run."} ${esc(sh.pageNote||"")}</p>
      <p class="small muted">A finding marked “Rule” comes from a fixed check and is the same every time. One marked “AI” is a reviewer's judgement: check it if you disagree. Hover over the mark to see which check it was.</p></div></details>
    ${sendHtml()}${sh.client?feedbackHtml(sh.client, sh.name):""}`; }
const bookAoa = () => [["Severity","Tab","Where","Problem","Do this","Check","Found by","Resolved"]].concat(S.sheet.findings.map(f=>[f.sev,f.tab,f.where,f.problem,f.fix,ckName(f.check),f.src==="rule"?"Rule":"AI review",f.done?"Yes":""]));
const bookCsv = () => bookAoa().map(r=>r.map(csvCell).join(",")).join("\r\n");
const bookSummary = () => { const sh = S.sheet; return [`${sh.name}, ${sh.client} (${fmtD(today())})`, bookOpen() ? "Do not send yet." : "Cleared to send.", ""].concat(sh.findings.filter(f=>!f.done).map((f,i)=>`${i+1}. [${f.sev}] ${f.tab}${f.where?" · "+f.where:""}: ${f.problem}${f.fix?" Do this: "+f.fix:""}`)).join("\n"); };

/* ---------- feedback log: what the client said, what the team learnt ---------- */
// Kept per client, shown in the client's history and read by the AI on every later run.
// Stored as rows of the runs table with mode "feedback", so no database change is needed: name = the text, fails = {type, about}.
const FB_SAY = {client:"Client said",team:"Our note"};
const notesFor = c => (S.notes||[]).filter(n=>n.client===c).sort((a,b)=>(b.at||b.date).localeCompare(a.at||a.date));
// Everything the tool knows about a client: the notes written for it, plus the feedback log.
function clientFacts(c){ const fb = notesFor(c).slice(0,25).map(n=>`- ${n.date} · ${FB_SAY[n.type]||"Note"}${n.about?` (on ${n.about})`:""}: ${n.text}`);
  return [String((S.profiles||{})[c]||"").trim(), fb.length ? "Feedback on earlier work for this client. Check new work against it and flag anything that repeats a past complaint:\n" + fb.join("\n") : ""].filter(Boolean).join("\n\n").slice(0,2000); }
function feedbackHtml(c, about){ const ns = notesFor(c);
  return `<div class="card noprint" id="fbCard"><div class="stack" style="gap:4px"><h2>Feedback log for ${esc(c)}</h2><p class="small muted" style="max-width:75ch">Write down what the client said about a deliverable, and what your own team learnt. It stays in this client's history, and the AI reads it on every later QC so the same complaint is caught before the client sees it again.</p></div>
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

/* ---------- send the result to a team: Microsoft Teams and Outlook ---------- */
// Teams are kept in the checks table with origin "Team", so no database change is needed. "how" holds the email and the channel link.
function teamOf(x){ let o = {}; try{ o = JSON.parse(x.how||"{}") || {}; }catch(e){ o = {}; } return {id:x.id, code:x.code, name:x.name, email:String(o.email||""), hook:String(o.hook||"")}; }
const SEV_ORDER = {Critical:0, Major:1, Minor:2};
// What gets sent: the status, the count and the most serious problems of the report on screen.
function sendMessage(){ const sh = S.sheet; let items = [], ready = false;
  if(sh.kind==="book"){ items = sh.findings.filter(f=>!f.done).map(f=>({sev:f.sev, where:[f.tab,f.where].filter(Boolean).join(" · "), problem:f.problem, fix:f.fix||""})); ready = !bookOpen(); }
  else { (sh.results||[]).forEach(x => { if(x.done) return; const row = sh.rows.find(y=>y.id===x.id); if(!row) return;
      (x.remarks||[]).forEach(m => items.push({sev:m.severity||"Major", where:[row.label,m.where].filter(Boolean).join(" · "), problem:m.problem, fix:m.fix||""})); });
    ready = !(sh.results||[]).some(x=>verdict(x)!=="pass" && !x.done); }
  items.sort((a,b)=>(SEV_ORDER[a.sev]??1)-(SEV_ORDER[b.sev]??1));
  if(items.some(i=>i.sev!=="Minor")) ready = false;
  const n = items.length, cnt = k => items.filter(i=>i.sev===k).length, top = items.slice(0,10);
  return {title:`QC result: ${sh.client} · ${sh.name}`, ready, status: ready ? "Ready to send to the client." : "Not ready to send yet.",
    summary: n ? `${plural(n,"problem","problems")} to fix: ${cnt("Critical")} critical, ${cnt("Major")} major, ${cnt("Minor")} minor.` : "No open problems.",
    items: top, more: n > top.length ? `And ${n-top.length} more. Open the tool for the full list.` : "", link: /^https:/.test(location.origin) ? location.origin : "", by: S.user.name}; }
function sendText(m, max){ const L = [m.status, m.summary, ""]; let used = L.join("\n").length, cut = 0;
  m.items.forEach((it,i) => { const part = `${i+1}. [${it.sev}] ${it.where}\n   ${it.problem}${it.fix?`\n   Do this: ${it.fix}`:""}\n`; if(used + part.length > max){ cut++; return; } L.push(part); used += part.length; });
  if(cut) L.push(`And ${cut} more in the tool.`); if(m.more) L.push(m.more); if(m.link) L.push("", "Full report: " + m.link); L.push("", "Sent by " + m.by + " from PerformIQ");
  return L.join("\n"); }
function sendHtml(){ const sh = S.sheet; if(api.kind==="demo" || !sh || !sh.client || !(sh.kind==="book" || sh.kind==="any")) return "";
  const ts = S.teams||[];
  if(!ts.length) return `<div class="card noprint"><div class="row"><span><b>Send this result to a team</b><br><span class="small muted">Post it in a Microsoft Teams channel or open it as an Outlook email. Add your teams once.</span></span><a href="#teams"><button type="button">Add your teams</button></a></div></div>`;
  return `<div class="card noprint"><div><b>Send this result to a team</b><br><span class="small muted">The team gets the status and the most serious problems. Nothing is sent until you press a button.</span></div>
    <div class="row" style="justify-content:flex-start;gap:10px;flex-wrap:wrap"><select id="sendTeam" aria-label="Team" style="max-width:260px">${ts.map(t=>`<option value="${esc(t.id)}" ${S.sendTeam===t.id?"selected":""}>${esc(t.name)}</option>`).join("")}</select>
      <button type="button" class="primary" data-act="teamsSend">Post in Teams</button><button type="button" data-act="mailSend">Email in Outlook</button><button type="button" data-act="mailCopy">Copy the message</button><a href="#teams" class="small">Edit teams</a></div>
    <span class="small muted" id="sendStatus" role="status"></span></div>`; }
const pickedTeam = () => { const el = $("#sendTeam"), ts = S.teams||[]; return ts.find(t=>String(t.id)===(el?el.value:"")) || ts[0]; };
async function teamsSend(btn, team, message){ if(!team) return;
  if(!team.hook){ setStatus("#sendStatus", `${team.name} has no Teams channel link yet. Add it on the Teams and Outlook page.`); return; }
  const old = btn.textContent; btn.disabled = true; btn.textContent = "Posting...";
  try{ await api.fn("qc", {step:"notify", hook:team.hook, message}); setStatus("#sendStatus", `Posted in the ${team.name} channel at ${new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}.`); toast(`Posted in the ${team.name} Teams channel.`); }
  catch(e){ setStatus("#sendStatus", "Not posted: " + e.message); }
  btn.disabled = false; btn.textContent = old; }
function mailSend(team){ if(!team) return;
  if(!team.email){ setStatus("#sendStatus", `${team.name} has no email address yet. Add it on the Teams and Outlook page.`); return; }
  const m = sendMessage(); location.href = `mailto:${team.email.split(/[,;\s]+/).filter(Boolean).map(encodeURIComponent).join(",")}?subject=${encodeURIComponent(m.title)}&body=${encodeURIComponent(sendText(m, 1500).replace(/\n/g,"\r\n"))}`;
  setStatus("#sendStatus", "Your mail app should open with the message ready. If nothing opens, use Copy the message and paste it into Outlook."); }
async function saveTeam(){ const name = ($("#tmName").value||"").trim().slice(0,60), email = ($("#tmEmail").value||"").trim().slice(0,300), hook = ($("#tmHook").value||"").trim();
  if(!name){ setStatus("#tmStatus","Give the team a name."); return; }
  if(!email && !hook){ setStatus("#tmStatus","Add an email address, a Teams channel link, or both."); return; }
  if(email && !email.split(/[,;\s]+/).filter(Boolean).every(e=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))){ setStatus("#tmStatus","That email address does not look right."); return; }
  if(hook && !/^https:\/\/[^\/]+\.(logic\.azure\.com|api\.powerplatform\.com)(:443)?\//i.test(hook)){ setStatus("#tmStatus","That is not a Teams workflow link. Create it in Teams with the Workflows app, then paste the whole link."); return; }
  try{ const row = await api.insert("checks",{code:"T"+Date.now().toString(36)+Math.random().toString(36).slice(2,5), name, how:JSON.stringify({email,hook}), type:"rule", origin:"Team", active:true});
    (S.teams = S.teams||[]).push(teamOf(row)); S.teams.sort((a,b)=>a.name.localeCompare(b.name)); render(); toast(`${name} added.`); }
  catch(e){ setStatus("#tmStatus","Could not save: " + e.message); } }

/* ---------- the workbook's score, and the reviewer's read ---------- */
// The rows a finding is about: kept on the finding, or read back from "rows 6, 15 and 3 more".
const itemRows = f => (f.rows && f.rows.length) ? f.rows : ((String(f.where||"").match(/^rows? ([\d, ]+)/)||["",""])[1].split(",").map(Number).filter(Boolean));
// Score = the share of items (each blog in a tracker, each other tab) with no open critical or major finding.
function bookScore(){ const sh = S.sheet, total = sh.tabs.reduce((s,t)=>s+(t.kind==="tracker" ? (t.count||0) : 1),0), bad = new Set();
  sh.findings.forEach(f => { if(f.done || f.sev==="Minor") return; const rows = itemRows(f);
    if(f.items && f.items.length) f.items.forEach(k=>bad.add(k)); else if(rows.length) rows.forEach(n=>bad.add(f.tab+"#"+n)); else bad.add(f.tab); });
  const hit = Math.min(bad.size,total), score = total ? Math.round(100*(1-hit/total)) : null, crit = sh.findings.some(f=>!f.done && f.sev==="Critical");
  const decision = crit ? ["Rejected","A critical finding is open.","false_flag"] : score == null ? ["Verification required","","manual"] : score < 70 ? ["Rejected","Too many items have a serious problem.","false_flag"]
    : score < 85 ? ["Major corrections required","","fix"] : bookOpen() ? ["Minor corrections required","","fix"] : ["Approved","","pass"];
  return {score, decision, clean: total-hit, total}; }
function briefHtml(){ const sh = S.sheet, b = sh.brief;
  if(sh.asking) return `<p class="note" id="brief">An AI is now reading the file the way the client will. Its read of the work and the client's likely questions appear here in a few seconds.</p>`;
  if(!b || !(b.state || b.pattern || b.prevent)) return "";
  return `<section class="group" id="brief"><div class="card brief"><h4>The reviewer's read</h4><dl class="kv">${b.state?`<dt>Where it stands</dt><dd>${esc(b.state)}</dd>`:""}${b.pattern?`<dt>The pattern behind it</dt><dd>${esc(b.pattern)}</dd>`:""}${b.prevent?`<dt>How to stop it next time</dt><dd>${esc(b.prevent)}</dd>`:""}</dl>
    <p class="small muted">An AI's judgement from the findings below. Weigh it against what you know of the account.</p></div></section>`; }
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
  : sh.results.flatMap(x => { const row = sh.rows.find(r=>r.id===x.id); return x.done || !row ? [] : (x.remarks||[]).map(m=>`[${m.severity}] ${row.label}${m.where?" · "+m.where:""}: ${m.problem}`); }); };
// What the file holds, short enough to send: the AI reads this as the client would read the file.
function deliverableSummary(){ const sh = S.sheet, out = [];
  if(sh.kind==="book"){ out.push("Workbook tabs: " + sh.tabs.map(t=>`${t.name} (${t.kind}${t.count>1?`, ${t.count} rows`:""})`).join("; ").slice(0,2500));
    sh.tabs.forEach(t => { if(t.kind!=="tracker" || !t.rows) return; const c = t.c, cols = [c.iT,c.iMT,c.iMD,c.iS].filter(i=>i>=0); out.push(`\nTab “${t.name}” (tracker). Columns: ${c.head.filter(Boolean).join(", ").slice(0,600)}`);
      t.rows.slice(0,70).forEach(x => out.push(`row ${x.n}: ` + cols.map(i=>(x.r[i]||"").trim().slice(0,140)).join(" | "))); });
    sh.tabs.filter(t=>t.aoa && t.kind!=="tracker").slice(0,4).forEach(t => out.push(`\nTab “${t.name}” (${t.kind}):\n` + t.aoa.slice(0,40).map(r=>r.filter(Boolean).join(" | ")).filter(Boolean).join("\n").slice(0,2500)));
  } else { if(sh.plan) out.push(`${sh.plan.label}. ${sh.plan.what||""}`);
    sh.rows.forEach(r => out.push(r.text != null ? `\nPart ${r.id}: ${r.label}\n${r.text.slice(0,3500)}` : `row ${r.id}: ` + r.cells.map(c=>`${c.h}: ${c.v.replace(/\s+/g," ").slice(0,160)}`).join(" | "))); }
  return out.join("\n").slice(0,30000); }
function saveAfter(){ const sh = S.sheet; if(sh.kind==="book"){ if(sh.runId) api.update("runs", sh.runId, {results: bookState()}).catch(()=>{}); } else syncRun(); }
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
const customChecks = () => S.checks.filter(c=>c.on && c.origin!=="Core").slice(0,12).map(c=>({code:c.id,name:c.name,how:c.how}));
function afterButtons(){ const sh = S.sheet; if(api.kind==="demo") return "";
  const fixed = sh.kind==="book" ? `<button type="button" data-act="revisedBook" ${BOOK?"":`disabled title="Load the file again to build a corrected copy"`}>Download corrected Excel</button>` : isParts(sh) ? `<button type="button" data-act="revisedDoc">Download corrected Word file</button>` : "";
  return `<button type="button" class="primary" data-act="askClient">${sh.questions&&sh.questions.length?"Ask the client's questions again":"What will the client ask?"}</button>${fixed}<button type="button" data-act="reportXlsx">Download report (Excel)</button>`; }
const questionsAoa = () => [["No.","Client question","About","Why they would ask","Answer to have ready","Change in the file"]].concat((S.sheet.questions||[]).map((q,i)=>[i+1,q.question,q.about,q.why,q.answer,q.fix]));
function sheetOf(aoa, widths){ const ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = widths.map(w=>({wch:w})); return ws; }
function addSheet(wb, name, ws){ const i = wb.SheetNames.indexOf(name); if(i >= 0){ wb.SheetNames.splice(i,1); delete wb.Sheets[name]; } XLSX.utils.book_append_sheet(wb, ws, name); }
function reportXlsx(){ const sh = S.sheet, wb = XLSX.utils.book_new(), book = sh.kind==="book";
  addSheet(wb, "QC findings", sheetOf(book ? bookAoa() : anyAoa(), book ? [10,22,34,70,60,34,12,10] : [6,40,10,10,10,26,70,60,30,40]));
  if(sh.questions && sh.questions.length) addSheet(wb, "Client questions", sheetOf(questionsAoa(), [6,60,24,50,60,50]));
  if(sh.brief) addSheet(wb, "In short", sheetOf([["Where it stands",sh.brief.state||""],["The pattern behind it",sh.brief.pattern||""],["How to stop it next time",sh.brief.prevent||""]], [26,110]));
  downloadBytes(fileSafe(`${sh.client} ${sh.name} QC report`) + ".xlsx", XLSX.write(wb,{type:"array",bookType:"xlsx"}), XLSX_TYPE); }
// A copy of the loaded workbook with the corrections written into its cells, plus a tab that lists every change.
// Formulas and links are kept. Colours and bold are not: this library cannot write them.
async function revisedBook(btn){ const sh = S.sheet; if(!BOOK) return; btn.disabled = true; btn.textContent = "Correcting the file...";
  try{ const wb = XLSX.read(BOOK.bytes,{type:"array",cellStyles:true}), log = [["Tab","Cell","Before","After","Why"]];
    const put = (tab, a, val, why) => { const ws = wb.Sheets[BOOK.map[tab].sheet], cell = ws[a], old = cell ? String(cell.v == null ? "" : cell.v) : ""; if(old === val) return;
      ws[a] = Object.assign(cell && cell.l ? {l:cell.l} : {}, cell && cell.s ? {s:cell.s} : {}, {t:"s",v:val}); log.push([tab,a,old.slice(0,400),val.slice(0,400),why]); };
    // 1. Spelling and the brand name, in every tab. Web addresses are left alone.
    const forms = brandForms(), swaps = TYPOS.map(([bad,good])=>[new RegExp("\\b"+bad+"\\b","g"),good,"Spelling"])
      .concat(forms ? forms.slice(1).map(([f])=>[new RegExp("(?<![\\w./@-])"+f.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?![\\w/@-]|\\.\\w)","g"),forms[0][0],"Brand name written one way"]) : []);
    sh.tabs.forEach(t => { const m = BOOK.map[t.name]; if(!m) return; const ws = wb.Sheets[m.sheet]; Object.keys(ws).forEach(a => { const cell = ws[a]; if(a[0]==="!" || !cell || cell.t!=="s" || cell.f || typeof cell.v!=="string" || /^https?:\/\/\S+$/.test(cell.v.trim())) return;
      let nv = cell.v, why = ""; swaps.forEach(([re,to,w]) => { const x = nv.replace(re,to); if(x !== nv){ nv = x; why = w; } }); if(nv !== cell.v) put(t.name, a, nv, why); }); });
    // 2. Tracker rows with a finding: the AI writes the corrected cell. Links are never made up, so link findings stay open.
    const units = [], fixed = new Set();
    sh.tabs.forEach(t => { if(t.kind!=="tracker" || !t.rows || !BOOK.map[t.name]) return; const c = t.c, cols = [c.iT,c.iMT,c.iMD,c.iS].filter(i=>i>=0), notes = {};
      const note = (n,txt) => { (notes[n] = notes[n]||[]).push(txt); };
      sh.findings.forEach(f => { const m = f.tab===t.name && !f.done && f.src==="ai" && /^row (\d+)\b/.exec(f.where||""); if(m) note(Number(m[1]), `${f.where}: ${f.problem} ${f.fix||""}`); });
      t.rows.forEach(x => { const mt = (x.r[c.iMT]||"").replace(/\s+/g," ").trim().length, md = (x.r[c.iMD]||"").replace(/\s+/g," ").trim().length;
        if(c.iMT>=0 && mt > 60) note(x.n, `“${c.head[c.iMT]}” is ${mt} characters. Shorten it to 60 or fewer and keep the keyword.`); if(c.iMD>=0 && md > 160) note(x.n, `“${c.head[c.iMD]}” is ${md} characters. Shorten it to 160 or fewer.`); });
      t.rows.forEach(x => { if(notes[x.n]) units.push({id:units.length+1,t,x,cells:cols.map(i=>({h:c.head[i],v:(x.r[i]||"").trim().slice(0,1200)})).filter(k=>k.v),remarks:notes[x.n]}); }); });
    let aiNote = "";
    for(let i = 0; i < units.length; i += 10){ const b = units.slice(i,i+10); btn.textContent = `Correcting rows: ${i} of ${units.length}`;
      try{ const d = await api.fn("qc",{step:"revise",client:sh.client,profile:clientFacts(sh.client),units:b.map(u=>({id:u.id,cells:u.cells,remarks:u.remarks}))});
        (d.rows||[]).forEach(r => { const u = b.find(k=>k.id===r.id); if(!u) return; const m = BOOK.map[u.t.name]; r.changes.forEach(ch => { const ci = u.t.c.head.indexOf(ch.column); if(ci >= 0){ put(u.t.name, XLSX.utils.encode_cell({r:u.x.n-1+m.r0,c:ci+m.c0}), ch.value, ch.why || "QC remark"); fixed.add(u.t.name+"|"+u.x.n); } }); });
      }catch(e){ aiNote = e.message; break; } }
    // 3. What changed, what is still open, and the client's questions.
    if(log.length === 1) log.push(["","","","","Nothing could be corrected automatically. See “Still to fix by hand”."]);
    addSheet(wb, "QC changes", sheetOf(log, [26,8,60,60,34]));
    const left = sh.findings.filter(f => !f.done && !/^B[56]$/.test(f.check) && !(f.check==="B1" && !aiNote) && !(f.src==="ai" && fixed.has(f.tab+"|"+((/^row (\d+)/.exec(f.where||"")||[])[1]))));
    addSheet(wb, "Still to fix by hand", sheetOf([["Severity","Tab","Where","Problem","Do this"]].concat(left.map(f=>[f.sev,f.tab,f.where,f.problem,f.fix])), [10,22,34,70,60]));
    if(sh.questions && sh.questions.length) addSheet(wb, "Client questions", sheetOf(questionsAoa(), [6,60,24,50,60,50]));
    downloadBytes(fileSafe(`${sh.client} ${sh.name} corrected`) + ".xlsx", XLSX.write(wb,{type:"array",bookType:"xlsx"}), XLSX_TYPE);
    toast(`${plural(log.length-1,"cell","cells")} corrected. The tab “QC changes” lists each one.` + (aiNote ? " Some rows were not corrected: " + aiNote : ""));
  }catch(e){ setStatus("#reportStatus","The corrected file could not be built: " + e.message); }
  btn.disabled = false; btn.textContent = "Download corrected Excel"; }
// A document, part by part: each part with remarks is rewritten by the AI, the rest is kept word for word.
async function revisedDoc(btn){ const sh = S.sheet; btn.disabled = true; const out = []; let changed = 0;
  try{ for(const row of sh.rows){ const x = sh.results.find(y=>y.id===row.id), rem = x && !x.done ? (x.remarks||[]).map(m=>`${m.where?m.where+": ":""}${m.problem} ${m.fix||""}`) : [];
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
  S.sheet = Object.assign({client:sh.client,name:sh.name,baseUrl:"",link:"",sample:false,kind:"any",src,plan:null,planState:"",note:"",rows:[],results:null,mode:"",runId:null}, extra||{});
  S.importNote = ""; buildUnits(); }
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
  sh.plan = mergePlan(plan, src); sh.planState = plan ? "ai" : "rules"; buildUnits(); render(); }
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
async function runAny(btn){ const sh = S.sheet, n = sh.rows.length; if(!n) return;
  if(!sh.client){ setStatus("#gateStatus","Enter the client name at the top first, so the run is saved to the right client."); const c = $("#impClient"); if(c) c.focus(); return; }
  setStatus("#gateStatus",""); btn.disabled = true; btn.textContent = "Running...";
  const heavy = sh.rows.some(r=>(r.cells||[]).some(c=>/^(content_link|strategy_link)$/.test(c.role) && /https?:\/\//i.test(c.v))), size = heavy ? 1 : isParts(sh) ? 2 : 6, uw = unitWords(sh);
  const batches = []; for(let i = 0; i < n; i += size) batches.push(sh.rows.slice(i,i+size));
  const plan = sh.plan || {}, got = []; let mode = "ai", aiError = "", done = 0;
  const base = {step:"review",client:sh.client,name:sh.name,profile:clientFacts(sh.client),plan:{type:plan.type,label:plan.label,what:plan.what,focus:plan.focus},
    checks:S.checks.filter(c=>c.on && c.origin!=="Core").slice(0,12).map(c=>({code:c.id,name:c.name,how:c.how})), context:isParts(sh) ? sh.rows.map(r=>`${r.id}. ${r.label}`).join("\n").slice(0,3000) : ""};
  const prog = $("#gateProg"), bar = $("#gateBar"); if(prog) prog.hidden = false;
  const show = () => { if(bar) bar.style.width = Math.round(done/n*100) + "%"; setStatus("#gateProgText", done < n ? `${heavy?"Opening documents and checking":"Checking"}: ${done} of ${n} ${uw[1]} done${heavy?". A long document takes up to a minute.":""}` : "Saving the report"); };
  const runBatch = async units => { let last; for(let t = 0; t < 2; t++){ try{ const data = await api.fn("qc", Object.assign({units}, base));
      if(!data || !Array.isArray(data.results)) throw new Error("The server returned an unexpected reply."); return data; }catch(e){ last = e; if(/sign in|session|preview/i.test(e.message)) break; } } throw last; };
  show();
  try{
    let next = 0; const worker = async () => { while(next < batches.length){ const b = batches[next++], data = await runBatch(b);
      got.push(...data.results); if(data.mode !== "ai"){ mode = "rules"; aiError = data.aiError || aiError; } done += b.length; show(); } };
    await Promise.all(heavy ? [worker(), worker(), worker()] : [worker(), worker()]);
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
  const rem = x.remarks||[], skips = Object.entries(x.res).filter(([,r])=>r.s==="skip"), off = skips.filter(([,r])=>/^(AI check did not run|Not checked|No result)/.test(r.note||"")), ask = skips.filter(e=>!off.includes(e));
  const bare = Object.entries(x.res).filter(([id,r])=>r.s==="fail" && !rem.some(m=>m.check===id)), o = x.opened||{};
  return `<article class="exhibit ${v}${x.done?" done":""}">
    <header><span class="rowno">${part?"PART":"ROW"} ${String(row.id).padStart(2,"0")}</span><span class="url"><b>${esc(row.label)}</b></span>${x.done?`<span class="pill good">Resolved</span>`:""}<span class="stamp ${v}">${v==="pass" ? (rem.length?"Pass with notes":"Ready") : STAMP[v]}</span></header>
    <div class="cols">
      <div><h4>What was checked</h4>${x.summary?`<p>${esc(x.summary)}</p>`:""}
        ${openedLine(o.content,"the content")}${openedLine(o.strategy,"the brief")}${openedLine(o.page,"the live page")}
        ${key.length?`<dl class="kv small">${key.map(c=>`<dt>${esc(c.h)}</dt><dd>${esc(c.v.replace(/\s*\n\s*/g," · ").slice(0,180))}</dd>`).join("")}</dl>`:""}
        ${part?`<p class="small muted">Starts: ${esc(row.text.replace(/\s+/g," ").slice(0,180))}…</p>`:""}</div>
      <div><h4>${rem.length||bare.length?"What to fix":"What the tool found"}</h4>
        ${rem.length?`<ol class="remarks">${rem.map(m=>`<li><span class="pill ${SEVP[m.severity]||"warn"}">${esc(m.severity)}</span> ${m.where?`<b>${esc(m.where)}:</b> `:""}${esc(m.problem)}${m.fix?`<span class="fixline"><b>Do this:</b> ${esc(m.fix)}</span>`:""}${m.check?`<span class="small muted">${esc(ckName(m.check))} · ${m.check[0]==="R"?"Rule":"AI review"}</span>`:""}</li>`).join("")}</ol>`:""}
        ${bare.length?`<ul class="clean">${bare.map(([id,r])=>`<li><span class="failed">Failed · ${sev(id)}:</span> ${esc(ckName(id))}${r.note?`. ${esc(r.note)}`:""}</li>`).join("")}</ul>`:""}
        ${ask.length?`<ul class="clean">${ask.map(([id,r])=>`<li><span class="undecided">Verify yourself:</span> ${esc(ckName(id))}${r.note?`. ${esc(r.note)}`:""}</li>`).join("")}</ul>`:""}
        ${off.length?`<p class="small muted">${esc(off[0][1].note)} ${plural(off.length,"check was","checks were")} not run on this ${part?"part":"row"}.</p>`:""}
        ${!rem.length&&!bare.length&&!skips.length?`<p class="small muted">All ${Object.keys(x.res).length} checks passed.</p>`:""}</div>
    </div>
    ${!x.done && (rem.length || v!=="pass")?`<div class="acts noprint">${rem.length?`<button type="button" data-act="copyRemarks" data-id="${x.id}">Copy remarks</button>`:""}${v!=="pass"?`<button type="button" data-act="markFixed" data-id="${x.id}">Mark resolved</button>`:""}</div>`:""}
  </article>`; }
const AVHEAD = {fix:["Fix before sending","Each card lists what is wrong and what to do instead."],manual:["Check these yourself","The tool could not open or decide these."],pass:["Ready","Nothing here holds these back. Minor notes are worth a look."]};
function anyReportHtml(){ const sh = S.sheet, res = sh.results, vs = res.map(verdict), c = k => vs.filter(v=>v===k).length, uw = unitWords(sh), q = qcScore(), ap = sh.approvals||{};
  const open = res.filter((x,i)=>vs[i]!=="pass" && !x.done).length, nFix = res.filter((x,i)=>vs[i]==="fix" && !x.done).length, nMan = res.filter((x,i)=>vs[i]==="manual" && !x.done).length, nextLevel = LEVELS.find(l=>!ap[l[0]]);
  const hasCrit = x => !x.done && Object.entries(x.res).some(([id,r])=>r.s==="fail" && sev(id)==="Critical");
  const flt = S.reportFilter || "all", keep = o => flt==="all" || (flt==="critical" ? hasCrit(o.x) : o.v===flt);
  const tally = {}; res.forEach(x => { if(!x.done) Object.entries(x.res).forEach(([id,r]) => { if(r.s==="fail") tally[id] = (tally[id]||0)+1; }); });
  const top = Object.entries(tally).sort((p,r)=>(WEIGHT[sev(r[0])]-WEIGHT[sev(p[0])]) || (r[1]-p[1]))[0];
  const links = res.flatMap(x=>Object.values(x.opened||{}).filter(Boolean)), nRem = res.reduce((s,x)=>s+(x.done?0:(x.remarks||[]).length),0), notes = res.filter((x,i)=>vs[i]==="pass" && (x.remarks||[]).length).length;
  const said = [c("fix")?plural(c("fix"),uw[0]+" needs",uw[1]+" need")+" a fix":"", c("manual")?plural(c("manual"),uw[0]+" needs",uw[1]+" need")+" a person to check":"", c("pass")?plural(c("pass"),uw[0]+" is",uw[1]+" are")+" ready":""].filter(Boolean).join(". ");
  const todo = [
    nFix ? `<b>Fix ${plural(nFix,uw[0],uw[1])}.</b> Each card below lists what is wrong and what to write instead. “Copy remarks” puts a card's remarks on your clipboard, ready to paste to the writer or into your own QC sheet. Press “Mark resolved” when a card is fixed.` : "",
    nMan ? `<b>Check ${plural(nMan,uw[0],uw[1])} yourself.</b> The tool could not open or decide these. Each card says what to verify. Then press “Mark resolved”.` : "",
    !open && nextLevel ? `<b>Get the ${nextLevel[0]} sign-off.</b> Scroll to Sign-off below. ${nextLevel[1]} is next.` : "",
    !open && !nextLevel ? `<b>Send it.</b> All three sign-offs are in. This deliverable is approved for the client.` : ""].filter(Boolean);
  const chips = [["all","All",res.length],["critical","Critical",res.filter(hasCrit).length],["fix","Fix",c("fix")],["manual","Verify",c("manual")],["pass","Ready",c("pass")]];
  const groups = ["fix","manual","pass"].map(k => { const items = res.map((x,i)=>({x,v:vs[i]})).filter(o=>o.v===k && keep(o)); if(!items.length) return "";
    const cards = items.map(o=>{const row=sh.rows.find(y=>y.id===o.x.id); return row?anyExhibit(o.x,row,o.v):""}).join("");
    return k==="pass" ? `<details class="group safe" ${flt==="pass"||!open?"open":""}><summary>${AVHEAD[k][0]} (${items.length})${notes?`, ${notes} with minor notes`:""}. Show these</summary><div class="group" style="margin-top:10px">${cards}</div></details>`
      : `<section class="group"><header><h2>${AVHEAD[k][0]} <span class="muted num">(${items.length})</span></h2><span class="small muted">${AVHEAD[k][1]}</span></header>${cards}</section>`; }).join("");
  return `<div class="card report" id="report">
      <div class="row" style="align-items:flex-start"><div class="stack" style="gap:6px;flex:1;min-width:260px"><h4>QC report · ${esc(sh.client)} · ${esc(sh.name)} · ${esc(fmtD(today()))}</h4>
        <p class="headline"><span class="hi">${open?"Do not send this yet.":"Cleared to send."}</span></p>
        <p>${sh.plan&&sh.plan.label?`<b>${esc(sh.plan.label)}.</b> `:""}${said}.</p>
        <p><span class="stamp ${q.decision[2]}" style="font-size:13px;padding:2px 11px">${q.decision[0]}</span>${q.decision[1]?` <span class="small muted" style="margin-left:6px">${q.decision[1]}</span>`:""}</p></div>
        <div class="stack" style="gap:4px;align-items:center">${scoreRing(q.score, q.decision[2])}<h4>QC score</h4></div></div>
      <div class="todo"><h4>What to do now</h4><ol>${todo.map(t=>`<li>${t}</li>`).join("")}</ol>${open?`<p class="small muted">When nothing is left open, this turns to “Cleared to send” and the sign-offs unlock.</p>`:""}</div>
      <div class="counts"><div><b>${q.open.Critical}</b><span class="pill crit">Critical</span></div><div><b>${q.open.Major}</b><span class="pill warn">Major</span></div><div><b>${q.open.Minor}</b><span class="pill neutral">Minor</span></div><div><b>${q.verify}</b><span class="small muted">checks to verify by hand</span></div><div><b>${nRem}</b><span class="small muted">remarks to act on</span></div></div>
      <p class="small muted">${plural(res.length,uw[0],uw[1])} checked. ${links.length?`${links.filter(l=>l.ok).length} of ${links.length} linked documents and pages opened. `:""}${sh.mode==="ai"?"Rule checks and the AI review ran.":"Rule checks ran. The AI review did not run."} Saved to client history.</p>
      ${top?`<p class="small">Check that failed most: <b>${esc(ckName(top[0]))}</b> (${sev(top[0])}, ${plural(top[1],uw[0],uw[1])}).</p>`:""}
      ${sh.aiError?`<p class="note warn">The AI review did not run: ${esc(sh.aiError)}</p>`:""}
      <div class="chips noprint" role="group" aria-label="Show">${chips.map(ch=>`<button type="button" class="${flt===ch[0]?"on":""}" data-act="filter" data-id="${ch[0]}" ${ch[2]||ch[0]==="all"?"":"disabled"}>${ch[1]} <span class="num">${ch[2]}</span></button>`).join("")}</div>
      <div class="row noprint"><span class="small muted" id="reportStatus"></span><span class="row">${afterButtons()}<button type="button" data-act="downloadCsv">${api.kind==="demo"?"Copy report as CSV":"Download remarks (CSV)"}</button>${api.kind==="demo"?"":`<button type="button" data-act="printReport">Print or save as PDF</button>`}<button type="button" data-act="copyReport">Copy all remarks</button></span></div>
    </div>${briefHtml()}${questionsHtml()}${groups || `<p class="note">Nothing matches this filter.</p>`}
    <details class="group safe" ${open?"":"open"}><summary>Sign-off and QC checklist. ${open?"Opens when nothing is left to fix":"Ready for sign-off"}</summary><div class="group" style="margin-top:10px">${qcHtml()}</div></details>${sendHtml()}${sh.client?feedbackHtml(sh.client, sh.name):""}`; }
function remarksText(x, row){ const rem = x.remarks||[], extra = Object.entries(x.res).filter(([id,r])=>r.s!=="pass" && !rem.some(m=>m.check===id) && r.note);
  return [row.label].concat(rem.map((m,i)=>`${i+1}. [${m.severity}] ${m.where?m.where+": ":""}${m.problem}${m.fix?" Do this: "+m.fix:""}`), extra.map(([id,r])=>`- ${r.s==="fail"?"Failed":"Verify"}: ${ckName(id)}. ${r.note}`)).join("\n"); }
function anySummary(){ const sh = S.sheet, res = sh.results, vs = res.map(verdict), q = qcScore(), open = res.filter((x,i)=>vs[i]!=="pass" && !x.done).length;
  const lines = [`${sh.name}, ${sh.client} (${fmtD(today())})`, `QC score: ${q.score==null?"n/a":q.score+"/100"}. Decision: ${q.decision[0]}.`, open ? `Do not send yet. ${open} still open.` : "Cleared to send.", ""];
  res.forEach((x,i) => { const row = sh.rows.find(y=>y.id===x.id); if(!row || (vs[i]==="pass" && !(x.remarks||[]).length)) return; lines.push(`${STAMP[vs[i]].toUpperCase()}${x.done?" (resolved)":""} · ` + remarksText(x,row), ""); });
  return lines.join("\n").trim(); }
function anyAoa(){ const sh = S.sheet, head = ["No.","Item","Verdict","Resolved","Severity","Where","Problem","Do this","Check","Document"];
  const rows = sh.results.flatMap(x => { const row = sh.rows.find(y=>y.id===x.id); if(!row) return []; const v = STAMP[verdict(x)], doc = ((x.opened||{}).content||(x.opened||{}).page||{}).url || "", rem = x.remarks||[];
    const extra = Object.entries(x.res).filter(([id,r])=>r.s!=="pass" && !rem.some(m=>m.check===id) && r.note).map(([id,r])=>[row.id,row.label,v,x.done?"Yes":"",r.s==="fail"?sev(id):"Verify","",r.note,"",ckName(id),doc]);
    const out = rem.map(m=>[row.id,row.label,v,x.done?"Yes":"",m.severity,m.where,m.problem,m.fix,m.check?ckName(m.check):"",doc]).concat(extra);
    return out.length ? out : [[row.id,row.label,v,"","","","No issues found","","",doc]]; });
  return [head].concat(rows); }
const anyCsv = () => anyAoa().map(r=>r.map(csvCell).join(",")).join("\r\n");

/* ---------- report output ---------- */
function summaryText(){ const sh = S.sheet, res = sh.results, vs = res.map(verdict), c = k => vs.filter(v=>v===k).length, open = res.filter((x,i)=>vs[i]!=="pass" && !x.done).length;
  const q = qcScore();
  const lines = [`${sh.name}, ${sh.client} (${fmtD(today())})`, `QC score: ${q.score==null?"n/a":q.score+"/100"}. Decision: ${q.decision[0]}.`, `Open issues: ${q.open.Critical} critical, ${q.open.Major} major, ${q.open.Minor} minor. ${q.verify} to verify by hand.`, open ? `Verdict: do not send yet. ${plural(open,"row","rows")} still open.` : "Verdict: cleared to send.",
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
function copyText(text, btn, done){ const old = btn.textContent; const ok = () => { btn.textContent = done; setTimeout(()=>{ btn.textContent = old; }, 1600); }, no = () => { btn.textContent = "Copy failed"; };
  try{ navigator.clipboard.writeText(text).then(ok, no); }catch(e){ no(); } }
function downloadFile(name, text, type){ const a = document.createElement("a"), url = URL.createObjectURL(new Blob(["﻿" + text], {type}));
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url), 2000); }
const fileSafe = s => String(s||"report").replace(/[^A-Za-z0-9 ._-]+/g," ").replace(/\s+/g," ").trim().slice(0,60) || "report";

/* ---------- import ---------- */
function textToAoa(t){ const lines = t.split(/\r?\n/);
  if(lines[0].includes("\t")) return lines.map(l=>l.split("\t"));
  if(window.XLSX){ const wb = XLSX.read(t,{type:"string"}); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:false}); }
  return lines.map(l=>l.split(",")); }
// One worksheet as rows. Where a cell is linked text or a file chip, the address behind it is added to the cell.
// base: the workbook's own address. A link to another tab of the same workbook ("#gid=12" or "#'Tab name'!A1") is turned into a full address the server can open.
function wsAoa(ws, base){ const aoa = XLSX.utils.sheet_to_json(ws,{header:1,raw:false,defval:"",blankrows:true});
  const full = t => { if(/^https?:\/\//i.test(t)) return t; if(!base || t[0] !== "#") return "";
    if(/^#gid=\d+/.test(t)) return base + "/edit" + t; const m = t.slice(1).match(/^'((?:[^']|'')+)'!|^([^!]+)!/); return m ? base + "/edit#sheet=" + encodeURIComponent((m[1]||m[2]).replace(/''/g,"'")) : ""; };
  try{ const rg = XLSX.utils.decode_range(ws["!ref"]); Object.keys(ws).forEach(k => { const c = ws[k]; if(k[0]==="!" || !c || !c.l) return; const t = full(String(c.l.Target||"")); if(!t) return;
    const a = XLSX.utils.decode_cell(k), row = aoa[a.r-rg.s.r]; if(!row) return; const i = a.c-rg.s.c, cur = String(row[i]==null?"":row[i]); if(!/https?:\/\//i.test(cur)) row[i] = (cur ? cur+" " : "") + t; }); }catch(e){ /* an empty sheet has no range */ }
  return aoa; }
const rowKey = r => (r||[]).map(c=>String(c==null?"":c).replace(/https?:\/\/\S+/g,"").trim()).filter(Boolean).join("|");
// like: the header row of the tab the person meant, used to find that tab in a workbook with several.
function bytesToAoa(bytes, like, base){ if(!window.XLSX) return textToAoa(new TextDecoder().decode(bytes));
  const wb = XLSX.read(bytes,{type:"array"}), all = wb.SheetNames.map(n=>wsAoa(wb.Sheets[n], base));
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
    if(!/^https:\/\/(docs\.google\.com\/spreadsheets\/|drive\.google\.com\/)/i.test(link)){ // a Google Doc, Slides file or web page
      const gfile = (link.match(/^https:\/\/docs\.google\.com\/(?:document|presentation)\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{20,})/)||[])[1], uploaded = gfile && /[?&]rtpof=true/.test(link);
      // A Word or PowerPoint file that was uploaded to Drive: take the file itself, so the logo and font checks can run.
      const asFile = async () => { const x = await api.fn("fetch-sheet",{url:link}), o = await officeDoc(toBytes(x.base64), ""); if(!o) throw new Error("This file could not be read. Upload it instead."); setAny(o, {link}); afterImport(); toast("File opened."); };
      if(uploaded){ try{ await asFile(); return; }catch(e){ /* fall back to reading it as a Google file */ } }
      let d; try{ d = await api.fn("qc",{step:"read",url:link}); }catch(e){ if(gfile && !uploaded){ try{ await asFile(); return; }catch(e2){ /* show the first error */ } } throw e; }
      if(!d || !d.text) throw new Error("The server returned an unexpected reply.");
      setAny({type:"doc",title:d.title||"",text:d.text,headings:(d.headings||[]).map(h=>h.text),words:d.words||0,truncated:Boolean(d.truncated)},{link});
      if(!S.sheet.name && d.title) S.sheet.name = d.title.replace(/ - Google (Docs|Slides)$/,"").slice(0,80);
      afterImport(); toast("Link opened."); return; }
    const data = await api.fn("fetch-sheet",{url:link});
    if(!data || !data.base64) throw new Error("The server returned an unexpected reply.");
    const bytes = toBytes(data.base64);
    const base = (link.match(/^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/[^/]+/)||[""])[0].replace(/\/u\/\d+/,"");
    if(String.fromCharCode(...bytes.subarray(0,4)) === "%PDF") throw new Error("PDF files cannot be read yet. Open the file in Google Docs and paste that link, or paste its text.");
    const office = /csv|text\/plain/i.test(data.contentType||"") ? null : await officeDoc(bytes, "");
    if(office){ setAny(office, {link}); afterImport(); toast("File opened."); return; }
    if(!/csv|text\/plain/i.test(data.contentType||"") && window.XLSX){ let tabs = []; try{ tabs = bookTabs(bytes, base); }catch(e){ /* not a workbook */ } if(tabs.length >= 3){ setBook(tabs, {link}); render(); toast(`${tabs.length} tabs read.`); return; } }
    const aoa = /csv|text\/plain/i.test(data.contentType||"") ? textToAoa(new TextDecoder().decode(bytes)) : bytesToAoa(bytes, "", base);
    const err = importAoa(aoa, {link});
    if(err){ btn.disabled = false; btn.textContent = "Open it"; setStatus("#impStatus", err); return; }
    // A CSV copy of a sheet drops the address behind linked text and file chips. An Excel copy keeps it.
    if(S.sheet.kind==="any" && linksLost(S.sheet.src)){ setStatus("#impStatus","Reading the links inside the sheet.");
      try{ const x = await api.fn("fetch-sheet",{url:link,format:"xlsx"}), aoa2 = bytesToAoa(toBytes(x.base64), rowKey(S.sheet.src.head), base); if(aoa2.length > 1) importAoa(aoa2, {link}); }catch(e){ /* keep the first copy */ } }
    afterImport(); toast("Sheet opened.");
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
    <section class="pitch"><div class="logo"><i>P</i>PerformIQ</div>
      <div class="stack" style="gap:18px"><span class="eyebrow">Deliverable QA gate for agencies</span><h1>Your client should not be your <em>fact-checker.</em></h1><p>Every audit, QC sheet and deck goes through the same gate before it is sent. The gate opens each live page, strikes out wrong flags, stops risky recommendations, and turns every error a client catches into a test that runs forever.</p></div>
      <div class="mock" aria-hidden="true"><div class="row"><span class="mono">Sample report · Blog QC sheet</span><span class="stamp false_flag">Rejected</span></div>
        <div class="row" style="justify-content:flex-start;gap:18px;flex-wrap:nowrap">${scoreRing(86,"fix",96)}<div class="stack" style="gap:7px"><span><b>3</b> false flags struck out before the client saw them</span><span><b>7,500</b> sessions a month kept out of risk</span><span><b>9</b> checks on every row</span></div></div></div>
      <div class="proof"><div><b>1</b><span>Paste the link to your sheet</span></div><div><b>2</b><span>Live pages are read, every check runs</span></div><div><b>3</b><span>Send only when the gate clears</span></div></div>
    </section>
    <section class="signin">${api.kind==="demo"?`<div class="box"><h1>Preview workspace</h1><p class="muted">This preview runs in your browser with fictional clients and sheets. It shows how the hosted tool looks and works. It cannot open websites or Google links, so it uses the evidence written in the sheet.</p><button class="primary" type="button" data-act="demoEnter">Open the preview</button><p class="small muted">You enter as a sample user, Meera Nair. No email or password is asked for.</p></div>`:`<form class="box" id="authForm" novalidate>${form}</form>`}</section></div>`; }
const TITLES = {overview:"Dashboard",gate:"Check a file",checks:"Checklist",history:"Clients",failures:"Repeat problems",teams:"Teams and Outlook",guide:"Help"};
function render(){
  if(!S.booted){ $("#root").innerHTML = `<p style="padding:24px" class="muted">Loading...</p>`; return; }
  if(!S.user){ $("#root").innerHTML = authView(); return; }
  const r = route(), pfOpen = processFailures().filter(p => (S.proc[p.key]||"Open") !== "Fixed").length;
  const empty = r==="overview" && !S.runs.length;
  $("#root").innerHTML = `<div class="app">
    <aside class="rail"><div class="logo"><i>P</i>PerformIQ</div>
      <nav>${NAV.map(n=>`<a href="#${n[0]}" class="${n[0]===r?"on":""}">${IC[n[0]]}<span>${TITLES[n[0]]}</span>${n[0]==="failures"&&pfOpen?`<span class="count">${pfOpen}</span>`:""}</a>`).join("")}</nav>
      <div class="railfoot">${S.aiOn==null?"":`<span class="pill ${S.aiOn?"good":"neutral"}" style="align-self:flex-start">AI checks: ${S.aiOn?"on":"off"}</span>`}<span>${api.kind==="demo"?"Preview, fictional data":api.kind==="local"?"Local workspace":"Team workspace"} · ${plural(S.clients.length,"client","clients")}</span><button type="button" data-act="refresh">Refresh data</button></div></aside>
    <div class="col"><header class="top"><h1>${TITLES[r]}</h1>
      <div class="tools">${r==="overview"&&S.clients.length?`<select id="filter" aria-label="Client filter"><option value="all">All clients</option>${S.clients.map(c=>`<option ${S.filter===c?"selected":""}>${esc(c)}</option>`).join("")}</select>`:""}
        ${r!=="gate"?`<a href="#gate"><button class="primary" type="button">Check a file</button></a>`:""}
        <span class="userchip"><span class="avatar">${esc(S.user.name.split(/\s+/).map(w=>w[0]||"").join("").slice(0,2).toUpperCase())}</span><span><b>${esc(S.user.name)}</b><br><span class="muted small">${esc(S.user.role||S.user.email)}</span></span></span>
        <button type="button" data-act="signout">Sign out</button></div></header>
      <main><div class="wrap">${S.error?`<div class="banner" role="alert"><span>${esc(S.error)}</span><button type="button" data-act="dismiss">Dismiss</button></div>`:""}
        ${S.recovery?`<form id="newPassForm" class="card noprint"><h2>Set a new password</h2><div class="grid g2"><label>New password (at least 8 characters)<input id="npPass" type="password" autocomplete="new-password" required minlength="8"></label><label>Type it again<input id="npPass2" type="password" autocomplete="new-password" required minlength="8"></label></div><div class="row"><span class="small" id="npMsg" role="alert" style="color:var(--crit)"></span><button class="primary" type="submit">Save the new password</button></div></form>`:""}
        ${empty?`<div class="card"><h2 style="font-size:24px">Welcome, ${esc(S.user.name.split(/\s+/)[0])}. <span class="hi">Nothing has been through the gate <em>yet.</em></span></h2><p class="muted">Paste the link to anything your team is about to send: a QC sheet, a blog list, a content strategy, meta tags, an audit, a report. The tool reads it in your own format, checks it and saves the result here.</p><div><a href="#gate"><button class="primary" type="button">Check your first deliverable</button></a></div></div>`:V[r]()}</div></main></div></div>`;
  saveDraft();
}
function route(){ const h = location.hash.replace("#",""); return V[h] ? h : "gate"; }
function setStatus(id, text){ const el = $(id); if(el) el.textContent = text; }
window.addEventListener("hashchange", () => { render(); const m = document.querySelector("main"); if(m) m.scrollTop = 0; });
async function enter(user){ S.user = user; S.booted = false; render(); await loadAll(); loadDraft(); S.sheet.asking = false; S.aiOn = await api.aiOn(); S.booted = true;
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
  else if(a==="bookDone"){ const f = sh.findings[Number(id)]; if(f){ f.done = true; const cleared = !bookOpen(), run = S.runs.find(r=>r.id===sh.runId); if(run) run.cleared = cleared; if(sh.runId) api.update("runs", sh.runId, {cleared, results: bookState()}).catch(()=>{}); render(); } }
  else if(a==="copyRemarks"){ const x = sh.results.find(y=>String(y.id)===id), row = x && sh.rows.find(r=>r.id===x.id); if(x && row) copyText(remarksText(x,row), b, "Copied"); }
  else if(a==="openRun") openRun(id, b);
  else if(a==="approve"){ const why = signBlock(id); if(why){ setStatus("#reportStatus", why); return; } sh.approvals = sh.approvals || {}; sh.approvals[id] = {by:S.user.name, at:today()}; syncRun(); render(); toast(id==="L3" ? "L3 signed. Approved for client delivery." : `${id} signed.`); }
  else if(a==="togglePaste"){ S.showPaste = !S.showPaste; render(); }
  else if(a==="loadSample"){ setRows(SAMPLE_ROWS, "Sample rows. They are fictional and have no live site, so the gate uses the evidence written in the sheet.", {sample:true,baseUrl:""}); if(!S.sheet.name) S.sheet.name = "Sample blog QC sheet"; if(!S.sheet.client) S.sheet.client = "Sample client"; render(); }
  else if(a==="dropFalse"){ const ids = sh.results.filter(x=>verdict(x)==="false_flag").map(x=>x.id), before = {rows:sh.rows, results:sh.results};
    sh.rows = sh.rows.filter(r=>!ids.includes(r.id)); sh.results = sh.results.filter(x=>!ids.includes(x.id)); if(S.reportFilter==="false_flag") S.reportFilter = "all"; syncRun(); render();
    toast(`${plural(ids.length,"false flag","false flags")} removed from the sheet.`, "Undo", () => { sh.rows = before.rows; sh.results = before.results; syncRun(); render(); }); }
  else if(a==="filter"){ S.reportFilter = id; render(); const rp = $("#report"); if(rp && rp.scrollIntoView) rp.scrollIntoView({block:"start"}); }
  else if(a==="downloadClean"){ if(api.kind==="demo") copyText(clearedCsv(), b, "Copied"); else downloadFile(fileSafe(`${sh.client} ${sh.name} cleared rows`) + ".csv", clearedCsv(), "text/csv;charset=utf-8"); }
  else if(a==="markFixed"){ const x = sh.results.find(y=>String(y.id)===id); if(x) x.done = true; syncRun(); render(); }
  else if(a==="teamsSend") teamsSend(b, pickedTeam(), sendMessage());
  else if(a==="mailSend") mailSend(pickedTeam());
  else if(a==="mailCopy"){ const m = sendMessage(); copyText(m.title + "\n\n" + sendText(m, 6000), b, "Copied"); }
  else if(a==="teamTest"){ const t = (S.teams||[]).find(x=>String(x.id)===id); teamsSend(b, t, {title:"PerformIQ test message", ready:true, status:"The Teams link works.", summary:`QC results for ${t?t.name:"this team"} will be posted here.`, items:[], by:S.user.name}); }
  else if(a==="teamRemove"){ if(b.dataset.sure!=="1"){ b.dataset.sure = "1"; b.textContent = "Click again to remove"; return; } b.disabled = true;
    api.update("checks", id, {active:false}).then(() => { S.teams = (S.teams||[]).filter(t=>String(t.id)!==id); render(); toast("Team removed."); }).catch(e => { b.disabled = false; toast("Could not remove: " + e.message); }); }
  else if(a==="copyReport") copyText(sh.kind==="book" ? bookSummary() : sh.kind==="any" ? anySummary() : summaryText(), b, "Copied");
  else if(a==="downloadCsv"){ const csv = sh.kind==="book" ? bookCsv() : sh.kind==="any" ? anyCsv() : reportCsv(); if(api.kind==="demo") copyText(csv, b, "Copied"); else downloadFile(fileSafe(`${sh.client} ${sh.name} QC report`) + ".csv", csv, "text/csv;charset=utf-8"); }
  else if(a==="printReport") window.print();
  else if(a==="importPaste"){ const t = $("#impPaste").value; if(!t.trim()){ setStatus("#impStatus","Paste the rows first, including the header row."); return; }
    const first = t.trim().split(/\r?\n/)[0];
    if(!first.includes("\t") && (first.match(/,/g)||[]).length < 2){ S.showPaste = false; setAny(docSrc("", t)); afterImport(); return; } // plain text, not a table
    const err = importAoa(textToAoa(t)); if(err) setStatus("#impStatus",err); else { S.showPaste = false; afterImport(); } }
});
document.addEventListener("submit", ev => { ev.preventDefault(); const id = ev.target.id;
  if(id==="fbForm"){ saveFeedback(ev.target); return; }
  if(id==="profileForm"){ const c = S.histClient, text = $("#profileText").value.trim().slice(0,2000);
    api.update("clients", S.clientIds[c], {profile:text}).then(() => { S.profiles[c] = text; setStatus("#profileStatus","Saved. The next run for this client will use it."); }).catch(e => setStatus("#profileStatus", /profile/i.test(e.message) ? "The database needs one small update before this can be saved. See \"Client notes\" in the README." : e.message)); return; }
  if(id==="teamForm"){ saveTeam(); return; }
  if(id==="checkForm") addCheck(); else if(id==="authForm") submitAuth(); else if(id==="linkForm") importLink(); else if(id==="newPassForm") submitNewPassword(); });
document.addEventListener("change", ev => { const t = ev.target;
  if(t.id==="sendTeam"){ S.sendTeam = t.value; return; }
  if(t.id==="histClient"){ S.histClient = t.value; render(); }
  else if(t.id==="filter"){ S.filter = t.value; render(); }
  else if(t.id==="auShow"){ ["#auPass","#auPass2"].forEach(s => { const el = $(s); if(el) el.type = t.checked ? "text" : "password"; }); }
  else if(t.dataset && t.dataset.sheet){ S.sheet[t.dataset.sheet] = t.value.trim(); }
  else if(t.dataset && t.dataset.qc){ S.sheet.qc = S.sheet.qc || {}; S.sheet.qc[t.dataset.qc] = t.checked; syncRun(); render(); }
  else if(t.dataset && t.dataset.toggle){ const c = chk(t.dataset.toggle); if(c){ c.on = t.checked; api.update("checks", c.dbid, {active:c.on}).catch(fail); } }
  else if(t.dataset && t.dataset.proc){ const [client,code] = t.dataset.proc.split("|"); S.proc[t.dataset.proc] = t.value; render();
    api.setProc({client_id:S.clientIds[client],check_code:code,status:t.value}).catch(fail); }
  else if(t.id==="impFile" && t.files && t.files[0]){ const f = t.files[0], base = f.name.replace(/\.[^.]+$/,"");
    if(/\.(doc|ppt|pdf)$/i.test(f.name)){ setStatus("#impStatus",/pdf$/i.test(f.name) ? "PDF files cannot be read yet. Open the file in Google Docs and paste that link, or paste its text." : "This is the old Word or PowerPoint format. Save it as .docx or .pptx and upload it again."); t.value = ""; return; }
    if(/\.(docx|pptx)$/i.test(f.name)){ f.arrayBuffer().then(b => officeDoc(new Uint8Array(b), base)).then(src => { if(!src){ setStatus("#impStatus","No text could be read from that file."); return; } setAny(src); if(!S.sheet.name) S.sheet.name = base; afterImport(); }).catch(() => setStatus("#impStatus","That file could not be read.")); return; }
    if(/\.(txt|md)$/i.test(f.name)){ f.text().then(txt => { setAny(docSrc(base, txt)); if(!S.sheet.name) S.sheet.name = base; afterImport(); }).catch(() => setStatus("#impStatus","That file could not be read.")); return; }
    if(/\.xls[xm]?$/i.test(f.name) && window.XLSX){ f.arrayBuffer().then(b => { const tabs = bookTabs(new Uint8Array(b), ""); if(tabs.length < 3) throw 0; setBook(tabs); if(!S.sheet.name) S.sheet.name = base; render(); toast(`${tabs.length} tabs read.`); })
      .catch(() => fileToAoa(f).then(aoa => { const err = importAoa(aoa); if(err) setStatus("#impStatus",err); else { if(!S.sheet.name) S.sheet.name = base; afterImport(); } }).catch(e => setStatus("#impStatus",e.message))); return; }
    fileToAoa(f).then(aoa => { const err = importAoa(aoa); if(err) setStatus("#impStatus",err); else { if(!S.sheet.name) S.sheet.name = base; afterImport(); } }).catch(e => setStatus("#impStatus",e.message)); }
  else if(t.id==="gscFile" && t.files && t.files[0]){ fileToAoa(t.files[0]).then(aoa => { const err = mergeGsc(aoa); if(err) setStatus("#gateStatus",err); else render(); }).catch(e => setStatus("#gateStatus",e.message)); }
});

/* ---------- boot ---------- */
(async function boot(){ const cfg = window.VAKIL_CONFIG = window.VAKIL_CONFIG || {};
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
})();

// The list of all findings stays open once opened, and a file can be dropped anywhere on the check page.
document.addEventListener("toggle", ev => { if(ev.target && ev.target.id === "allFind") S.allOpen = ev.target.open; }, true);
document.addEventListener("dragover", ev => { if($("#impFile")) ev.preventDefault(); });
document.addEventListener("drop", ev => { const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0], inp = $("#impFile"); if(!f || !inp) return; ev.preventDefault();
  try{ const dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files; inp.dispatchEvent(new Event("change",{bubbles:true})); }catch(e){ setStatus("#impStatus","Use the Upload a file button for this file."); } });
