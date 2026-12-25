import { randomBytes } from "node:crypto";
import { deliver, NO_CHANNEL } from "./notifications.js";

const COOLDOWN_MS = 30_000;
const problem = (status, message) => Object.assign(Error(message), { status });

/**
 * Sends one test to the person asking for it, over the same route as a real
 * reminder. Nothing is written to the reminder history.
 */
export function makeTestReminder({ send = deliver, clock = Date.now } = {}) {
  // At most one entry per administrator.
  const lastSent = new Map();
  return async function sendTestReminder(db, actor) {
    const last = lastSent.get(actor.id);
    if (last !== undefined && clock() - last < COOLDOWN_MS)
      throw problem(429, "A test was just sent. Try again in half a minute.");
    lastSent.set(actor.id, clock());
    const { rows } = await db.query(
      "SELECT data FROM rentkeep.workspace WHERE singleton",
    );
    const event = {
      event_key: randomBytes(32).toString("hex"),
      recipient: actor.email,
      isTest: true,
    };
    try {
      return await send(db, event, rows[0].data.settings);
    } catch (e) {
      if (e.code === NO_CHANNEL) {
        lastSent.delete(actor.id);
        throw problem(
          422,
          "Nothing was sent. Check that phone or email reminders are switched on and saved. For your phone, enable reminders on it first.",
        );
      }
      console.error("Test reminder failed:", e.code || e.message);
      throw problem(
        502,
        "The test could not be delivered. Try again in a minute. If it keeps failing, the reminder settings on the server need checking.",
      );
    }
  };
}
export const sendTestReminder = makeTestReminder();
