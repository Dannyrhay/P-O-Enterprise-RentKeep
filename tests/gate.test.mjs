import { test } from "node:test";
import assert from "node:assert/strict";
import { firstOpening, gatePhase } from "../src/gate/phases.js";
import { AVATAR_TONES, avatarTone } from "../src/format.js";

test("signing in goes from the form, to opening, to the door, to the app", () => {
  assert.equal(gatePhase({}), "form");
  assert.equal(gatePhase({ isOpening: true }), "opening");
  assert.equal(gatePhase({ isOpening: true, isReady: true }), "entering");
  assert.equal(gatePhase({ isReady: true, isRevealed: true }), "open");
});

test("a failed opening and a sign-out both return to the form", () => {
  assert.equal(gatePhase({ isOpening: false, isReady: false }), "form");
  assert.equal(gatePhase({ isReady: false, isRevealed: true }), "form");
});

test("the full opening plays once per visit, not on every refresh", () => {
  const saved = new Map();
  const storage = {
    getItem: (k) => saved.get(k) ?? null,
    setItem: (k, v) => saved.set(k, v),
  };
  assert.equal(firstOpening(storage), true);
  assert.equal(firstOpening(storage), false);
});

test("blocked storage never stops the app from opening", () => {
  const blocked = {
    getItem: () => {
      throw Error("blocked");
    },
  };
  assert.equal(firstOpening(blocked), false);
});

test("a person keeps the same colour and people differ", () => {
  assert.equal(avatarTone("Alex Morgan"), avatarTone("Alex Morgan"));
  const names = ["Alex Morgan", "Jamie Ellis", "Taylor Reed", "Robin Lane"];
  const tones = names.map(avatarTone);
  assert.ok(new Set(tones).size > 1);
  assert.ok(tones.every((t) => t >= 0 && t < AVATAR_TONES));
});
