import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { administrators } from "../backend/runtime.js";
import { snapshot, writeCommand } from "../backend/store.js";
import { listActivity } from "../backend/activity.js";
import { handleApi } from "../netlify/functions/api.mjs";
import { describeActivity } from "../src/activity/describe.js";
import { today } from "../src/domain.js";

const admins = administrators({ ADMIN_EMAILS: "a@example.com,b@example.com" });
const db = new PGlite();
let state, revision;
const run = async (actor, type, id, data) => {
  const result = await writeCommand(db, admins, actor, {
    requestId: crypto.randomUUID(),
    revision,
    action: { type, id, data },
  });
  ({ data: state, revision } = result);
  return result;
};
const latest = async () =>
  describeActivity((await listActivity(db, admins, 1))[0], state);

before(async () => {
  await db.exec(
    await readFile(new URL("../backend/schema.sql", import.meta.url), "utf8"),
  );
  ({ revision } = await snapshot(db, admins));
});
after(() => db.close());

test("each kind of change reads as a plain sentence", async () => {
  const [primary, mum] = admins;
  const contact = { email: "", phone: "", term: 1, frequency: "year" };
  await run(mum, "room", null, { location: "Court", name: "Shop 1", note: "" });
  assert.equal(await latest(), "added Court · Shop 1");
  const unit = state.rooms[0].id;
  await run(mum, "room", unit, { location: "Court", name: "Shop 1", note: "x" });
  assert.equal(await latest(), "updated Court · Shop 1");
  const lease = { ...contact, roomId: unit, name: "Ama", start: today() };
  await run(mum, "tenancy", null, { ...lease, rent: "1200" });
  assert.equal(await latest(), "added Ama as a tenant");
  const tenant = state.tenancies[0].id;
  await run(mum, "edit", tenant, { ...lease, rent: "1300" });
  assert.equal(await latest(), "updated Ama’s tenancy");
  await run(primary, "invoice", null, {
    tenancyId: tenant,
    amount: "1300",
    due: today(),
    description: "Rent",
  });
  assert.equal(await latest(), "created INV-0001 for Ama");
  const invoice = state.invoices[0].id;
  await run(primary, "payment", invoice, {
    amount: "500",
    date: today(),
    method: "Bank transfer",
    reference: "T1",
    verified: true,
  });
  assert.equal(await latest(), "recorded 500 GHS from Ama");
  const fix = { reason: "Mistake", confirmed: true };
  await run(primary, "reverse", state.payments[0].id, fix);
  assert.equal(await latest(), "reversed receipt RK-0001 from Ama");
  await run(primary, "void", invoice, fix);
  assert.equal(await latest(), "voided INV-0001 for Ama");
  await run(mum, "renew", tenant, { start: "2099-01-01", term: 1 });
  assert.equal(await latest(), "renewed Ama’s tenancy");
  await run(mum, "archive", state.tenancies[1].id, { confirmed: true });
  assert.equal(await latest(), "archived Ama’s tenancy");
  await run(mum, "settings", null, { months: [4], push: true, email: true });
  assert.equal(await latest(), "changed the reminder settings");
});

test("the list is newest first, limited and names roles instead of emails", async () => {
  const entries = await listActivity(db, admins, 3);
  assert.equal(entries.length, 3);
  assert.ok(entries[0].id > entries[1].id);
  assert.equal(entries[0].who, "Mum");
  assert.ok(!Number.isNaN(Date.parse(entries[0].at)));
  assert.doesNotMatch(JSON.stringify(entries), /@example\.com/);
});

test("entries without details or with a removed account still read well", async () => {
  await db.query(
    "INSERT INTO rentkeep.operations(request_id,actor,payload_hash,revision,action) VALUES(gen_random_uuid(),'old@example.com','h',9999,'payment')",
  );
  const [entry] = await listActivity(db, admins, 1);
  assert.equal(entry.who, "A former administrator");
  assert.equal(describeActivity(entry, state), "recorded a payment");
  assert.equal(
    describeActivity({ ...entry, action: "something-new" }, state),
    "changed the records",
  );
});

test("the activity address needs a signed-in administrator", async () => {
  const call = (signedIn, method = "GET") =>
    handleApi(
      new Request("https://rentkeep.invalid/api/activity", {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "POST" ? "{}" : undefined,
      }),
      {
        getAdmins: () => admins,
        getDatabase: () => ({
          connect: async () => ({ query: db.query.bind(db), release() {} }),
        }),
        verify: async () => {
          if (!signedIn) throw Object.assign(Error("Sign in."), { status: 401 });
          return admins[0];
        },
      },
    );
  assert.equal((await call(false)).status, 401);
  assert.equal((await call(true, "POST")).status, 404);
  const response = await call(true);
  assert.equal(response.status, 200);
  assert.ok((await response.json()).entries.length > 5);
});
