import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { administrators } from "../backend/runtime.js";
import { makeAuth, credentials } from "../backend/railway-auth.js";
import { createApp } from "../railway-server.mjs";

const origin = "https://rent.example";
const email = "one@example.test";
const key = randomBytes(32).toString("base64url");
const env = {
  ADMIN_EMAILS: email,
  ADMIN_KEY_HASHES: JSON.stringify({
    [email]: createHash("sha256").update(key).digest("hex"),
  }),
};
let pg, app, base;
const login = (attempt) =>
  fetch(base + "/api/login", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email, key: attempt }),
  });

before(async () => {
  pg = new PGlite();
  await pg.exec(
    await readFile(new URL("../backend/schema.sql", import.meta.url), "utf8"),
  );
  const db = () => ({ query: pg.query.bind(pg) });
  app = createApp({
    origin,
    db,
    getAdmins: () => administrators(env),
    auth: makeAuth(db, () => credentials(env)),
  });
  await new Promise((r) => app.listen(0, "127.0.0.1", r));
  base = "http://127.0.0.1:" + app.address().port;
});
after(async () => {
  await new Promise((r) => app.close(r));
  await pg.close();
});

test("wrong keys are throttled but never lock out a correct key", async () => {
  const statuses = [];
  for (let i = 0; i < 61; i++) statuses.push((await login("wrong")).status);
  assert.ok(statuses.slice(0, 60).every((s) => s === 401));
  assert.equal(statuses[60], 429);

  const limited = await login("wrong");
  assert.equal(limited.headers.get("retry-after"), "60");
  assert.match((await limited.json()).error, /Too many/);

  assert.equal((await login(key)).status, 204);
});

test("responses tell browsers to stay on HTTPS", async () => {
  const response = await fetch(base + "/healthz");
  assert.match(
    response.headers.get("strict-transport-security"),
    /max-age=31536000/,
  );
});

test("health check fails until the database schema is up to date", async () => {
  assert.equal((await fetch(base + "/healthz")).status, 200);
  await pg.query("ALTER TABLE rentkeep.operations DROP COLUMN detail");
  assert.equal((await fetch(base + "/healthz")).status, 503);
});
