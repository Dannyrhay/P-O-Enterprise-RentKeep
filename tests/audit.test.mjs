import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { administrators } from "../backend/runtime.js";
import { snapshot, writeCommand } from "../backend/store.js";

const admins = administrators({ ADMIN_EMAILS: "a@example.com,b@example.com" });
const schema = await readFile(
  new URL("../backend/schema.sql", import.meta.url),
  "utf8",
);
let db, revision;
const run = async (type, id, data) => {
  const result = await writeCommand(db, admins, admins[0], {
    requestId: crypto.randomUUID(),
    revision,
    action: { type, id, data },
  });
  revision = result.revision;
  return result.data;
};
const lastDetail = async () =>
  (
    await db.query(
      "SELECT detail FROM rentkeep.operations ORDER BY revision DESC LIMIT 1",
    )
  ).rows[0].detail;

beforeEach(async () => {
  db = new PGlite();
  await db.exec(schema);
  ({ revision } = await snapshot(db, admins));
});
afterEach(() => db.close());

test("a new record is stored in full in the history", async () => {
  const { rooms } = await run("room", null, { name: "Shop 1", note: "" });
  assert.deepEqual(await lastDetail(), [
    { record: "rooms", id: rooms[0].id, before: null, after: rooms[0] },
  ]);
});

test("an edit records only the changed fields, old and new", async () => {
  const { rooms } = await run("room", null, { name: "Shop 1", note: "Old" });
  await run("room", rooms[0].id, { name: "Shop 1", note: "New" });
  assert.deepEqual(await lastDetail(), [
    {
      record: "rooms",
      id: rooms[0].id,
      before: { note: "Old" },
      after: { note: "New" },
    },
  ]);
});

test("settings changes are recorded without administrator details", async () => {
  await run("settings", null, { months: [4], push: true, email: true });
  const detail = await lastDetail();
  assert.deepEqual(detail, [
    {
      record: "settings",
      id: null,
      before: { months: [6, 3] },
      after: { months: [4] },
    },
  ]);
});

test("reapplying the schema upgrades an existing history table", async () => {
  await db.query("ALTER TABLE rentkeep.operations DROP COLUMN detail");
  await db.query(
    "INSERT INTO rentkeep.operations(request_id,actor,payload_hash,revision,action) VALUES(gen_random_uuid(),'a','h',99,'room')",
  );
  await db.exec(schema);
  const { rows } = await db.query("SELECT detail FROM rentkeep.operations");
  assert.deepEqual(rows, [{ detail: null }]);
});
