// The invoice lifecycle, tested without a browser: stage order, who owns what, and what counts as overdue.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
const grab = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); return src.slice(i, j); };
const code = grab("const INV_STAGES = [", "/* ---------- made-up data")
  + grab("const SEED_CLIENTS = [", "const SEED_WORK");
const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const build = (S) => new Function("S", "today", "api", "render", "setStatus", "esc", "fmtD", "plural",
  code + "return {INV_STAGES, INV_SIDE, stageAt, stageNo, sideAt, invOverdue, invOwner, invDaysIn, money, SEED_CLIENTS, SEED_INVOICES};")(
  S, () => day(0), {}, () => {}, () => {}, x => x, d => String(d), (n,a,b) => `${n} ${n===1?a:b}`);

const S = { inv: { clients: [{ id:"c1", name:"Northwind", account_manager:"Ajaypal", finance_email:"ap@nw.test" }],
  engagements: [], deliverables: [], invoices: [], activity: [] } };
const g = build(S);
const inv = (o) => Object.assign({ client_id:"c1", stage:"INVOICE_SENT", side:null, due_date:day(10), last_action_at:new Date().toISOString() }, o);

// --- the six stages run in order, and the side states are decisions, not places
assert.deepEqual(g.INV_STAGES.map(s => s.k),
  ["DELIVERY_APPROVED","INVOICE_PENDING","INVOICE_GENERATED","INVOICE_SENT","PAYMENT_PENDING","PAID"]);
assert.ok(g.stageNo("INVOICE_PENDING") < g.stageNo("PAID"));
assert.deepEqual(g.INV_SIDE.map(s => s.k), ["DISPUTED","ON_HOLD","WRITTEN_OFF"]);
assert.ok(g.INV_SIDE.every(s => s.stops), "a disputed or held invoice must stop its clock");

// --- overdue is the due date against today, and only once the client has the invoice
assert.equal(g.invOverdue(inv({ due_date: day(10) })), true, "sent, due ten days ago");
assert.equal(g.invOverdue(inv({ due_date: day(-5) })), false, "due in five days is not overdue");
assert.equal(g.invOverdue(inv({ stage:"INVOICE_GENERATED", due_date: day(10) })), false,
  "the client never got it, so the lateness is ours, not theirs");
assert.equal(g.invOverdue(inv({ stage:"PAID", due_date: day(30) })), false, "paid is not overdue");
assert.equal(g.invOverdue(inv({ side:"DISPUTED", due_date: day(30) })), false, "a dispute stops the clock");
assert.equal(g.invOverdue(inv({ side:"ON_HOLD", due_date: day(30) })), false);
assert.equal(g.invOverdue(inv({ due_date: "" })), false, "no due date, no claim");

// --- the owner comes from the stage, and is a person or a mailbox, never a department
assert.equal(g.invOwner(inv({ stage:"INVOICE_PENDING" })), "ap@nw.test");
assert.equal(g.invOwner(inv({ stage:"INVOICE_GENERATED" })), "ap@nw.test");
assert.equal(g.invOwner(inv({ stage:"INVOICE_SENT" })), "Ajaypal");
assert.equal(g.invOwner(inv({ stage:"PAYMENT_PENDING" })), "Ajaypal");
assert.equal(g.invOwner(inv({ stage:"PAID" })), "ap@nw.test");

// --- days in the stage comes from the last thing that happened, not the issue date
assert.equal(g.invDaysIn(inv({ last_action_at: new Date(Date.now() - 12 * 864e5).toISOString() })), 12);
assert.equal(g.invDaysIn(inv({ last_action_at: "" })), 0);

// --- money is shown in the client's own currency
assert.equal(g.money(120000, "INR"), "₹1,20,000");
assert.equal(g.money(4200, "USD"), "$4,200");

// --- the seed covers every stage and every side state, with stuck and overdue among them
const seen = new Set(g.SEED_INVOICES.map(r => r[1]));
g.INV_STAGES.forEach(s => assert.ok(seen.has(s.k), "no seeded invoice sits in " + s.k));
const sides = new Set(g.SEED_INVOICES.map(r => r[2]).filter(Boolean));
g.INV_SIDE.forEach(s => assert.ok(sides.has(s.k), "no seeded invoice is " + s.k));
assert.equal(g.SEED_INVOICES.length, 20);
assert.equal(g.SEED_CLIENTS.length, 4);
assert.ok(g.SEED_INVOICES.some(r => r[5] > 20), "none of the seeded invoices is stuck");
assert.ok(g.SEED_CLIENTS.some(c => c.currency === "USD"), "every seeded client bills in one currency");

console.log("Invoice lifecycle tests passed.");
