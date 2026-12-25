import { test } from "node:test";
import assert from "node:assert/strict";
import { placeSpot, tourSteps } from "../src/onboarding/tour.js";

const phone = { width: 390, height: 844 };
const ids = (options) => tourSteps(options).map((s) => s.id);

test("a new workspace ends the tour at the set-up steps", () => {
  const steps = tourSteps({ isNew: true, showsChecklist: true });
  assert.deepEqual(
    steps.map((s) => s.id),
    ["money", "next", "units", "payments", "reminders", "checklist"],
  );
  assert.equal(steps.at(-1).finish, "Add your first unit");
});

test("the set-up stop is left out when the steps are not on screen", () => {
  assert.equal(ids({ isNew: false, showsChecklist: false }).at(-1), "reminders");
});

test("someone with units is not told to add the first one", () => {
  const steps = tourSteps({ isNew: false, showsChecklist: true });
  assert.ok(steps.every((s) => s.finish !== "Add your first unit"));
});

test("the last stop says so when set-up was finished during the tour", () => {
  const last = tourSteps({ showsChecklist: true, isSetUp: true }).at(-1);
  assert.equal(last.id, "checklist");
  assert.match(last.title, /all set/);
  assert.doesNotMatch(last.body, /Follow these steps/);
});

test("a part that is off the screen is not lit", () => {
  const below = { x: 18, y: 2000, width: 354, height: 200 };
  assert.equal(placeSpot(below, phone), null);
});

test("the reminder stop uses the saved reminder months", () => {
  const { body } = tourSteps({ months: [4, 1] }).find(
    (s) => s.id === "reminders",
  );
  assert.match(body, /4 and 1 months/);
});

test("the light leaves room around the part it points at", () => {
  assert.deepEqual(
    placeSpot({ x: 100, y: 200, width: 120, height: 40 }, phone),
    { x: 92, y: 192, width: 136, height: 56 },
  );
});

test("the light stays inside the screen", () => {
  assert.deepEqual(placeSpot({ x: 0, y: 2, width: 390, height: 60 }, phone), {
    x: 4,
    y: 4,
    width: 382,
    height: 66,
  });
});

test("a part taller than the screen leaves room for the card", () => {
  const spot = placeSpot({ x: 18, y: 80, width: 354, height: 1600 }, phone);
  assert.ok(spot.height <= phone.height * 0.45);
});

test("the card and the menu still fit below the light on a small phone", () => {
  const small = { width: 320, height: 568 };
  const { y, height } = placeSpot(
    { x: 18, y: 57, width: 269, height: 900 },
    small,
  );
  const cardAndMenu = 290 + 71;
  assert.ok(y + height + cardAndMenu <= small.height);
});

test("the light can sit closer to a menu entry", () => {
  const { x, width } = placeSpot(
    { x: 80, y: 700, width: 70, height: 50 },
    phone,
    2,
  );
  assert.deepEqual([x, width], [78, 74]);
});
