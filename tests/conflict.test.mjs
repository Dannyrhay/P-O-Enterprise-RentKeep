import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { resolveConflict, formValues } from "../src/conflict.js";

let before, after;
const typed = (changes) => ({ ...formValues("edit", before, "t1"), ...changes });
const edit = (data) =>
  resolveConflict(before, after, { type: "edit", id: "t1", data });

beforeEach(() => {
  before = {
    rooms: [
      { id: "r1", name: "Shop 1", location: "Osu", kind: "Shop", note: "" },
      { id: "r2", name: "Shop 2", location: "Osu", kind: "Shop", note: "" },
    ],
    tenancies: [
      {
        id: "t1",
        roomId: "r1",
        name: "Demo Tenant",
        email: "",
        phone: "111",
        start: "2026-01-01",
        end: "2027-01-01",
        term: 1,
        rent: 100050,
        frequency: "year",
        archived: false,
      },
    ],
    invoices: [{ id: "i1", tenancyId: "t1", amount: 50000 }],
    payments: [],
    settings: { months: [6, 3], push: true, email: true },
  };
  after = structuredClone(before);
});

test("an unrelated change keeps the form open with everything typed", () => {
  after.rooms[1].note = "Repainted";
  const data = typed({ phone: "222" });
  const result = edit(data);
  assert.equal(result.open, true);
  assert.deepEqual(result.draft, data);
  assert.match(result.message, /save again/i);
});

test("edits to different fields of one record are combined", () => {
  after.tenancies[0].rent = 200000;
  const result = edit(typed({ phone: "222" }));
  assert.equal(result.open, true);
  assert.equal(result.draft.phone, "222");
  assert.equal(result.draft.rent, "2000");
  assert.match(result.message, /also changed this record/);
  assert.doesNotMatch(result.message, /different value/);
});

test("a field both people changed keeps the typed value and is named", () => {
  after.tenancies[0].phone = "333";
  const result = edit(typed({ phone: "222" }));
  assert.equal(result.draft.phone, "222");
  assert.match(result.message, /different value.*phone \(333\)/);
});

test("a start and term changed by different people get a matching end date", () => {
  Object.assign(after.tenancies[0], { start: "2026-03-01", end: "2027-03-01" });
  const { draft, message } = edit(typed({ term: "2", end: "2028-01-01" }));
  assert.deepEqual(
    [draft.start, draft.term, draft.end],
    ["2026-03-01", "2", "2028-03-01"],
  );
  assert.match(message, /end date was recalculated/);
  assert.doesNotMatch(message, /different value/);
});

test("an end date only one person typed is not recalculated", () => {
  after.tenancies[0].phone = "333";
  assert.equal(edit(typed({ end: "2026-12-15" })).draft.end, "2026-12-15");
});

test("a renewal warns when the tenancy it starts from was changed", () => {
  after.tenancies[0].end = "2026-11-01";
  const result = resolveConflict(before, after, {
    type: "renew",
    id: "t1",
    data: {},
  });
  assert.equal(result.open, true);
  assert.match(result.message, /changed this tenancy.*start date/);
});

test("the same rent typed with other decimals is not a change", () => {
  after.tenancies[0].rent = 200000;
  assert.equal(edit(typed({ rent: "1000.50" })).draft.rent, "2000");
});

test("an edited unit is combined too", () => {
  after.rooms[0].note = "Corner";
  const result = resolveConflict(before, after, {
    type: "room",
    id: "r1",
    data: { ...formValues("room", before, "r1"), name: "Shop 1A" },
  });
  assert.equal(result.draft.name, "Shop 1A");
  assert.equal(result.draft.note, "Corner");
});

test("a new tenancy whose unit was taken stays open and says so", () => {
  after.tenancies.push({ id: "t2", roomId: "r2", archived: false });
  const data = { roomId: "r2", name: "Someone" };
  const result = resolveConflict(before, after, {
    type: "tenancy",
    id: "r2",
    data,
  });
  assert.equal(result.open, true);
  assert.deepEqual(result.draft, data);
  assert.match(result.message, /unit.*taken/);
});

test("forms close when their record can no longer be acted on", () => {
  const closes = (action, change) => {
    const next = structuredClone(before);
    change(next);
    const result = resolveConflict(before, next, { data: {}, ...action });
    assert.equal(result.open, false, action.type);
    assert.match(result.message, /not saved/);
  };
  const archive = (s) => (s.tenancies[0].archived = true);
  for (const type of ["edit", "archive", "renew"])
    closes({ type, id: "t1" }, archive);
  closes({ type: "invoice", data: { tenancyId: "t1" } }, archive);
  closes({ type: "payment", id: "i1" }, (s) => (s.invoices[0].voidedAt = "x"));
  closes({ type: "payment", id: "i1" }, (s) =>
    s.payments.push({ id: "p1", invoiceId: "i1", amount: 50000 }),
  );
  closes({ type: "void", id: "i1" }, (s) =>
    s.payments.push({ id: "p1", invoiceId: "i1", amount: 1 }),
  );
  before.payments.push({ id: "p1", invoiceId: "i1", amount: 1 });
  closes({ type: "reverse", id: "p1" }, (s) => (s.payments[0].reversedAt = "x"));
});

test("a payment form warns when the outstanding amount moved", () => {
  after.payments.push({ id: "p1", invoiceId: "i1", amount: 100 });
  const result = resolveConflict(before, after, {
    type: "payment",
    id: "i1",
    data: {},
  });
  assert.equal(result.open, true);
  assert.match(result.message, /amount/);
});

test("settings say whether the other administrator changed them", () => {
  const action = { type: "settings", data: {} };
  after.rooms[0].note = "x";
  assert.match(resolveConflict(before, after, action).message, /save again/i);
  after.settings.months = [4];
  assert.match(
    resolveConflict(before, after, action).message,
    /changed the settings.*not saved/,
  );
});
