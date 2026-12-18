// Reading a quarterly plan and a team list from a sheet.
import assert from "node:assert/strict";
import "../public/people-core.js";
import "../public/lead-core.js";
import "../public/sheet-import.js";
const I = globalThis.SheetImport, LC = globalThis.LeadCore, PC = globalThis.PeopleCore;

// Dates and numbers.
assert.equal(I.toDay("31/03/2027"), "2027-03-31"); assert.equal(I.toDay("5-3-27"), "2027-03-05"); assert.equal(I.toDay("2027-03-31"), "2027-03-31");
assert.equal(I.toDay("31 Mar 2027"), "2027-03-31"); assert.equal(I.toDay("March 31, 2027"), "2027-03-31"); assert.equal(I.toDay(46477), "2027-03-31");
assert.equal(I.toDay("31/02/2027"), null); assert.equal(I.toDay("soon"), null); assert.equal(I.toDay(new Date(2027, 2, 31)), "2027-03-31");
assert.equal(I.toNum("₹1,00,000"), 100000); assert.equal(I.toNum("70%"), 70); assert.ok(Number.isNaN(I.toNum("lots"))); assert.equal(I.toNum(""), null); assert.ok(Number.isNaN(I.toNum(-3)));

const me = { id: "l", name: "Lena Lead", email: "lena@x.com" }, asha = { id: "a", name: "Asha Rao", email: "asha@x.com", aliases: ["AR"] }, ravi = { id: "r", name: "Ravi Kumar", email: "ravi@x.com" }, ravi2 = { id: "r2", name: "Ravi Shah", email: "ravi.s@x.com" };
const opts = { LC, quarter: "2027-Q1", me, team: [me, asha, ravi, ravi2], all: false, clients: ["ABC Technologies"], existing: [{ title: "Old goal", owner_id: "a" }] };
const aoa = [
  ["Q1 plan for the content team"],                       // a title row above the header
  ["Goal", "Owner", "Level", "Type", "KPI", "Target", "Unit", "Deadline", "Check against", "Client", "Expected outcome"],
  ["Hand in 30 blogs", "asha@x.com", "", "", "Blogs handed in", "30 blogs", "", "15/03/2027", "Files", "", "More traffic"],
  ["Cut revisions", "Lena Lead", "Team", "Process improvement", "One-round files", "85%", "", "", "", "abc technologies", ""],
  ["Company revenue", "Lena Lead", "Organisation", "Revenue", "", 100000, "₹ a month", "", "", "", ""],
  ["Ravi's goal", "Ravi", "", "", "Something", "", "", "", "", "", ""],
  ["Stranger's goal", "eve@x.com", "", "", "KPI", "", "", "", "", "", ""],
  ["No measure", "AR", "", "", "", "", "", "", "", "", ""],
  ["Bad date", "Asha Rao", "", "", "KPI", "", "", "next month", "", "", ""],
  ["Outside the quarter", "Asha Rao", "", "", "KPI", "", "", "01/05/2027", "", "", ""],
  ["Bad level", "Asha Rao", "Galaxy", "", "KPI", "", "", "", "", "", ""],
  ["Bad target", "Asha Rao", "", "", "", "lots", "", "", "", "", ""],
  ["Old goal", "Asha", "", "", "KPI", "", "", "", "", "", ""],
  ["Hand in 30 blogs", "Asha Rao", "", "", "KPI", "", "", "", "", "", ""],
];
const g = I.goalsFromSheet(aoa, opts);
assert.equal(g.goals.length, 2, JSON.stringify(g, null, 1));
const [b, c] = g.goals;
assert.deepEqual([b.owner_id, b.level, b.category, b.target, b.unit, b.deadline, b.metric, b.outcome, b.row], ["a", "individual", "individual", 30, "blogs", "2027-03-15", "files", "More traffic", 3]);
assert.deepEqual([c.owner_id, c.level, c.category, c.target, c.unit, c.deadline, c.client], ["l", "team", "process", 85, "%", "2027-03-31", "ABC Technologies"]);
const say = g.problems.map((p) => p.row + " " + p.text).join("\n");
for (const [row, bit] of [[5, "organisation goals"], [6, "more than one person"], [7, "not you or someone in your team"], [8, "target number or a measurable KPI"], [9, "not a date"], [10, "outside"], [11, "level"], [12, "not a number"]]) assert.ok(g.problems.some((p) => p.row === row && p.text.includes(bit)), `row ${row}: ${say}`);
assert.equal(g.skipped, 2);   // already in the plan, and twice in the file
assert.equal(I.goalsFromSheet(aoa, Object.assign({}, opts, { all: true })).goals.length, 3);   // leadership can add organisation goals
assert.ok(I.goalsFromSheet([["a", "b"], [1, 2]], opts).problems[0].text.includes("No header"));
assert.ok(I.goalsFromSheet([["Goal", "KPI"], ["x", "y"]], opts).problems[0].text.includes("Owner"));
{ const t = I.goalTemplate({ LC, quarter: "2027-Q1", me, team: [me, asha] }); assert.equal(I.goalsFromSheet(t.goals, Object.assign({}, opts, { team: [me, asha], existing: [] })).goals.length, 2); }   // the template reads back

// The team list.
const people = [{ id: "h", name: "Hana HR", email: "hana@x.com" }, { id: "m", name: "Meera Nair", email: "meera@x.com" }];
const team = [
  ["Name", "Email", "Department", "Designation", "Role", "Reports to", "Access", "Joined on"],
  ["Priya", "priya@x.com", "Content", "Writer", "", "Rohan Mehta", "", "10/01/2025"],      // her manager is a later row
  ["Rohan Mehta", "ROHAN@x.com", "Accounts", "Lead", "Team leader", "meera@x.com", "Manager", ""],
  ["Meera again", "meera@x.com", "", "", "", "", "", ""],                                   // already in GARUD: skipped
  ["Sneaky", "sneaky@x.com", "", "", "", "", "HR", ""],
  ["No email", "", "", "", "", "", "", ""],
  ["Lost", "lost@x.com", "", "", "", "Nobody Here", "", ""],
  ["Loop A", "a@x.com", "", "", "", "b@x.com", "", ""], ["Loop B", "b@x.com", "", "", "", "a@x.com", "", ""],
  ["Under lost", "ul@x.com", "", "", "", "lost@x.com", "", ""],
  ["Twice", "priya@x.com", "", "", "", "", "", ""],
  ["Kabir", "kabir@x.com", "", "", "Account manager", "", "Leadership", "2025-02-30"],
];
const t = I.teamFromSheet(team, { people, TRACKS: PC.TRACKS });
assert.deepEqual(t.people.map((p) => p.email), ["rohan@x.com", "priya@x.com"], JSON.stringify(t, null, 1));   // Rohan first: Priya reports to him
assert.deepEqual([t.people[0].manager, t.people[0].track, t.people[0].access, t.people[1].manager, t.people[1].joined_on, t.people[1].track], ["m", "lead", "manager", "new:rohan@x.com", "2025-01-10", "execution"]);
assert.equal(t.skipped, 1);
const ts = t.problems.map((p) => p.row + " " + p.text).join("\n");
for (const [row, bit] of [[5, "HR access"], [6, "not an email"], [7, "not in GARUD"], [8, "loop"], [9, "loop"], [10, "manager's row"], [11, "twice"], [12, "not a date"]]) assert.ok(t.problems.some((p) => p.row === row && p.text.includes(bit)), `row ${row}: ${ts}`);
{ const tt = I.teamTemplate({ TRACKS: PC.TRACKS }); assert.equal(I.teamFromSheet(tt.team, { people: [], TRACKS: PC.TRACKS }).people.length, 3); }
// The board plan format: Focus Area, Committed Target, Measurement & Deadline, "A + B" owners, a second table below.
{ const ajay = { id: "aj", name: "Ajaypal Singh Rathore", email: "ajay@x.com" }, atik = { id: "at", name: "Atik Khan", email: "atik@x.com" };
  const bp = [["Next Quarter Plan – OND"], ["Quarter Theme: Stabilize"],
    ["S.No.", "Category", "Focus Area", "Current Status / JAS Exit", "OND Committed Target", "Measurement & Deadline", "Owner", "Priority", "Status", "Notes"],
    [1, "AI Products", "Negative Thread Tracker", "Concept initiated", "Make it production-ready", "Internal launch + 2 live client use cases by 31 Oct", "Ajaypal + Tech/Atik", "P0", "", "needs work"],
    [2, "", "Account Health Manager", "Manual", "Build a health score", "MVP by 30 Nov; live use across Reddit Ops by Dec", "Atik + Sankalp Team", "PO", "", ""],
    [3, "Community", "Community Governance", "Done in JAS", "Operationalize governance", "100% audited monthly", "Atik", "P1", "", ""],
    [4, "Brand", "Third-Party Credibility", "", "Strengthen trust", "20 new reviews", "Shivendra + BGO", "P1", "", ""],
    [], ["OND Quarterly Success Metrics"], ["KPI", "JAS Exit / Baseline", "OND Target"], ["Total Reddit IDs", 766, "1,500+"]];
  const r = I.goalsFromSheet(bp, { LC, quarter: "2026-Q4", me: ajay, team: [ajay, atik], all: false, clients: [], existing: [] });
  assert.equal(r.goals.length, 3, JSON.stringify(r, null, 1)); assert.equal(r.problems.length, 1); assert.ok(r.problems[0].text.includes("Shivendra"));   // the metrics table below is not read
  const [n1, n2, n3] = r.goals;
  assert.deepEqual([n1.owner_id, n1.with, n1.deadline, n1.priority, n1.area, n1.category, n1.outcome, n1.baseline, n1.note, n1.level], ["aj", "Tech, Atik", "2026-10-31", "P0", "AI Products", "ai", "Make it production-ready", "Concept initiated", "needs work", "team"]);
  assert.deepEqual([n2.owner_id, n2.deadline, n2.priority, n2.category, n2.level], ["at", "2026-12-31", "P0", "ai", "individual"]);   // "by Dec" → 31 Dec; the merged Category cell carries down
  assert.deepEqual([n3.area, n3.category, n3.deadline], ["Community", "individual", "2026-12-31"]);
  assert.equal(I.quarterCode("Next Quarter Plan – OND"), "Q4"); assert.equal(I.quarterCode(" JAS"), "Q3"); assert.equal(I.quarterCode("Sheet7"), "");
  assert.deepEqual(I.datesIn("Lock by 20 July, clear 100% by 31 August; 5th Sept review", "2026-07-01", "2026-09-30"), ["2026-07-20", "2026-08-31", "2026-09-05"]);
  assert.deepEqual(I.datesIn("Launched 15 May; due 15/08/2026", "2026-07-01", "2026-09-30"), ["2026-08-15"]);
  assert.deepEqual(I.datesIn("100% tracked from 1 Oct; weekly review", "2026-10-01", "2026-12-31"), []);   // a start date is not a deadline
  assert.deepEqual(I.datesIn("Track 100% from 1 August; 2 case studies by 30 September", "2026-07-01", "2026-09-30"), ["2026-09-30"]);
  assert.deepEqual(I.datesIn("Clear 100% by 31 August and zero overdue through September", "2026-07-01", "2026-09-30"), ["2026-08-31", "2026-09-30"]);
  assert.deepEqual(I.datesIn("May the team grow", "2026-04-01", "2026-06-30"), []); }   // "May" alone is not a date
console.log("import tests passed");
