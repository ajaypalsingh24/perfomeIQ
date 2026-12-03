"use strict";
/* Client ka Vakil web app. Views render from the in-memory state S, which is loaded from the backend (see api.js). */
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
  failures:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.01"/></svg>'
};
const NAV = [["overview","Overview"],["gate","Run the gate"],["checks","Checks library"],["history","Client history"],["failures","Process failures"]];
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
  sheet:{client:"",name:"",baseUrl:"",rows:[],results:null,mode:"",runId:null} };

/* ---------- calculations ---------- */
const chk = id => S.checks.find(c => c.id === id);
const pct = (a,b) => b ? Math.round(a/b*100) : 0;
const tone = p => p >= 85 ? "good" : p >= 65 ? "warn" : "crit";
const bar = (p,cls) => `<div class="bar" role="img" aria-label="${p}%"><i class="${cls||tone(p)}" style="width:${p}%"></i></div>`;
const runsFor = c => S.runs.filter(r => r.client === c);
const failTotal = id => S.runs.reduce((s,r) => s + (r.fails[id]||0), 0);
function processFailures(){ const out = [];
  S.clients.forEach(c => { const rs = runsFor(c); S.checks.forEach(k => { const hit = rs.filter(r => (r.fails[k.id]||0) > 0);
    if(hit.length >= 3) out.push({client:c,check:k,runs:hit.length,of:rs.length,rows:hit.reduce((s,r)=>s+r.fails[k.id],0),key:c+"|"+k.id}); }); });
  return out.sort((a,b)=>b.rows-a.rows); }
const RULES = {
  C2: r => /draft|noindex|delete|unpublish|take down|remove the (post|page|url)/i.test(r.rec) && Number(r.sessions) > 0 ? `About ${fmt(r.sessions)} sessions a month at risk if this is applied.` : "",
  C4: r => !r.snap || r.snap === "No page evidence provided" ? "No page evidence on this row." : "",
  C5: r => !r.rec || r.rec === "Not stated" ? "No recommendation on this row." : ""
};
function verdict(x){ const v = Object.entries(x.res);
  if(x.res.C1 && x.res.C1.s === "fail") return "false_flag";
  if(v.some(([,r]) => r.s === "fail")) return "fix";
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
const delta = (a,b,unit) => a==null || b==null || a===b ? "" : `<span class="delta ${a>b?"up":"down"}">${a>b?"▲":"▼"} ${Math.abs(a-b)}${unit}</span>`;

/* ---------- views ---------- */
const V = {};
V.overview = () => { const rs = fRuns(), ms = months(rs), cur = ms[ms.length-1], prev = ms[ms.length-2];
  const inM = m => rs.filter(r=>r.date.slice(0,7)===m), rows = rs.reduce((s,r)=>s+r.rows,0), all = rate(rs);
  const caught = rs.reduce((s,r)=>s+Object.values(r.fails).reduce((a,b)=>a+b,0),0), caughtCur = cur ? inM(cur).reduce((s,r)=>s+Object.values(r.fails).reduce((a,b)=>a+b,0),0) : 0;
  const pf = processFailures().filter(p => (S.proc[p.key]||"Open") !== "Fixed" && (S.filter==="all" || p.client===S.filter));
  const shown = S.filter==="all" ? S.clients.filter(c=>runsFor(c).length).slice(0,8) : [S.filter];
  const series = shown.map(c=>({name:c,color:cColor(c),pts:ms.map(m=>rate(S.runs.filter(r=>r.client===c && r.date.slice(0,7)===m)))}));
  const board = S.clients.filter(c=>runsFor(c).length).map(c=>{const r=runsFor(c), mm=months(r), a=rate(r.filter(x=>x.date.slice(0,7)===mm[mm.length-1])), b=mm.length>1?rate(r.filter(x=>x.date.slice(0,7)===mm[mm.length-2])):null; return {c,rate:rate(r),a,b,n:r.length}}).sort((x,y)=>y.rate-x.rate);
  const byCheck = S.checks.map(k=>({k,n:rs.reduce((s,r)=>s+(r.fails[k.id]||0),0)})).filter(x=>x.n).sort((a,b)=>b.n-a.n), mx = byCheck.length ? byCheck[0].n : 1;
  return `
  <div class="grid g4">
    <div class="card tile"><span class="l">Deliverables checked</span><div class="row"><span class="n">${rs.length}</span>${spark(ms.map(m=>inM(m).length),"var(--s1)")}</div><span class="small muted">${cur?inM(cur).length+" in "+mLabel(cur):"No runs yet"} · ${fmt(rows)} rows in total</span></div>
    <div class="card tile"><span class="l">Rows passing first time</span><div class="row"><span class="n">${all==null?"n/a":all+"%"}</span>${spark(ms.map(m=>rate(inM(m))),"var(--s1)")}</div><span class="small muted">${cur?mLabel(cur)+": "+rate(inM(cur))+"%":""} ${prev?delta(rate(inM(cur)),rate(inM(prev))," pts")+" vs "+mLabel(prev):""}</span></div>
    <div class="card tile"><span class="l">Errors caught before the client</span><div class="row"><span class="n">${caught}</span>${spark(ms.map(m=>inM(m).reduce((s,r)=>s+Object.values(r.fails).reduce((a,b)=>a+b,0),0)),"var(--s1)")}</div><span class="small muted">${cur?caughtCur+" in "+mLabel(cur):""} · ${S.checks.filter(c=>c.on).length} active checks</span></div>
    <div class="card tile"><span class="l">Open process failures</span><div class="row"><span class="n">${pf.length}</span>${pf.length?`<span class="pill crit">Needs an owner</span>`:`<span class="pill good">Clear</span>`}</div><span class="small muted">Same check failing in 3 or more runs</span></div>
  </div>
  <div class="grid g21">
    <div class="card"><div class="row"><div><h2>Rows passing first time</h2><span class="small muted">Share of rows that cleared every check on the first run, by month</span></div></div>
      ${ms.length ? lineChart("trend", ms.map(mLabel), series, "First-time pass rate by month") : `<p class="muted">No runs yet.</p>`}
      <div class="legend">${series.map(s=>`<span><i class="dot" style="background:${s.color}"></i>${esc(s.name)}</span>`).join("")}</div></div>
    <div class="card"><h2>Client leaderboard</h2>
      <div class="scroll"><table><thead><tr><th>#</th><th>Client</th><th>Pass rate</th><th>Last month</th></tr></thead><tbody>
      ${board.map((b,i)=>`<tr><td class="num muted">${i+1}</td><td><span style="display:inline-flex;align-items:center;gap:7px"><i class="dot" style="background:${cColor(b.c)}"></i>${esc(b.c)}</span><br><span class="small muted">${b.n} runs</span></td><td class="num"><b>${b.rate}%</b></td><td class="num">${b.a==null?"":b.a+"%"} ${delta(b.a,b.b,"")}</td></tr>`).join("")}
      </tbody></table></div><a href="#history" class="small">Open client history</a></div>
  </div>
  <div class="grid g2">
    <div class="card"><h2>Where rows fail</h2>
      ${byCheck.length ? byCheck.map(x=>`<div class="row"><span style="flex:1 1 210px">${esc(x.k.name)}</span><div style="flex:1;min-width:80px"><div class="bar"><i class="data" style="width:${Math.round(x.n/mx*100)}%"></i></div></div><span class="num" style="flex:0 0 30px;text-align:right">${x.n}</span></div>`).join("") : `<p class="muted">No failed rows on record.</p>`}
      <a href="#checks" class="small">Open the checks library</a></div>
    <div class="card"><h2>Process failures to act on</h2>
      ${pf.length ? pf.slice(0,5).map(p=>`<div class="row"><span><b>${esc(p.check.name)}</b><br><span class="small muted">${esc(p.client)} · ${p.rows} rows</span></span><span class="pill crit">${p.runs} of ${p.of} runs</span></div>`).join("")+`<a href="#failures" class="small">Open process failures</a>` : `<p class="muted">No check has failed in three or more runs for the same client.</p>`}</div>
  </div>
  <div class="card"><h2>Recent runs</h2><div class="scroll"><table><thead><tr><th>Date</th><th>Client</th><th>Deliverable</th><th>Rows</th><th>Passed first time</th><th>Run by</th><th>Status</th></tr></thead><tbody>
    ${rs.slice(-7).reverse().map(r=>`<tr><td class="num">${esc(fmtD(r.date))}</td><td>${esc(r.client)}</td><td>${esc(r.name)}</td><td class="num">${r.rows}</td><td><span class="pill ${tone(pct(r.pass,r.rows))}">${pct(r.pass,r.rows)}%</span></td><td class="small muted">${esc(r.by||"")}</td><td>${r.cleared?`<span class="pill good">Cleared to send</span>`:`<span class="pill crit">Blocked</span>`}</td></tr>`).join("")}
  </tbody></table></div></div>`;
};

V.checks = () => { const mx = Math.max(1,...S.checks.map(c=>failTotal(c.id)));
  return `
  <p class="muted" style="max-width:70ch">Each check is a test that runs on every row of every deliverable. When a client catches something the gate missed, it becomes a check and cannot slip through the same way again.</p>
  <div class="grid g3">${S.checks.map(c=>`<div class="card"><div class="row" style="align-items:flex-start;flex-wrap:nowrap"><div><h3>${esc(c.name)}</h3><span class="small muted">${esc(c.id)} · ${c.type==="rule"?"Rule, same result every time":"AI check"}</span></div><input type="checkbox" class="switch" id="on-${c.id}" data-toggle="${c.id}" ${c.on?"checked":""} aria-label="Active: ${esc(c.name)}"></div>
    <p class="small">${esc(c.how)}</p>
    <div class="row" style="flex-wrap:nowrap"><div style="flex:1"><div class="bar"><i class="data" style="width:${Math.round(failTotal(c.id)/mx*100)}%"></i></div></div><span class="small num"><b>${failTotal(c.id)}</b> caught</span></div>
    <span class="pill ${c.origin==="Core"?"neutral":"warn"}" style="align-self:flex-start;white-space:normal">${esc(c.origin)}</span></div>`).join("")}</div>
  <form id="checkForm" class="card"><h2>Turn a client objection into a check</h2>
    <div class="grid g2"><label>Client<select id="ckClient">${S.clients.map(c=>`<option>${esc(c)}</option>`).join("")}</select></label><span></span></div>
    <label>What the client said, or the error they caught<textarea id="ckText" required placeholder="The client pointed out that we recommended redirecting a page that is still running a paid campaign."></textarea></label>
    <div class="row"><span class="small muted" id="ckStatus">The AI turns the objection into a general test. Without AI the text is saved as the check as written.</span><button class="primary" type="submit" id="ckBtn">Add check</button></div></form>`;
};

V.history = () => { if(!S.clients.includes(S.histClient)) S.histClient = S.clients[0]; const c = S.histClient, rs = runsFor(c);
  const used = S.checks.filter(k => rs.some(r => r.fails[k.id])), max = Math.max(1,...used.map(k=>rs.reduce((s,r)=>s+(r.fails[k.id]||0),0)));
  const first = rs.length ? pct(rs[0].pass,rs[0].rows) : null, last = rs.length ? pct(rs[rs.length-1].pass,rs[rs.length-1].rows) : null;
  return `
  <div class="row"><label style="min-width:240px">Client<select id="histClient">${S.clients.map(x=>`<option ${x===c?"selected":""}>${esc(x)}</option>`).join("")}</select></label></div>
  ${rs.length ? `<div class="grid g21">
    <div class="card"><div class="row"><div><h2>${esc(c)}: rows passing first time</h2><span class="small muted">One point per run</span></div>${rs.length>1?`<span class="pill ${last>=first?"good":"crit"}">${last>=first?"Up":"Down"} ${Math.abs(last-first)} points since the first run</span>`:""}</div>
      ${lineChart("hist", rs.map(r=>fmtD(r.date,true)), [{name:c,color:cColor(c),pts:rs.map(r=>pct(r.pass,r.rows))}], "First-time pass rate per run for "+c)}</div>
    <div class="card"><h2>Rows failed, by check</h2>
      ${used.length ? used.map(k=>{const n=rs.reduce((s,r)=>s+(r.fails[k.id]||0),0);return `<div class="stack" style="gap:4px"><div class="row"><span>${esc(k.name)}</span><b class="num">${n}</b></div><div class="bar"><i class="data" style="width:${Math.round(n/max*100)}%"></i></div></div>`}).join("") : `<p class="muted">No failed rows on record.</p>`}</div></div>
  <div class="card"><h2>Runs</h2><div class="scroll"><table><thead><tr><th>Date</th><th>Deliverable</th><th>Rows</th><th>Passed first time</th><th>Checks that failed</th><th>Run by</th><th>Status</th></tr></thead><tbody>
    ${rs.slice().reverse().map(r=>`<tr><td class="num">${esc(fmtD(r.date))}</td><td>${esc(r.name)}</td><td class="num">${r.rows}</td><td class="num">${r.pass} (${pct(r.pass,r.rows)}%)</td><td class="small">${Object.entries(r.fails).filter(([,n])=>n).map(([id,n])=>`${esc((chk(id)||{}).name||id)} × ${n}`).join("<br>")||"None"}</td><td class="small muted">${esc(r.by||"")}</td><td>${r.cleared?`<span class="pill good">Cleared to send</span>`:`<span class="pill crit">Blocked</span>`}</td></tr>`).join("")}
  </tbody></table></div></div>` : `<div class="card"><p class="muted">No runs yet for this client. Run the gate on one of its sheets.</p></div>`}`;
};

V.failures = () => { const pf = processFailures();
  return `
  <p class="muted" style="max-width:70ch">When the same check fails in three or more runs for one client, the cause is the process, not one person's mistake. Each one gets a fix and a status.</p>
  ${pf.length ? `<div class="grid g2">${pf.map(p=>{const st=S.proc[p.key]||"Open";return `<div class="card verdict ${st==="Fixed"?"pass":st==="Fix agreed"?"fix":"false_flag"}"><div class="row" style="align-items:flex-start"><div><h2>${esc(p.check.name)}</h2><span class="small muted"><i class="dot" style="background:${cColor(p.client)}"></i> ${esc(p.client)}</span></div><label style="min-width:130px">Status<select data-proc="${esc(p.key)}" id="pr-${esc(p.check.id)}-${S.clients.indexOf(p.client)}">${["Open","Fix agreed","Fixed"].map(s=>`<option ${s===st?"selected":""}>${s}</option>`).join("")}</select></label></div>
    <div class="row" style="justify-content:flex-start;gap:22px"><span><b class="num" style="font:700 22px var(--display)">${p.runs} of ${p.of}</b><br><span class="small muted">runs failed</span></span><span><b class="num" style="font:700 22px var(--display)">${p.rows}</b><br><span class="small muted">rows affected</span></span></div>
    <p class="small"><b>Likely cause and fix.</b> ${esc(PROCFIX[p.check.id] || "This error keeps coming back after it was first caught. Add the check to the QC template so it is done before the sheet reaches review.")}</p></div>`}).join("")}</div>` : `<div class="card"><p class="muted">No check has failed in three or more runs for the same client.</p></div>`}`;
};

/* ---------- gate view (live pages) ---------- */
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
V.gate = () => { const sh = S.sheet, res = sh.results, act = S.checks.filter(c=>c.on);
  let out = "", open = 0;
  if(res){ const vs = res.map(verdict), c = k => vs.filter(v=>v===k).length; open = res.filter((x,i)=>vs[i]!=="pass" && !x.done).length;
    const risk = res.filter(x=>!x.done && x.res.C2 && x.res.C2.s==="fail").reduce((s,x)=>{const r=sh.rows.find(y=>y.id===x.id);return s+(r?Number(r.sessions)||0:0)},0);
    const read = res.filter(x=>x.page && x.page.ok).length;
    const parts = [{label:"Pass",n:c("pass"),color:"var(--good)",cls:"good"},{label:"Fix before sending",n:c("fix"),color:"var(--warn)",cls:"warn"},{label:"False flag",n:c("false_flag"),color:"var(--crit)",cls:"crit"},{label:"Needs a manual check",n:c("manual"),color:"var(--muted)",cls:"neutral"}];
    out = `<div class="card"><div class="row"><h2>Gate result</h2>${open?`<span class="pill crit">Blocked · ${open} row${open===1?"":"s"} open</span>`:`<span class="pill good">Cleared to send</span>`}</div>
      <div class="row" style="justify-content:flex-start;gap:28px">${donut(parts)}
        <div class="stack" style="gap:6px;min-width:200px">${parts.map(p=>`<div class="row" style="gap:18px"><span class="pill ${p.cls}">${p.label}</span><b class="num">${p.n}</b></div>`).join("")}</div>
        <div class="stack" style="gap:2px"><span class="small muted">Monthly sessions at risk in open rows</span><span class="tile"><span class="n">${fmt(risk)}</span></span><span class="small muted">${read} of ${res.length} live pages read. ${sh.mode==="ai"?"Rule checks and AI checks ran.":"Rule checks ran. AI checks did not run."}</span></div></div>
      ${sh.aiError?`<p class="note warn">AI checks did not run: ${esc(sh.aiError)}</p>`:""}
      <div class="row"><span class="small muted">This run is saved to client history.</span><span class="row">${res.some((x,i)=>vs[i]==="false_flag"&&!x.done)?`<button class="primary" type="button" data-act="dropFalse">Remove false flags from the sheet</button>`:""}<button type="button" data-act="copyReport">Copy report</button></span></div></div>
      ${res.map((x,i)=>{const row=sh.rows.find(y=>y.id===x.id); if(!row) return ""; const L=VL[vs[i]];
        const lines = Object.entries(x.res).filter(([,r])=>r.s!=="pass").map(([id,r])=>`<div><span class="pill ${r.s==="fail"?"crit":"neutral"}">${r.s==="fail"?"Failed":"Not decided"}</span> <b>${esc((chk(id)||{}).name||id)}</b>${r.note?": "+esc(r.note):""}</div>`).join("");
        return `<div class="card verdict ${vs[i]==="manual"?"":vs[i]}"><div class="row"><span class="mono">${esc(row.url)}</span><span class="row"><span class="pill ${L[1]}">${L[0]}</span>${x.done?`<span class="pill good">Resolved</span>`:(vs[i]==="fix"||vs[i]==="manual")?`<button type="button" data-act="markFixed" data-id="${x.id}">Mark resolved</button>`:""}</span></div>
        <dl class="kv"><dt>Our flag</dt><dd>${esc(row.flag)}</dd><dt>Our recommendation</dt><dd>${esc(row.rec||"Not stated")}</dd>
        <dt>Live page</dt><dd>${x.page ? `<span class="pill ${x.page.ok?"good":"crit"}">${x.page.ok?"Read":"Not read"}</span> ${esc(x.page.note)}${x.page.title?` Title: ${esc(x.page.title)}.`:""}${x.page.ok?` ${fmt(x.page.words)} words.`:""}` : `<span class="pill neutral">Not read</span> No full URL. Add the site URL above to read live pages.`}</dd>
        <dt>Checks</dt><dd class="stack" style="gap:4px">${lines || `All ${Object.keys(x.res).length} checks passed`}</dd>
        ${x.objection?`<dt>Client will likely ask</dt><dd>${esc(x.objection)}</dd>`:""}${x.evidence?`<dt>What to do</dt><dd>${esc(x.evidence)}</dd>`:""}</dl></div>`}).join("")}`;
  }
  const noBase = sh.rows.length && !sh.baseUrl && sh.rows.some(r=>!/^https?:\/\//i.test(r.url));
  return `
  <div class="steps"><span class="${sh.rows.length?"d":""}"><b>1</b>Load the sheet</span><span class="${res?"d":""}"><b>2</b>Read live pages and run ${act.length} checks</span><span class="${res&&!open?"d":""}"><b>3</b>Clear to send</span></div>
  <div class="card"><div class="row"><div><h2>${sh.rows.length ? esc(sh.name||"Untitled deliverable") : "Load a deliverable"}</h2><span class="small muted">${sh.rows.length ? `${esc(sh.client||"No client set")} · ${sh.rows.length} rows · ${act.length} active checks` : "Upload a QC sheet or audit, then run the gate."}</span></div><button class="primary" type="button" data-act="runGate" id="runGate" ${sh.rows.length?"":"disabled"}>${res?"Run the gate again":"Run the gate"}</button></div>
    <div class="drop stack">
      <div class="grid g3"><label>Deliverable name<input id="impName" data-sheet="name" value="${esc(sh.name)}" placeholder="Blog QC sheet, December"></label>
        <label>Client<input id="impClient" data-sheet="client" value="${esc(sh.client)}" list="clientList" placeholder="Client name"><datalist id="clientList">${S.clients.map(c=>`<option value="${esc(c)}">`).join("")}</datalist></label>
        <label>Site URL, if the sheet has paths only<input id="impBase" data-sheet="baseUrl" value="${esc(sh.baseUrl)}" placeholder="https://www.example.com"></label></div>
      <div class="grid g2"><label>Upload the sheet (CSV or Excel)<input type="file" id="impFile" accept=".csv,.tsv,.xlsx,.xls"></label>
        <label>Or paste rows from Google Sheets or Excel, with the header row<textarea id="impPaste" style="min-height:44px"></textarea></label></div>
      <div class="row"><span class="small muted" id="impStatus">Columns needed: URL and Flag. Optional: Recommendation, Page evidence, Sessions. Up to 40 rows. Importing replaces the current sheet.</span><span class="row"><button type="button" data-act="loadSample">Load sample rows</button><button type="button" data-act="importPaste">Import pasted rows</button></span></div>
      ${sh.rows.length?`<label style="max-width:420px">Optional: Search Console pages export, to fill sessions from clicks<input type="file" id="gscFile" accept=".csv,.xlsx,.xls"></label>`:""}
    </div>
    ${S.importNote?`<p class="note warn">${esc(S.importNote)}</p>`:""}
    ${noBase?`<p class="note warn">Some rows have a path instead of a full URL. Add the site URL above, or the live pages will not be read.</p>`:""}
    ${sh.rows.length ? `<div class="scroll"><table><thead><tr><th>URL</th><th>Flag</th><th>Recommendation</th><th>Evidence in the sheet</th><th>Sessions / month</th></tr></thead><tbody>
    ${sh.rows.map(r=>`<tr><td class="mono">${esc(r.url)}</td><td>${esc(r.flag)}</td><td>${esc(r.rec)}</td><td class="small muted">${esc(r.snap)}</td><td class="num">${fmt(r.sessions)}</td></tr>`).join("")}
    </tbody></table></div>` : ""}
  </div>${out}`;
};

/* ---------- data ---------- */
const codeNum = c => Number(String(c).replace(/\D/g,"")) || 0;
async function loadAll(){ S.error = "";
  try{
    const [c,k,r,p] = await Promise.all([api.list("clients"),api.list("checks"),api.list("runs"),api.list("process_status")]);
    const byId = {}; c.forEach(x => { byId[x.id] = x.name; });
    c.sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)) || a.name.localeCompare(b.name));
    S.clients = c.map(x=>x.name); S.clientIds = {}; c.forEach(x => { S.clientIds[x.name] = x.id; });
    S.checks = k.map(x=>({id:x.code,dbid:x.id,name:x.name,how:x.how,type:x.type,origin:x.origin,on:x.active})).sort((a,b)=>codeNum(a.id)-codeNum(b.id));
    S.runs = r.filter(x=>byId[x.client_id]).map(x=>({id:x.id,client:byId[x.client_id],name:x.name,date:String(x.run_date).slice(0,10),rows:x.row_count,pass:x.pass_count,fails:x.fails||{},cleared:x.cleared,mode:x.mode,by:x.by_name||"",at:String(x.created_at||"")}))
      .sort((a,b)=>(a.date+a.at).localeCompare(b.date+b.at));
    S.proc = {}; p.forEach(x => { if(byId[x.client_id]) S.proc[byId[x.client_id]+"|"+x.check_code] = x.status; });
    if(S.filter !== "all" && !S.clients.includes(S.filter)) S.filter = "all";
  }catch(e){ S.error = "Could not load the workspace: " + e.message; }
}
async function ensureClient(name){ if(S.clientIds[name]) return S.clientIds[name];
  const row = await api.insert("clients",{name}); S.clientIds[name] = row.id; if(!S.clients.includes(name)) S.clients.push(name); return row.id; }
function fail(e){ S.error = e && e.message ? e.message : String(e); render(); }

/* ---------- gate run ---------- */
function runState(){ const sh = S.sheet; return { cleared: !sh.results.some(x => verdict(x) !== "pass" && !x.done), results: {rows: sh.rows, results: sh.results} }; }
function syncRun(){ const sh = S.sheet; if(!sh.runId || !sh.results) return; const st = runState(), run = S.runs.find(r=>r.id===sh.runId); if(run) run.cleared = st.cleared;
  api.update("runs", sh.runId, st).catch(fail); }
async function runGate(btn){ const sh = S.sheet, n = sh.rows.length; if(!n) return;
  const act = S.checks.filter(c=>c.on).map(c=>({code:c.id,name:c.name,how:c.how,type:c.type}));
  if(!act.length){ setStatus("#impStatus","Turn on at least one check in the checks library."); return; }
  btn.disabled = true; const got = []; let mode = "ai", aiError = "";
  try{
    for(let i = 0; i < n; i += 6){ btn.textContent = `Reading pages and checking rows ${i+1} to ${Math.min(i+6,n)} of ${n}...`;
      const data = await api.fn("run-gate",{rows:sh.rows.slice(i,i+6),baseUrl:sh.baseUrl,checks:act});
      if(!data || !Array.isArray(data.results)) throw new Error("The server returned an unexpected reply.");
      got.push(...data.results); if(data.mode !== "ai"){ mode = "rules"; aiError = data.aiError || aiError; } }
    sh.results = sh.rows.map(r => { const o = got.find(x=>Number(x.id)===r.id);
      return o ? {id:r.id,res:o.res||{},objection:String(o.objection||""),evidence:String(o.evidence||""),page:o.page||null,done:false}
               : {id:r.id,res:{C0:{s:"skip",note:"No result came back for this row."}},objection:"",evidence:"",page:null,done:false}; });
    sh.mode = mode; sh.aiError = aiError;
    const fails = {}; sh.results.forEach(x => Object.entries(x.res).forEach(([id,v]) => { if(v.s==="fail") fails[id] = (fails[id]||0)+1; }));
    const client = sh.client || "Unnamed client", name = sh.name || "Untitled deliverable"; sh.client = client; sh.name = name;
    const cid = await ensureClient(client), st = runState(), pass = sh.results.filter(x=>verdict(x)==="pass").length;
    const row = await api.insert("runs",{client_id:cid,name,run_date:today(),row_count:n,pass_count:pass,fails,cleared:st.cleared,mode,results:st.results,by_name:S.user.name});
    sh.runId = row.id; S.runs.push({id:row.id,client,name,date:today(),rows:n,pass,fails,cleared:st.cleared,mode,by:S.user.name,at:""});
    S.importNote = ""; render();
  }catch(e){ btn.disabled = false; btn.textContent = "Run the gate"; setStatus("#impStatus","The gate could not run: " + e.message); }
}
function reportText(){ const sh = S.sheet; return `${sh.name}, ${sh.client}\n\n` + sh.results.map(x=>{const row=sh.rows.find(y=>y.id===x.id); if(!row) return "";
  const f = Object.entries(x.res).filter(([,r])=>r.s!=="pass").map(([id,r])=>`  - ${(chk(id)||{}).name||id}: ${r.s==="fail"?"failed":"not decided"}${r.note?". "+r.note:""}`).join("\n");
  return `${row.url}\nVerdict: ${VL[verdict(x)][0]}${x.done?" (resolved)":""}\nFlag: ${row.flag}\nRecommendation: ${row.rec}\n${f?f+"\n":""}${x.objection?"Client will likely ask: "+x.objection+"\n":""}${x.evidence?"What to do: "+x.evidence+"\n":""}`}).join("\n"); }

/* ---------- import ---------- */
function textToAoa(t){ const lines = t.split(/\r?\n/);
  if(lines[0].includes("\t")) return lines.map(l=>l.split("\t"));
  if(window.XLSX){ const wb = XLSX.read(t,{type:"string"}); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:false}); }
  return lines.map(l=>l.split(",")); }
function fileToAoa(file){ return new Promise((resolve,reject) => { const r = new FileReader();
  r.onload = () => { try{
      if(window.XLSX){ const wb = XLSX.read(new Uint8Array(r.result),{type:"array"}); resolve(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:false})); }
      else resolve(textToAoa(new TextDecoder().decode(r.result)));
    }catch(e){ reject(new Error("That file could not be read. Save it as CSV or .xlsx and try again.")); } };
  r.onerror = () => reject(new Error("That file could not be read."));
  r.readAsArrayBuffer(file); }); }
const cellOf = (r,i) => i<0 ? "" : String(r[i]==null?"":r[i]).trim();
function setRows(rows, note){ const sh = S.sheet; S.sheet = {client:sh.client,name:sh.name,baseUrl:sh.baseUrl,rows:rows.map((r,k)=>Object.assign({id:k+1},r)),results:null,mode:"",runId:null}; S.importNote = note || ""; }
function importAoa(aoa){ aoa = (aoa||[]).filter(r=>r && r.some(c=>String(c==null?"":c).trim()));
  if(aoa.length<2) return "No rows found. Include the header row and at least one data row.";
  const head = Array.from(aoa[0], c=>String(c==null?"":c)), used = new Set();
  const find = re => { const i = head.findIndex((h,j)=>!used.has(j) && re.test(h)); if(i>=0) used.add(i); return i; };
  const iSnap = find(/evidence|heading|snapshot|page text|content/i), iSes = find(/session|click|traffic|visit/i), iRec = find(/recommend|action|suggest|fix/i),
        iFlag = find(/flag|issue|remark|observation|finding|problem|comment/i), iUrl = find(/url|link|page|blog/i);
  if(iUrl<0 || iFlag<0) return "Could not find a URL column and a Flag column. Name the columns URL, Flag, Recommendation, Page evidence and Sessions.";
  const body = aoa.slice(1).filter(r=>cellOf(r,iUrl) && cellOf(r,iFlag));
  if(!body.length) return "No rows had both a URL and a flag.";
  const rows = body.slice(0,40).map(r=>({url:cellOf(r,iUrl),flag:cellOf(r,iFlag),rec:cellOf(r,iRec),snap:cellOf(r,iSnap),sessions:Number(cellOf(r,iSes).replace(/[^0-9.]/g,""))||0}));
  setRows(rows, `Imported ${rows.length} row${rows.length===1?"":"s"}${body.length>40?` (the first 40 of ${body.length})`:""}.${iSes<0?" No sessions column was found, so traffic risk cannot be measured unless you add a Search Console export.":""}`);
  return ""; }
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
    S.checks.push({id:row.code,dbid:row.id,name:row.name,how:row.how,type:row.type,origin:row.origin,on:row.active}); render();
  }catch(e){ fail(e); }
}

/* ---------- auth + shell ---------- */
function authView(){ const up = S.authTab === "up";
  return `<div class="login">
    <section class="pitch"><div class="logo"><i>V</i>Client ka Vakil</div>
      <div class="stack" style="gap:16px"><h1>Your client should not be your fact-checker.</h1><p>Every audit, QC sheet and deck goes through the same gate before it is sent. The gate opens each live page, removes wrong flags, stops risky recommendations, and turns every error a client catches into a test that runs forever.</p></div>
      <div class="proof"><div><b>1</b><span>Upload the sheet</span></div><div><b>2</b><span>Live pages are read and every check runs</span></div><div><b>3</b><span>Send only when the gate clears</span></div></div>
    </section>
    <section class="signin"><form class="box" id="authForm" novalidate>
      <h1>${up?"Create your account":"Sign in"}</h1>
      <div class="tabs"><button type="button" class="${up?"":"on"}" data-act="authTab" data-id="in">Sign in</button><button type="button" class="${up?"on":""}" data-act="authTab" data-id="up">Create account</button></div>
      ${up?`<label>Full name<input id="auName" autocomplete="name" required></label>
      <label>Role<select id="auRole"><option>SEO</option><option>Content</option><option>Account management</option><option>Delivery lead</option><option>Other</option></select></label>`:""}
      <label>Work email<input id="auEmail" type="email" autocomplete="email" required></label>
      <label>Password<input id="auPass" type="password" autocomplete="${up?"new-password":"current-password"}" required minlength="8"></label>
      <p class="small" id="authMsg" role="alert" style="min-height:18px;color:var(--crit)"></p>
      <button class="primary" type="submit" id="authBtn">${up?"Create account":"Sign in"}</button>
      <p class="small muted">${api.kind==="local"?"This is the local version. Accounts and data are stored on this computer, in data/db.json.":"Accounts are managed by Supabase Auth."}</p>
    </form></section></div>`; }
function render(){
  if(!S.booted){ $("#root").innerHTML = `<p style="padding:24px" class="muted">Loading...</p>`; return; }
  if(!S.user){ $("#root").innerHTML = authView(); return; }
  const r = route(), title = NAV.find(n=>n[0]===r)[1], pfOpen = processFailures().filter(p => (S.proc[p.key]||"Open") !== "Fixed").length;
  const empty = r==="overview" && !S.runs.length;
  $("#root").innerHTML = `<div class="app">
    <aside class="rail"><div class="logo"><i>V</i>Client ka Vakil</div>
      <nav>${NAV.map(n=>`<a href="#${n[0]}" class="${n[0]===r?"on":""}">${IC[n[0]]}<span>${n[1]}</span>${n[0]==="failures"&&pfOpen?`<span class="count">${pfOpen}</span>`:""}</a>`).join("")}</nav>
      <div class="railfoot">${S.aiOn==null?"":`<span class="pill ${S.aiOn?"good":"neutral"}" style="align-self:flex-start">AI checks: ${S.aiOn?"on":"off"}</span>`}<span>${api.kind==="local"?"Local workspace":"Team workspace"} · ${S.clients.length} client${S.clients.length===1?"":"s"}</span><button type="button" data-act="refresh">Refresh data</button></div></aside>
    <div class="col"><header class="top"><h1>${title}</h1>
      <div class="tools">${r==="overview"&&S.clients.length?`<select id="filter" aria-label="Client filter"><option value="all">All clients</option>${S.clients.map(c=>`<option ${S.filter===c?"selected":""}>${esc(c)}</option>`).join("")}</select>`:""}
        ${r!=="gate"?`<a href="#gate"><button class="primary" type="button">Run the gate</button></a>`:""}
        <span class="userchip"><span class="avatar">${esc(S.user.name.split(/\s+/).map(w=>w[0]||"").join("").slice(0,2).toUpperCase())}</span><span><b>${esc(S.user.name)}</b><br><span class="muted small">${esc(S.user.role||S.user.email)}</span></span></span>
        <button type="button" data-act="signout">Sign out</button></div></header>
      <main><div class="wrap">${S.error?`<div class="banner" role="alert"><span>${esc(S.error)}</span><button type="button" data-act="dismiss">Dismiss</button></div>`:""}
        ${empty?`<div class="card"><h2>Welcome, ${esc(S.user.name.split(/\s+/)[0])}. No deliverable has been through the gate yet.</h2><p class="muted">Upload a QC sheet or audit. The gate reads each live page, runs ${S.checks.filter(c=>c.on).length} checks on every row and saves the result here.</p><div><a href="#gate"><button class="primary" type="button">Run the gate on your first sheet</button></a></div></div>`:V[r]()}</div></main></div></div>`;
}
function route(){ const h = location.hash.replace("#",""); return V[h] ? h : "overview"; }
function setStatus(id, text){ const el = $(id); if(el) el.textContent = text; }
window.addEventListener("hashchange", () => { render(); const m = document.querySelector("main"); if(m) m.scrollTop = 0; });
async function enter(user){ S.user = user; S.booted = false; render(); await loadAll(); S.aiOn = await api.aiOn(); S.booted = true; render(); }
async function submitAuth(){ const up = S.authTab === "up", msg = $("#authMsg"), btn = $("#authBtn");
  const email = $("#auEmail").value.trim(), password = $("#auPass").value;
  if(!email || !password || (up && !$("#auName").value.trim())){ msg.textContent = "Fill in every field."; return; }
  if(up && password.length < 8){ msg.textContent = "Use a password of at least 8 characters."; return; }
  btn.disabled = true; msg.textContent = "";
  try{
    if(up){ const out = await api.signUp({email,password,name:$("#auName").value.trim(),role:$("#auRole").value});
      if(out.user) await enter(out.user); else { S.authTab = "in"; render(); $("#authMsg").style.color = "var(--good)"; $("#authMsg").textContent = out.message || "Account created. Sign in."; } }
    else await enter(await api.signIn(email,password));
  }catch(e){ btn.disabled = false; msg.textContent = e.message; }
}

/* ---------- chart hover ---------- */
document.addEventListener("mousemove", ev => { const box = ev.target.closest && ev.target.closest(".chart"); document.querySelectorAll(".chart .tip").forEach(t => { if(!box || t.parentNode !== box){ t.hidden = true; const l = t.parentNode.querySelector(".xh"); if(l) l.setAttribute("visibility","hidden"); } });
  if(!box) return; const d = CH[box.dataset.chart]; if(!d) return; const svg = box.querySelector("svg"), rc = svg.getBoundingClientRect(), W = +box.dataset.w, L = +box.dataset.l, R = +box.dataset.r, n = d.labels.length;
  const sx = (ev.clientX - rc.left) / rc.width * W, i = n > 1 ? Math.max(0, Math.min(n-1, Math.round((sx-L)/((W-L-R)/(n-1))))) : 0, px = n > 1 ? L + i*(W-L-R)/(n-1) : L + (W-L-R)/2;
  const line = box.querySelector(".xh"); line.setAttribute("x1",px); line.setAttribute("x2",px); line.setAttribute("visibility","visible");
  const tip = box.querySelector(".tip"), rowsT = d.series.filter(s=>s.pts[i]!=null).sort((a,b)=>b.pts[i]-a.pts[i]);
  tip.innerHTML = `<b>${esc(d.labels[i])}</b>` + (rowsT.length ? rowsT.map(s=>`<div><span><i class="dot" style="background:${s.color}"></i>${esc(s.name)}</span><b>${s.pts[i]}%</b></div>`).join("") : `<div><span>No runs</span></div>`);
  tip.hidden = false; const left = px / W * rc.width; tip.style.left = (left > rc.width/2 ? left - tip.offsetWidth - 12 : left + 12) + "px"; tip.style.top = "8px"; });

/* ---------- events ---------- */
document.addEventListener("click", ev => { const b = ev.target.closest("[data-act]"); if(!b) return; const a = b.dataset.act, id = b.dataset.id, sh = S.sheet;
  if(a==="authTab"){ S.authTab = id; render(); }
  else if(a==="signout"){ api.signOut().finally(() => { S.user = null; S.sheet = {client:"",name:"",baseUrl:"",rows:[],results:null,mode:"",runId:null}; render(); }); }
  else if(a==="refresh"){ b.disabled = true; loadAll().then(render); }
  else if(a==="dismiss"){ S.error = ""; render(); }
  else if(a==="runGate") runGate(b);
  else if(a==="loadSample"){ setRows(SAMPLE_ROWS, "Sample rows loaded. They are fictional and have no live site, so the gate uses the evidence written in the sheet."); if(!S.sheet.name) S.sheet.name = "Sample blog QC sheet"; if(!S.sheet.client) S.sheet.client = "Sample client"; render(); }
  else if(a==="dropFalse"){ const ids = sh.results.filter(x=>verdict(x)==="false_flag").map(x=>x.id);
    sh.rows = sh.rows.filter(r=>!ids.includes(r.id)); sh.results = sh.results.filter(x=>!ids.includes(x.id)); syncRun(); render(); }
  else if(a==="markFixed"){ const x = sh.results.find(y=>String(y.id)===id); if(x) x.done = true; syncRun(); render(); }
  else if(a==="copyReport"){ try{ navigator.clipboard.writeText(reportText()).then(()=>{ b.textContent="Copied"; },()=>{ b.textContent="Copy failed"; }); }catch(e){ b.textContent="Copy failed"; } }
  else if(a==="importPaste"){ const t = $("#impPaste").value; if(!t.trim()){ setStatus("#impStatus","Paste the rows first, including the header row."); return; }
    const err = importAoa(textToAoa(t)); if(err) setStatus("#impStatus",err); else render(); }
});
document.addEventListener("submit", ev => { ev.preventDefault(); if(ev.target.id==="checkForm") addCheck(); else if(ev.target.id==="authForm") submitAuth(); });
document.addEventListener("change", ev => { const t = ev.target;
  if(t.id==="histClient"){ S.histClient = t.value; render(); }
  else if(t.id==="filter"){ S.filter = t.value; render(); }
  else if(t.dataset && t.dataset.sheet){ S.sheet[t.dataset.sheet] = t.value.trim(); }
  else if(t.dataset && t.dataset.toggle){ const c = chk(t.dataset.toggle); if(c){ c.on = t.checked; api.update("checks", c.dbid, {active:c.on}).catch(fail); } }
  else if(t.dataset && t.dataset.proc){ const [client,code] = t.dataset.proc.split("|"); S.proc[t.dataset.proc] = t.value; render();
    api.setProc({client_id:S.clientIds[client],check_code:code,status:t.value}).catch(fail); }
  else if(t.id==="impFile" && t.files && t.files[0]){ fileToAoa(t.files[0]).then(aoa => { const err = importAoa(aoa); if(err) setStatus("#impStatus",err); else render(); }).catch(e => setStatus("#impStatus",e.message)); }
  else if(t.id==="gscFile" && t.files && t.files[0]){ fileToAoa(t.files[0]).then(aoa => { const err = mergeGsc(aoa); if(err) setStatus("#impStatus",err); else render(); }).catch(e => setStatus("#impStatus",e.message)); }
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
    const user = await api.session();
    if(user) await enter(user); else { S.booted = true; render(); }
  }catch(e){ $("#root").innerHTML = `<p style="padding:24px">The app could not start: ${esc(e.message)}</p>`; }
})();
