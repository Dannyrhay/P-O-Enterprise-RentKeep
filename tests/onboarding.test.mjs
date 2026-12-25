import { test } from "node:test";
import assert from "node:assert/strict";
import {
  greeting,
  readPreferences,
  savePreferences,
  setupSteps,
} from "../src/onboarding/setup.js";

const empty = { rooms: [], tenancies: [], invoices: [], payments: [] };
const memory = () => {
  const saved = new Map();
  return {
    getItem: (k) => saved.get(k) ?? null,
    setItem: (k, v) => saved.set(k, v),
  };
};
const done = (steps) => steps.filter((s) => s.done).map((s) => s.id);

test("a new workspace starts with every step open", () => {
  const steps = setupSteps(empty, {});
  assert.deepEqual(
    steps.map((s) => s.id),
    ["unit", "tenant", "invoice", "payment", "reminders"],
  );
  assert.deepEqual(done(steps), []);
});

test("steps complete from the shared records, not from clicks", () => {
  const state = {
    rooms: [{ id: "r" }],
    tenancies: [{ id: "t", archived: true }],
    invoices: [{ id: "i", voidedAt: "2026-12-01" }],
    payments: [{ id: "p", reversedAt: "2026-12-01" }],
  };
  assert.deepEqual(done(setupSteps(state, {})), ["unit", "tenant"]);
  assert.deepEqual(
    done(
      setupSteps(
        { ...state, invoices: [{ id: "i" }], payments: [{ id: "p" }] },
        { timesChecked: true },
      ),
    ),
    ["unit", "tenant", "invoice", "payment", "reminders"],
  );
});

test("checking the reminder times does not count as enabling this device", () => {
  const reminders = (preferences, canEnableDevice) =>
    setupSteps(empty, preferences, canEnableDevice).at(-1).done;
  assert.equal(reminders({ timesChecked: true }, true), false);
  assert.equal(reminders({ deviceEnabled: true }, true), true);
});

test("preferences are kept separately for each administrator", () => {
  const storage = memory();
  savePreferences("Mum", { welcomed: true, name: "Ama" }, storage);
  assert.deepEqual(readPreferences("Mum", storage), {
    welcomed: true,
    name: "Ama",
  });
  assert.deepEqual(readPreferences("Sibling 1", storage), {});
});

test("damaged or blocked storage falls back to defaults", () => {
  const damaged = { getItem: () => "{nope", setItem: () => {} };
  const odd = { getItem: () => "null", setItem: () => {} };
  const blocked = {
    getItem: () => {
      throw Error("blocked");
    },
    setItem: () => {
      throw Error("blocked");
    },
  };
  assert.deepEqual(readPreferences("Mum", damaged), {});
  assert.deepEqual(readPreferences("Mum", odd), {});
  assert.deepEqual(readPreferences("Mum", blocked), {});
  assert.equal(savePreferences("Mum", {}, blocked), false);
});

test("greeting follows the time of day and uses the name only when given", () => {
  assert.equal(greeting(8, "Ama"), "Good morning, Ama");
  assert.equal(greeting(12, " "), "Good afternoon");
  assert.equal(greeting(18), "Good evening");
  assert.equal(greeting(2), "Good evening");
});
