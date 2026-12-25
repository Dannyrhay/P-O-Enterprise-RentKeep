import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { newWorkspace, executeCommand } from "../backend/commands.js";
import { administrators } from "../backend/runtime.js";
import * as domain from "../src/domain.js";

const { balance, today } = domain;
const admins = administrators({ ADMIN_EMAILS: "a@example.com,b@example.com" });
const actor = admins[0];
let state;
const run = (type, id, data) => executeCommand(state, { type, id, data }, actor);
const pay = (reference = "TX1") =>
  run("payment", state.invoices[0].id, {
    amount: "400",
    date: today(),
    method: "Bank transfer",
    reference,
    verified: true,
  });
const fix = { reason: "Typed the wrong amount", confirmed: true };

beforeEach(() => {
  state = newWorkspace(admins);
  run("room", null, { name: "Shop 1", note: "" });
  run("tenancy", null, {
    roomId: state.rooms[0].id,
    name: "Demo Tenant",
    email: "",
    phone: "",
    start: today(),
    term: 1,
    rent: "1000",
    frequency: "year",
  });
  run("invoice", null, {
    tenancyId: state.tenancies[0].id,
    amount: "1000",
    due: today(),
    description: "Rent",
  });
});

test("voiding an invoice clears its balance and keeps the record", () => {
  run("void", state.invoices[0].id, fix);
  const [invoice] = state.invoices;
  assert.equal(state.invoices.length, 1);
  assert.equal(invoice.amount, 100000);
  assert.equal(balance(invoice, state.payments), 0);
  assert.equal(invoice.voidedAt, today());
  assert.equal(invoice.voidedBy, actor.id);
  assert.equal(invoice.voidReason, fix.reason);
});

test("a voided invoice cannot be paid or voided again", () => {
  run("void", state.invoices[0].id, fix);
  assert.throws(() => pay());
  assert.throws(() => run("void", state.invoices[0].id, fix), /already/);
});

test("an invoice with a live payment cannot be voided until it is reversed", () => {
  pay();
  assert.throws(() => run("void", state.invoices[0].id, fix), /[Rr]everse/);
  run("reverse", state.payments[0].id, fix);
  run("void", state.invoices[0].id, fix);
  assert.ok(state.invoices[0].voidedAt);
});

test("reversing a payment restores the balance and allows a corrected entry", () => {
  pay();
  run("reverse", state.payments[0].id, fix);
  assert.equal(balance(state.invoices[0], state.payments), 100000);
  assert.equal(state.payments[0].reversedBy, actor.id);
  assert.equal(state.payments[0].reversalReason, fix.reason);
  assert.throws(() => run("reverse", state.payments[0].id, fix), /already/);

  pay("TX1");
  assert.equal(balance(state.invoices[0], state.payments), 60000);
  assert.deepEqual(
    state.payments.map((p) => p.receipt),
    ["RK-0001", "RK-0002"],
  );
  assert.throws(() => pay("TX1"), /already recorded/);
});

test("corrections need a reason, a confirmation and an existing record", () => {
  pay();
  const invoice = state.invoices[0].id,
    payment = state.payments[0].id;
  for (const [type, id] of [
    ["void", invoice],
    ["reverse", payment],
  ]) {
    assert.throws(() => run(type, id, { ...fix, reason: " " }));
    assert.throws(() => run(type, id, { ...fix, confirmed: false }));
    assert.throws(() => run(type, "missing", fix), /no longer exists/);
  }
});

test("one transfer can cover two invoices only when that is confirmed", () => {
  pay("TX1");
  run("invoice", null, {
    tenancyId: state.tenancies[0].id,
    amount: "500",
    due: today(),
    description: "Second period",
  });
  const second = (split) =>
    run("payment", state.invoices[1].id, {
      amount: "500",
      date: today(),
      method: "Bank transfer",
      reference: " tx1 ",
      verified: true,
      split,
    });
  assert.throws(() => second(), /already recorded on INV-0001/);
  assert.throws(() => second(false), /already recorded/);
  second(true);
  assert.equal(balance(state.invoices[1], state.payments), 0);
});

test("a repeated transfer on the same invoice is always refused", () => {
  pay("TX1");
  assert.throws(
    () =>
      run("payment", state.invoices[0].id, {
        amount: "100",
        date: today(),
        method: "Bank transfer",
        reference: "TX1",
        verified: true,
        split: true,
      }),
    /already recorded on this invoice/,
  );
});

test("receipts name the main administrator instead of saying You", () => {
  pay();
  assert.equal(state.payments[0].admin, "Primary administrator");
  assert.equal(domain.adminLabel("You"), "Primary administrator");
  assert.equal(domain.adminLabel("Mum"), "Mum");
});
