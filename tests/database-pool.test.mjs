import { test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";
import * as runtime from "../backend/runtime.js";
import { handleApi } from "../netlify/functions/api.mjs";

const message = (type, body) => {
  const head = Buffer.alloc(5);
  head.write(type);
  head.writeInt32BE(body.length + 4, 1);
  return Buffer.concat([head, body]);
};
const ready = message("Z", Buffer.from("I"));

// Speaks just enough of the PostgreSQL protocol to log in and answer a query.
async function fakePostgres() {
  const sockets = new Set();
  const server = net.createServer((socket) => {
    let started = false;
    sockets.add(socket);
    socket.on("error", () => {});
    socket.on("data", () => {
      const reply = started
        ? message("C", Buffer.from("SELECT 0\0"))
        : message("R", Buffer.alloc(4));
      started = true;
      socket.write(Buffer.concat([reply, ready]));
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    port: server.address().port,
    drop: () => sockets.forEach((s) => s.destroy()),
    close: () => server.close(),
  };
}

for (const held of [false, true])
  test(`a database restart does not crash the app while a connection is ${held ? "in use" : "idle"}`, async (t) => {
    t.mock.method(console, "error", () => {});
    const server = await fakePostgres();
    const pool = runtime.surviveDisconnects(
      new pg.Pool({
        host: "127.0.0.1",
        port: server.port,
        user: "u",
        database: "d",
        ssl: false,
      }),
    );
    try {
      const client = await pool.connect();
      await client.query("select");
      if (!held) client.release();
      server.drop();
      await delay(200);
      if (held) client.release();
      assert.ok(console.error.mock.callCount() > 0, "the loss is logged");
      await pool.query("select");
    } finally {
      await pool.end();
      server.close();
    }
  });

test("the application pool has disconnect handling installed", async (t) => {
  t.mock.method(console, "error", () => {});
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://u:p@db.invalid/d";
  try {
    const pool = runtime.database();
    assert.doesNotThrow(() => pool.emit("error", Error("connection lost")));
    await pool.end();
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  }
});

test("a connection lost during a save reports the service as unavailable", async (t) => {
  t.mock.method(console, "error", () => {});
  const server = await fakePostgres();
  const pool = runtime.surviveDisconnects(
    new pg.Pool({
      host: "127.0.0.1",
      port: server.port,
      user: "u",
      database: "d",
      ssl: false,
    }),
  );
  try {
    const response = await handleApi(
      new Request("https://rentkeep.invalid/api/commands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: crypto.randomUUID(),
          revision: 0,
          action: { type: "room", data: { name: "A", note: "" } },
        }),
      }),
      {
        getAdmins: () => [],
        verify: async () => ({ id: "a@example.com", name: "A" }),
        getDatabase: () => ({
          connect: async () => {
            const client = await pool.connect();
            server.drop();
            await delay(100);
            return client;
          },
        }),
      },
    );
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /unavailable/);
  } finally {
    await pool.end();
    server.close();
  }
});
