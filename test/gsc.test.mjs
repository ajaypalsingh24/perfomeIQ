// The Search Console check, tested without a browser and without Google: the date and claim
// readers are pure, and the comparison runs against a stand-in for the server step.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");

const grab = (a,b)=>{const i=src.indexOf(a); const j=src.indexOf(b,i); if(i<0||j<0) throw new Error("not found: "+a); return src.slice(i,j);};
const code = grab("const numOf = v =>","// How far each kind of figure")
  + grab("const hostOf = u =>","const pathOf = u =>")
  + grab("/* ---------- the report's own numbers","/* ---------- the pages the file points at");
const mk = new Function("S","api","clientSite","srcOn","brandTerms", code + `
  return {oneDay, periodOf, gscClaims, gscSite, gscOff, metricOf, scopeOf, periodLabel};`);
const g = mk({}, {}, ()=> "", ()=>true, ()=>[]);

// --- single days, the shapes a report writes them in
assert.deepEqual(g.oneDay("2026-09-30"), {y:2026,m:9,d:30});
assert.deepEqual(g.oneDay("30/09/2026"), {y:2026,m:9,d:30});   // day first, as the team writes
assert.deepEqual(g.oneDay("09/30/2026"), {y:2026,m:9,d:30});   // only month-first can be real
assert.deepEqual(g.oneDay("30 Sep 2026"), {y:2026,m:9,d:30});
assert.deepEqual(g.oneDay("1st December 2026"), {y:2026,m:12,d:1});
assert.deepEqual(g.oneDay("Sep 30, 2026"), {y:2026,m:9,d:30});
assert.equal(g.oneDay("31 Feb 2026"), null);                   // not a real day
assert.equal(g.oneDay("Week 42"), null);
assert.equal(g.oneDay("1,234"), null);

// --- periods
assert.deepEqual(g.periodOf("September 2026"), {start:"2026-09-01", end:"2026-09-30", label:"September 2026"});
assert.deepEqual(g.periodOf("Sep-26").start, "2026-09-01");
assert.deepEqual(g.periodOf("Feb 2024").end, "2024-02-29");    // leap year
assert.equal(g.periodOf("1 Sep 2026 - 30 Sep 2026").end, "2026-09-30");
assert.equal(g.periodOf("1 - 30 Sep 2026").start, "2026-09-01");
assert.equal(g.periodOf("2026-12-01 to 2026-12-07").end, "2026-12-07");
assert.equal(g.periodOf("01/12/2026 - 07/12/2026").start, "2026-12-01");
assert.equal(g.periodOf("30-09-2026"), null);                  // one day, not a range
assert.equal(g.periodOf("Week 42"), null);
assert.equal(g.periodOf("Clicks"), null);
assert.equal(g.periodOf("Top 10 - 20"), null);
assert.equal(g.periodOf("30 Sep 2026 - 1 Sep 2026"), null);    // backwards
console.log("dates ok");

// --- metric labels
assert.equal(g.metricOf("Clicks"), "clicks");
assert.equal(g.metricOf("Total Impressions"), "impressions");
assert.equal(g.metricOf("Click-through rate"), "ctr");
assert.equal(g.metricOf("CTR %"), "ctr");
assert.equal(g.metricOf("Avg. Position"), "position");
assert.equal(g.metricOf("Keywords in top 10"), "");
assert.equal(g.scopeOf("Non-Branded Clicks"), "nonBranded");
assert.equal(g.scopeOf("Branded Clicks"), "branded");
assert.equal(g.scopeOf("Clicks"), "overall");

// --- a weekly KPI sheet: periods across the columns
const kpi = {tabs:[{name:"Weekly KPIs MG", aoa:[
  ["MG Motors — weekly", "", ""],
  ["Metric", "1 Dec 2026 - 7 Dec 2026", "24 Nov 2026 - 30 Nov 2026"],
  ["Clicks", "8,741", "8,102"],
  ["Branded Clicks", "6,891", "6,400"],
  ["Non-Branded Clicks", "1,850", "1,702"],
  ["Impressions", "1,204,330", "1,180,004"],
  ["CTR", "0.73%", "0.69%"],
  ["Avg. Position", "14.2", "14.9"],
  ["Keywords in top 10", "69/930", "64/930"]]}]};
const c = g.gscClaims(kpi);
const pick = (m,s,col)=>c.filter(x=>x.metric===m&&x.scope===s&&x.start===col);
assert.equal(pick("clicks","overall","2026-12-01")[0].value, 8741);
assert.equal(pick("clicks","branded","2026-12-01")[0].value, 6891);
assert.equal(pick("clicks","nonBranded","2026-11-24")[0].value, 1702);
assert.equal(pick("ctr","overall","2026-12-01")[0].value, 0.73);
assert.equal(pick("ctr","overall","2026-12-01")[0].pc, true);
assert.equal(pick("position","overall","2026-12-01")[0].value, 14.2);
assert.equal(c.filter(x=>/top 10/i.test(x.label)).length, 0);  // not a metric it can check
console.log("columns ok:", c.length, "claims");

// --- a one-period report: label in a cell, metrics down the rows
const one = {tabs:[{name:"Performance", aoa:[
  ["MG Motors performance report"],
  ["Period: 1 Nov 2026 - 30 Nov 2026"],
  [""], ["Clicks", "34,210"], ["Impressions", "5,004,118"], ["Average Position", "12.8"]]}]};
const c2 = g.gscClaims(one);
assert.equal(c2.length, 3);
assert.equal(c2[0].start, "2026-11-01"); assert.equal(c2[0].end, "2026-11-30");
assert.equal(c2.find(x=>x.metric==="clicks").value, 34210);
console.log("single period ok");

// --- a file with no period says nothing at all
assert.equal(g.gscClaims({tabs:[{name:"Meta tags", aoa:[["URL","Title","Description"],["/a","T","D"]]}]}).length, 0);
assert.equal(g.gscClaims({tabs:[{name:"x", aoa:[["Clicks","8,741"]]}]}).length, 0);
console.log("no guessing ok");

// --- which property
const sites=[{url:"https://www.other.com/"},{url:"sc-domain:mgmotor.co.in"},{url:"https://www.mgmotor.co.in/"}];
assert.equal(g.gscSite(sites,"mgmotor.co.in"), "sc-domain:mgmotor.co.in");
assert.equal(g.gscSite([{url:"https://www.mgmotor.co.in/"}],"www.mgmotor.co.in"), "https://www.mgmotor.co.in/");
assert.equal(g.gscSite(sites,"gostops.com"), "");
assert.equal(g.gscSite(sites,""), "");

// --- tolerance
assert.equal(g.gscOff("clicks", 8700, 8741), false);           // a day's lag, not an error
assert.equal(g.gscOff("clicks", 8700, 12400), true);
assert.equal(g.gscOff("clicks", 100, 108), false);
assert.equal(g.gscOff("ctr", 0.0073, 0.0075), false);
assert.equal(g.gscOff("ctr", 0.0073, 0.0210), true);
assert.equal(g.gscOff("position", 14.2, 14.9), false);
assert.equal(g.gscOff("position", 14.2, 22.0), true);
console.log("tolerance ok");


const build = (S, api, site, on, terms) => new Function("S","api","clientSite","srcOn","brandTerms", code + "return gscProblems;")(S, api, ()=>site, ()=>on, ()=>terms||[]);

// a day old enough that Search Console has settled it
const d = n => { const x = new Date(Date.now()-n*864e5); return x.toISOString().slice(0,10); };
const START = d(12), END = d(6);
const sheet = (clicks, imp, ctr, pos, brand, nonbrand) => ({ client:"MG Motors", name:"Weekly KPIs.xlsx", tabs:[{name:"MG", aoa:[
  ["Metric", START + " to " + END],
  ["Clicks", clicks], ["Branded Clicks", brand], ["Non-Branded Clicks", nonbrand],
  ["Impressions", imp], ["CTR", ctr], ["Avg. Position", pos]]}]});

const REAL = {overall:{clicks:8650, impressions:1200000, ctr:0.0072, position:14.3}};
const calls = [];
const api = {kind:"supabase", fn: async (n, b) => { calls.push(b.step);
  if(b.step==="googleSites") return {sites:[{url:"sc-domain:mgmotor.co.in"}]};
  if(b.step==="googleStats") return REAL; throw new Error("x"); }};
const S = {google:{refresh_token:"R"}};

// 1. figures that match: nothing to say
let F = await build(S, api, "mgmotor.co.in", true)(sheet("8,700","1,205,000","0.72%","14.5","6,800","1,900"));
assert.deepEqual(F.map(f=>f.problem), [], "matching figures should be silent, got: "+JSON.stringify(F.map(f=>f.problem)));
console.log("1 matching figures -> silent");

// 2. clicks far off: Major, and it names both numbers
F = await build(S, api, "mgmotor.co.in", true)(sheet("12,400","1,205,000","0.72%","14.5","9,600","2,800"));
const clk = F.find(f=>/Clicks was/.test(f.problem));
assert.ok(clk, "expected a clicks finding, got "+JSON.stringify(F.map(f=>f.problem)));
assert.equal(clk.sev, "Major");
assert.match(clk.problem, /12,400/); assert.match(clk.problem, /8,650/); assert.match(clk.problem, /mgmotor\.co\.in/);
assert.equal(clk.check, "X7");
console.log("2 clicks off ->", clk.sev + ":", clk.problem.slice(0,95));

// 3. position off by a lot
F = await build(S, api, "mgmotor.co.in", true)(sheet("8,700","1,205,000","0.72%","22.0","6,800","1,900"));
const ps = F.find(f=>/Average position/.test(f.problem));
assert.ok(ps); assert.match(ps.problem, /22\.0/); assert.match(ps.problem, /14\.3/);
console.log("3 position off ->", ps.sev);

// 4. the two halves do not add up: caught with no call to Google at all
calls.length = 0;
F = await build(S, api, "mgmotor.co.in", true)(sheet("8,700","1,205,000","0.72%","14.5","6,800","3,500"));
const sum = F.find(f=>/plus non-branded/.test(f.problem));
assert.ok(sum, "expected the sum check, got "+JSON.stringify(F.map(f=>f.problem)));
assert.equal(sum.sev, "Major"); assert.match(sum.problem, /10,300/); assert.match(sum.problem, /8,700/);
console.log("4 halves do not add up ->", sum.problem.slice(0,110));

// 5. the switch is off: no call, no finding
calls.length = 0;
F = await build(S, api, "mgmotor.co.in", false)(sheet("12,400","1,205,000","0.72%","22.0","9,600","2,800"));
assert.deepEqual(F, []); assert.deepEqual(calls, [], "a switched-off source must not spend a call");
console.log("5 switch off -> no findings, no calls");

// 6. no Google connected: says so once, spends nothing
calls.length = 0;
F = await build({google:null}, api, "mgmotor.co.in", true)(sheet("12,400","1,205,000","0.72%","22.0","9,600","2,800"));
assert.equal(F.filter(f=>/no Google account is connected/.test(f.problem)).length, 1);
assert.deepEqual(calls, []);
console.log("6 not connected ->", F.find(f=>/connected/.test(f.problem)).sev);

// 7. the account cannot open that property
F = await build(S, api, "gostops.com", true)(sheet("8,700","1,205,000","0.72%","14.5","6,800","1,900"));
const no = F.find(f=>/cannot open a Search Console property/.test(f.problem));
assert.ok(no); assert.match(no.problem, /gostops\.com/); assert.equal(no.sev, "Verify");
console.log("7 no property ->", no.problem.slice(0,80));

// 8. a file with no period: silent, and never calls Google
calls.length = 0;
F = await build(S, api, "mgmotor.co.in", true)({client:"MG", name:"Meta tags.xlsx",
  tabs:[{name:"Meta", aoa:[["URL","Title"],["/a","Buy MG"]]}]});
assert.deepEqual(F, []); assert.deepEqual(calls, []);
console.log("8 no period in the file -> silent, no calls");

// 9. a period too recent to be settled is left alone
calls.length = 0;
const fresh = sheet("12,400","1,205,000","0.72%","22.0","9,600","2,800");
fresh.tabs[0].aoa[0][1] = d(2) + " to " + d(1);
F = await build(S, api, "mgmotor.co.in", true)(fresh);
assert.deepEqual(calls, [], "Search Console's last days still move; do not judge them");
console.log("9 period from the last 3 days -> not judged");

// 10. Search Console refuses: said plainly, not swallowed
const bad = {kind:"supabase", fn: async (n,b) => { if(b.step==="googleSites") return {sites:[{url:"sc-domain:mgmotor.co.in"}]};
  throw new Error("User does not have sufficient permission for site."); }};
F = await build(S, bad, "mgmotor.co.in", true)(sheet("8,700","1,205,000","0.72%","14.5","6,800","1,900"));
assert.ok(F.find(f=>/sufficient permission/.test(f.problem)));
console.log("10 Search Console refuses -> reported");
// 11. with the brand's own terms written down, the two halves are checked as well as the whole
const WITH = {overall:{clicks:8650, impressions:1200000, ctr:0.0072, position:14.3},
  branded:{clicks:6800, impressions:400000, ctr:0.017, position:3.1},
  nonBranded:{clicks:1850, impressions:800000, ctr:0.0023, position:19.8}};
const apiB = {kind:"supabase", fn: async (n, b) => { calls.push(b.step + (b.brand && b.brand.length ? ":" + b.brand.join("+") : ""));
  if(b.step==="googleSites") return {sites:[{url:"sc-domain:mgmotor.co.in"}]};
  if(b.step==="googleStats") return WITH; throw new Error("x"); }};
calls.length = 0;
F = await build(S, apiB, "mgmotor.co.in", true, ["MG","MG Motor"])(sheet("8,700","1,205,000","0.72%","14.5","9,900","1,900"));
assert.ok(calls.some(c => /^googleStats:MG\+MG Motor$/.test(c)), "the brand terms must reach Search Console: " + calls);
const br = F.find(f=>/\(branded\)/.test(f.problem));
assert.ok(br, "a branded figure 3,100 out should be named: " + JSON.stringify(F.map(f=>f.problem)));
assert.match(br.problem, /9,900/); assert.match(br.problem, /6,800/); assert.match(br.problem, /MG, MG Motor/);
assert.ok(!F.some(f=>/\(non-branded\)/.test(f.problem)), "1,900 against 1,850 is within a day's lag");
console.log("11 branded half off ->", br.sev + ":", br.problem.slice(0, 95));

// 12. without brand terms, nothing is said about either half
calls.length = 0;
F = await build(S, apiB, "mgmotor.co.in", true, [])(sheet("8,700","1,205,000","0.72%","14.5","9,900","1,900"));
assert.ok(!F.some(f=>/\((?:non-)?branded\)/.test(f.problem)), "a split the tool guessed would be its own mistake");
assert.ok(calls.some(c => c === "googleStats"), "and it asks for no split: " + calls);
console.log("12 no brand terms -> no claim about either half");

console.log("Search Console check tests passed.");
