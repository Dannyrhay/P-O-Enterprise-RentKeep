import { test } from "node:test";
import assert from "node:assert/strict";
import { contactLinks } from "../src/contact.js";

const ghana = {
  call: "tel:+233241234567",
  whatsapp: "https://wa.me/233241234567",
};

test("Ghana numbers work however they were typed", () => {
  for (const phone of [
    "0241234567",
    "024 123 4567",
    "(024) 123-4567",
    "+233 24 123 4567",
    "+233 (0)24 123 4567",
    "233241234567",
    "00233241234567",
    "024.123.4567 / 020 765 4321",
    "MTN: 0241234567",
  ])
    assert.deepEqual(contactLinks(phone), ghana, phone);
});

test("an international number keeps its own country code", () => {
  assert.equal(contactLinks("+44 7700 900123").call, "tel:+447700900123");
});

test("text that is not a phone number gives no links", () => {
  for (const phone of [
    "",
    undefined,
    "Demo contact — not callable",
    "12345",
    "24123456789012345678",
    "7700900123",
  ])
    assert.equal(contactLinks(phone), null, String(phone));
});
