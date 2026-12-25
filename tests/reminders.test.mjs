import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { newWorkspace } from "../backend/commands.js";
import { enqueue, dispatch, deliver } from "../backend/notifications.js";
import { today, shiftMonths } from "../src/domain.js";

const admins = [
  { id: "a@example.com", email: "a@example.com", name: "A", notify: true },
];
const schema = await readFile(
  new URL("../backend/schema.sql", import.meta.url),
  "utf8",
);
let db, state, tenancy;
const accept = async () => "push";
const unconfigured = (d, event, settings) => deliver(d, event, settings, {});
const saveState = () =>
  db.query("UPDATE rentkeep.workspace SET data=$1", [JSON.stringify(state)]);
const makeDue = () =>
  db.query(
    "UPDATE rentkeep.deliveries SET next_attempt=now()-interval '1 minute'",
  );
const delivery = async () =>
  (await db.query("SELECT * FROM rentkeep.deliveries")).rows[0];

beforeEach(async () => {
  db = new PGlite();
  await db.exec(schema);
  tenancy = { id: "t", end: shiftMonths(today(), 2), archived: false };
  state = { ...newWorkspace(admins), tenancies: [tenancy] };
  await db.query("INSERT INTO rentkeep.workspace VALUES(true,0,$1)", [
    JSON.stringify(state),
  ]);
});
afterEach(() => db.close());

test("a reminder waits while no channel is set up, then sends once one is", async () => {
  for (let i = 0; i < 30; i++) {
    await enqueue(db, state, admins);
    await dispatch(db, state, admins, unconfigured);
    await makeDue();
  }
  const waiting = await delivery();
  assert.equal(waiting.status, "pending");
  assert.equal(waiting.attempts, 0);

  await dispatch(db, state, admins, accept);
  assert.equal((await delivery()).status, "accepted");
});

test("a reminder waits when push is set up but no phone is registered", async () => {
  const env = {
    VAPID_PUBLIC_KEY: "x",
    VAPID_PRIVATE_KEY: "x",
    VAPID_SUBJECT: "mailto:a@example.com",
  };
  await enqueue(db, state, admins);
  await dispatch(db, state, admins, (d, e, s) => deliver(d, e, s, env));
  const waiting = await delivery();
  assert.equal(waiting.status, "pending");
  assert.equal(waiting.attempts, 0);
  assert.ok(waiting.next_attempt > new Date(), "it backs off before rechecking");
});

test("provider failures still stop after 24 attempts", async () => {
  await enqueue(db, state, admins);
  for (let i = 0; i < 24; i++) {
    await dispatch(db, state, admins, async () => {
      throw Error("provider down");
    });
    await makeDue();
  }
  await enqueue(db, state, admins);
  assert.equal((await delivery()).status, "failed");
});

test("restoring a corrected end date revives its cancelled reminder", async () => {
  await enqueue(db, state, admins);
  const original = tenancy.end;
  tenancy.end = shiftMonths(original, 12);
  await saveState();
  await dispatch(db, state, admins, accept);
  assert.equal((await delivery()).status, "superseded");

  tenancy.end = original;
  await saveState();
  await enqueue(db, state, admins);
  await dispatch(db, state, admins, accept);
  assert.equal((await delivery()).status, "accepted");
});

test("a reminder that was already sent is never sent twice", async () => {
  await enqueue(db, state, admins);
  await dispatch(db, state, admins, accept);
  await enqueue(db, state, admins);
  await makeDue();
  let resent = 0;
  await dispatch(db, state, admins, async () => {
    resent++;
    return "push";
  });
  assert.equal(resent, 0);
});

test("reminders waiting for setup do not hold up one that can be sent", async () => {
  state.tenancies = Array.from({ length: 8 }, (_, i) => ({
    ...tenancy,
    id: "t" + i,
  }));
  await saveState();
  await enqueue(db, state, admins);
  await db.query(
    "UPDATE rentkeep.deliveries SET next_attempt=now()-interval '1 day' WHERE tenancy_id<>'t7'",
  );
  const tried = [];
  await dispatch(db, state, admins, async (d, event, settings) => {
    tried.push(event.tenancy_id);
    return event.tenancy_id === "t7" ? "push" : deliver(d, event, settings, {});
  });
  assert.equal(tried.at(-1), "t7");
  const { rows } = await db.query(
    "SELECT tenancy_id FROM rentkeep.deliveries WHERE status='accepted'",
  );
  assert.deepEqual(rows, [{ tenancy_id: "t7" }]);
});

const vapid = {
  VAPID_PUBLIC_KEY: "x",
  VAPID_PRIVATE_KEY: "x",
  VAPID_SUBJECT: "mailto:a@example.com",
};
const registerPhones = async (count) => {
  for (let i = 0; i < count; i++) {
    const endpoint = "https://fcm.googleapis.com/send/" + i;
    await db.query("INSERT INTO rentkeep.devices VALUES($1,$2,$3)", [
      endpoint,
      "a@example.com",
      JSON.stringify({
        endpoint,
        keys: { auth: "a".repeat(22), p256dh: "b".repeat(87) },
      }),
    ]);
  }
};

test("a reminder goes to every phone the person registered", async () => {
  await registerPhones(3);
  await enqueue(db, state, admins);
  const sent = [];
  const channel = await deliver(
    db,
    await delivery(),
    state.settings,
    vapid,
    async (sub) => sent.push(sub.endpoint),
  );
  assert.equal(channel, "push");
  assert.equal(sent.length, 3);
});

test("one dead phone is removed without stopping the others", async () => {
  await registerPhones(3);
  await enqueue(db, state, admins);
  const event = await delivery();
  const channel = await deliver(db, event, state.settings, vapid, async (sub) => {
    if (sub.endpoint.endsWith("/0"))
      throw Object.assign(Error("gone"), { statusCode: 410 });
    if (sub.endpoint.endsWith("/1"))
      throw Object.assign(Error("busy"), { statusCode: 500 });
  });
  assert.equal(channel, "push");
  const { rows } = await db.query(
    "SELECT endpoint FROM rentkeep.devices ORDER BY endpoint",
  );
  assert.deepEqual(
    rows.map((r) => r.endpoint.at(-1)),
    ["1", "2"],
  );
});

test("a reminder no phone accepts is reported as failed", async () => {
  await registerPhones(2);
  await enqueue(db, state, admins);
  await assert.rejects(
    deliver(db, await delivery(), state.settings, vapid, async () => {
      throw Error("offline");
    }),
    /No provider accepted/,
  );
});

test("each run still makes at most one real delivery attempt", async () => {
  state.tenancies = ["x", "y"].map((id) => ({ ...tenancy, id }));
  await saveState();
  await enqueue(db, state, admins);
  let sent = 0;
  await dispatch(db, state, admins, async () => {
    sent++;
    return "push";
  });
  assert.equal(sent, 1);
});
