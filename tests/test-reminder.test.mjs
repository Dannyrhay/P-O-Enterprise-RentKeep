import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { PGlite } from "@electric-sql/pglite";
import { newWorkspace } from "../backend/commands.js";
import { deliver, NO_CHANNEL } from "../backend/notifications.js";
import { makeTestReminder } from "../backend/test-reminder.js";
import { administrators } from "../backend/runtime.js";
import { handleApi } from "../netlify/functions/api.mjs";

const admins = administrators({
  ADMIN_EMAILS: "a@example.com,b@example.com,c@example.com",
});
const [actor] = admins;
const vapid = {
  VAPID_PUBLIC_KEY: "x",
  VAPID_PRIVATE_KEY: "x",
  VAPID_SUBJECT: "https://rentkeep.invalid",
};
const schema = await readFile(
  new URL("../backend/schema.sql", import.meta.url),
  "utf8",
);
let db;
const registerPhone = (account) => {
  const endpoint = "https://fcm.googleapis.com/send/" + account;
  const keys = { auth: "a".repeat(22), p256dh: "b".repeat(87) };
  return db.query("INSERT INTO rentkeep.devices VALUES($1,$2,$3)", [
    endpoint,
    account,
    JSON.stringify({ endpoint, keys }),
  ]);
};
const unconfigured = async () => {
  throw Object.assign(Error("none"), { code: NO_CHANNEL });
};

beforeEach(async () => {
  db = new PGlite();
  await db.exec(schema);
  await db.query("INSERT INTO rentkeep.workspace VALUES(true,0,$1)", [
    JSON.stringify(newWorkspace(admins)),
  ]);
});
afterEach(() => db.close());

test("a test reaches only the phones of the person who asked", async () => {
  await registerPhone("a@example.com");
  await registerPhone("b@example.com");
  const sent = [];
  const send = makeTestReminder({
    send: (d, event, settings) =>
      deliver(d, event, settings, vapid, async (sub, payload) =>
        sent.push([sub.endpoint, JSON.parse(payload).title]),
      ),
  });
  assert.equal(await send(db, actor), "push");
  assert.deepEqual(sent, [
    ["https://fcm.googleapis.com/send/a@example.com", "RentKeep test reminder"],
  ]);
});

test("a test never adds to the real reminders", async () => {
  await makeTestReminder({ send: async () => "email" })(db, actor);
  const { rows } = await db.query("SELECT * FROM rentkeep.deliveries");
  assert.deepEqual(rows, []);
});

test("without a phone or email set up it says what to do, and can be retried", async () => {
  const send = makeTestReminder({ send: unconfigured });
  const expected = { status: 422, message: /switched on and saved/ };
  await assert.rejects(send(db, actor), expected);
  await assert.rejects(send(db, actor), expected);
});

test("a rejected test is reported, not hidden", async () => {
  const send = makeTestReminder({
    send: async () => {
      throw Error("secret provider detail");
    },
  });
  await assert.rejects(send(db, actor), (e) => {
    assert.equal(e.status, 502);
    assert.doesNotMatch(e.message, /secret/);
    return true;
  });
});

test("a refusal is logged with its code but not the phone's address", async (t) => {
  await registerPhone("a@example.com");
  const log = t.mock.method(console, "error", () => {});
  const send = makeTestReminder({
    send: (d, event, settings) =>
      deliver(d, event, settings, vapid, async () => {
        throw Object.assign(Error("https://fcm.googleapis.com/send/x"), {
          statusCode: 403,
        });
      }),
  });
  await assert.rejects(send(db, actor), { status: 502 });
  const logged = log.mock.calls.map((c) => c.arguments.join(" ")).join("\n");
  assert.match(logged, /403/);
  assert.doesNotMatch(logged, /fcm\.googleapis/);
});

test("the phone shows what was sent, or a reminder when it cannot be read", async () => {
  const listeners = {};
  const shown = [];
  let skipped = false;
  const self = {
    addEventListener: (name, run) => (listeners[name] = run),
    skipWaiting: () => (skipped = true),
    registration: {
      showNotification: (title, { body, tag }) => shown.push([title, body, tag]),
    },
  };
  vm.runInNewContext(
    await readFile(new URL("../public/sw.js", import.meta.url), "utf8"),
    { self },
  );
  const push = (text) =>
    listeners.push({
      data: text && { json: () => JSON.parse(text) },
      waitUntil() {},
    });
  listeners.install();
  push('{"title":"T","body":"B","tag":"rentkeep-test"}');
  push("not json");
  push();
  const fallback = [
    "RentKeep renewal reminder",
    "Open RentKeep to review an upcoming renewal.",
    "rentkeep-renewal",
  ];
  assert.deepEqual(shown, [["T", "B", "rentkeep-test"], fallback, fallback]);
  assert.ok(skipped, "an updated file replaces the old one at once");
});

test("tests are limited per person", async () => {
  let now = 0;
  const send = makeTestReminder({ send: async () => "push", clock: () => now });
  await send(db, actor);
  await assert.rejects(send(db, actor), { status: 429 });
  await send(db, admins[1]);
  now = 30_000;
  assert.equal(await send(db, actor), "push");
});

test("only reminder recipients can ask for a test", async () => {
  const call = (person) =>
    handleApi(
      new Request("https://rentkeep.invalid/api/test-reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }),
      {
        getAdmins: () => admins,
        getDatabase: () => ({
          connect: async () => ({ query: db.query.bind(db), release() {} }),
        }),
        verify: async () => person,
        sendTest: async () => "push",
      },
    );
  assert.equal((await call(admins[2])).status, 403);
  const allowed = await call(actor);
  assert.equal(allowed.status, 200);
  assert.deepEqual(await allowed.json(), { channel: "push" });
});
