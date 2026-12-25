import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { migrate } from "../backend/migrate.js";

const failing = (error, times) => {
  let calls = 0;
  return {
    query: async () => {
      if (++calls <= times) throw error;
    },
    calls: () => calls,
  };
};
const quick = { attempts: 3, delay: 1 };

test("updates a database and can safely run again", async () => {
  const db = new PGlite();
  const pool = { query: (sql) => db.exec(sql) };
  assert.equal(await migrate(pool, quick), "updated");
  assert.equal(await migrate(pool, quick), "updated");
  await db.query("SELECT detail FROM rentkeep.operations");
  await db.close();
});

test("never waits long for a table that is in use", async () => {
  let sent;
  await migrate({ query: async (sql) => (sent = sql) }, quick);
  assert.match(sent, /^SET lock_timeout='5s';/);
});

test("waits for a database that is still waking up", async () => {
  const refused = Object.assign(Error("refused"), { code: "ECONNREFUSED" });
  const pool = failing(refused, 2);
  assert.equal(await migrate(pool, quick), "updated");
  assert.equal(pool.calls(), 3);
});

test("gives up with the original error when the database stays away", async () => {
  const pool = failing(Error("refused"), 99);
  await assert.rejects(migrate(pool, quick), /refused/);
  assert.equal(pool.calls(), 3);
});

test("leaves the schema alone when the login may not change it", async () => {
  const pool = failing(Object.assign(Error("denied"), { code: "42501" }), 99);
  assert.equal(await migrate(pool, quick), "not permitted");
  assert.equal(pool.calls(), 1);
});
