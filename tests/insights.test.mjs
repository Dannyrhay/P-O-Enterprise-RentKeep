import { test } from "node:test";
import assert from "node:assert/strict";
import {
  filterInvoices,
  moneySummary,
  monthlyIncome,
  nextActions,
} from "../src/insights.js";

const NOW = "2026-12-25";
const invoice = (id, changes = {}) => ({
  id,
  number: `INV-${id}`,
  tenancyId: "t1",
  name: "Ama",
  room: "Court · Room 1",
  amount: 100000,
  currency: "GHS",
  due: "2027-01-05",
  ...changes,
});
const payment = (invoiceId, amount, date, changes = {}) => ({
  id: `p-${invoiceId}-${date}`,
  invoiceId,
  amount,
  date,
  ...changes,
});
const tenancy = (id, end, changes = {}) => ({
  id,
  roomId: "r1",
  name: `Tenant ${id}`,
  end,
  archived: false,
  ...changes,
});
const workspace = (changes = {}) => ({
  rooms: [{ id: "r1", location: "Court", name: "Room 1" }],
  tenancies: [],
  invoices: [],
  payments: [],
  settings: { months: [6, 3], currency: "GHS", admins: [] },
  ...changes,
});

test("money summary separates owed, overdue and collected this month", () => {
  const state = workspace({
    invoices: [
      invoice("a", { due: "2026-12-01" }),
      invoice("b"),
      invoice("c", { voidedAt: "2026-12-02", due: "2026-11-01" }),
      invoice("d", { due: NOW }),
    ],
    payments: [
      payment("a", 30000, "2026-12-03"),
      payment("b", 20000, "2026-11-30"),
      payment("b", 50000, "2026-12-04", { reversedAt: "2026-12-05" }),
    ],
  });

  const summary = moneySummary(state, NOW);

  assert.equal(summary.owed, 70000 + 80000 + 100000);
  assert.equal(summary.owedCount, 3);
  assert.equal(summary.overdue, 70000);
  assert.equal(summary.overdueCount, 1);
  assert.equal(summary.collected, 30000);
  assert.equal(summary.hasOtherCurrency, false);
});

test("money in another currency is never added to the totals", () => {
  const state = workspace({
    invoices: [invoice("a"), invoice("usd", { currency: "USD" })],
    payments: [payment("usd", 40000, "2026-12-03")],
  });

  const summary = moneySummary(state, NOW);

  assert.equal(summary.owed, 100000);
  assert.equal(summary.collected, 0);
  assert.equal(summary.hasOtherCurrency, true);
  assert.equal(monthlyIncome(state, NOW).at(-1).amount, 0);
});

test("monthly income covers the last six months across a year boundary", () => {
  const state = workspace({
    invoices: [invoice("a", { amount: 900000 })],
    payments: [
      payment("a", 1000, "2026-09-30"),
      payment("a", 2000, "2026-10-01"),
      payment("a", 3000, "2026-10-31"),
      payment("a", 4000, "2026-02-01"),
    ],
  });

  const months = monthlyIncome(state, "2026-03-31");
  assert.deepEqual(
    months.map((m) => m.month),
    ["2025-10", "2025-11", "2025-12", "2026-01", "2026-02", "2026-03"],
  );
  assert.equal(months[4].amount, 4000);
  assert.equal(
    monthlyIncome(state, NOW).find((m) => m.month === "2026-10").amount,
    5000,
  );
});

test("next actions put overdue money first, then ended and closest renewals", () => {
  const state = workspace({
    tenancies: [
      tenancy("late", "2027-05-01"),
      tenancy("ended", "2026-12-01"),
      tenancy("soon", "2027-01-20"),
      tenancy("far", "2029-01-01"),
      tenancy("gone", "2026-01-01", { archived: true }),
    ],
    invoices: [
      invoice("due"),
      invoice("newer", { due: "2026-12-20" }),
      invoice("older", { due: "2026-10-01" }),
      invoice("paid", { due: "2026-10-01" }),
      invoice("later", { due: "2027-06-01" }),
    ],
    payments: [payment("paid", 100000, "2026-10-02")],
  });

  const actions = nextActions(state, NOW);

  assert.deepEqual(
    actions.map((a) => a.target),
    ["older", "newer", "ended", "soon", "late", "due"],
  );
  assert.deepEqual(
    actions.map((a) => a.action),
    ["payment", "payment", "renew", "renew", "renew", "payment"],
  );
  assert.equal(new Set(actions.map((a) => a.id)).size, actions.length);
});

test("an empty workspace has no actions and no money", () => {
  const state = workspace({ rooms: [] });
  assert.deepEqual(nextActions(state, NOW), []);
  assert.equal(moneySummary(state, NOW).owed, 0);
});

test("invoices can be narrowed by status and by words, newest first", () => {
  const state = workspace({
    invoices: [
      invoice("late", { due: "2026-12-01", date: "2026-11-01" }),
      invoice("part", { name: "Kofi", date: "2026-12-10" }),
      invoice("paid", { due: "2026-11-01", date: "2026-10-01" }),
      invoice("void", { voidedAt: "2026-12-02", date: "2026-12-02" }),
    ],
    payments: [
      payment("paid", 100000, "2026-11-01"),
      payment("part", 100, "2026-12-11"),
    ],
  });
  const ids = (status, query = "") =>
    filterInvoices(state, { status, query }, NOW).map((i) => i.id);

  assert.deepEqual(ids("all"), ["part", "void", "late", "paid"]);
  assert.deepEqual(ids("unpaid"), ["part", "late"]);
  assert.deepEqual(ids("overdue"), ["late"]);
  assert.deepEqual(ids("paid"), ["paid"]);
  assert.deepEqual(ids("all", " kofi "), ["part"]);
  assert.deepEqual(ids("all", "inv-LATE"), ["late"]);
  assert.deepEqual(ids("unpaid", "nobody"), []);
});
