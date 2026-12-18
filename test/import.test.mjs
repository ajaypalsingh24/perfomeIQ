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
  ["", "", "", "", "", "", "", "", "", "", ""],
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
for (const [row, bit] of [[5, "organisation goals"], [7, "more than one person"], [8, "not you or someone in your team"], [9, "target number or a measurable KPI"], [10, "not a date"], [11, "outside"], [12, "level"], [13, "not a number"]]) assert.ok(g.problems.some((p) => p.row === row && p.text.includes(bit)), `row ${row}: ${say}`);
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
console.log("import tests passed");
