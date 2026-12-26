import { z } from "zod";
import webpush from "web-push";
import { createHash } from "node:crypto";
import { reminder, shiftMonths, today } from "../src/domain.js";

export function validateSubscription(raw) {
  const sub = z
    .object({
      endpoint: z.url().max(4096),
      keys: z.object({
        auth: z.string().regex(/^[\w-]{22}$/),
        p256dh: z.string().regex(/^[\w-]{87}$/),
      }),
    })
    .parse(raw);
  const url = new URL(sub.endpoint);
  const allowed = [
    "fcm.googleapis.com",
    "updates.push.services.mozilla.com",
    "web.push.apple.com",
    "notify.windows.com",
  ];
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    !allowed.some(
      (host) => url.hostname === host || url.hostname.endsWith("." + host),
    )
  )
    throw Error("Unrecognised push service.");
  return sub;
}
export async function enqueue(db, state, admins, now = today()) {
  for (const tenancy of state.tenancies) {
    if (
      tenancy.archived ||
      tenancy.end < now ||
      !reminder(tenancy, state.settings.months, now)
    )
      continue;
    const window = state.settings.months
      .filter((m) => shiftMonths(tenancy.end, -m) <= now)
      .sort((a, b) => a - b)[0];
    for (const person of admins.filter((a) => a.notify)) {
      const key = createHash("sha256")
        .update(JSON.stringify([tenancy.id, tenancy.end, window, person.id]))
        .digest("hex");
      // A cancelled reminder that applies again (for example after an end date
      // is corrected) becomes pending. Sent and failed reminders are kept.
      await db.query(
        "INSERT INTO rentkeep.deliveries(event_key,recipient,tenancy_id,end_date,window_months) VALUES($1,$2,$3,$4,$5) ON CONFLICT(event_key) DO UPDATE SET status='pending',attempts=0,next_attempt=now() WHERE deliveries.status='superseded'",
        [key, person.email, tenancy.id, tenancy.end, window],
      );
    }
  }
}
export const NO_CHANNEL = "NO_CHANNEL";
const MAX_DEVICES = 10;
const renewalText = {
  title: "RentKeep renewal reminder",
  body: "A tenancy needs review. Open RentKeep for details.",
  email:
    "A tenancy needs review. Sign in to your RentKeep workspace for the details.",
};
const testText = {
  title: "RentKeep test reminder",
  body: "Reminders work here. You will hear from us before a tenancy ends.",
  email:
    "Reminders work at this address. You will hear from us before a tenancy ends.",
  // Kept apart, so a test never replaces a real reminder on the phone.
  tag: "rentkeep-test",
};
export async function deliver(
  db,
  event,
  settings,
  env = process.env,
  push = webpush.sendNotification,
) {
  let attempted = false;
  const { email, ...message } = event.isTest ? testText : renewalText;
  const payload = JSON.stringify(message);
  if (
    settings.push &&
    env.VAPID_PRIVATE_KEY &&
    env.VAPID_PUBLIC_KEY &&
    env.VAPID_SUBJECT
  ) {
    const { rows } = await db.query(
      "SELECT endpoint,subscription FROM rentkeep.devices WHERE account=$1 LIMIT $2",
      [event.recipient, MAX_DEVICES],
    );
    const options = {
      timeout: 7000,
      TTL: 86400,
      topic: event.event_key.slice(0, 32),
      vapidDetails: {
        subject: env.VAPID_SUBJECT,
        publicKey: env.VAPID_PUBLIC_KEY,
        privateKey: env.VAPID_PRIVATE_KEY,
      },
    };
    const results = await Promise.allSettled(
      rows.map(async ({ subscription }) =>
        push(validateSubscription(subscription), payload, options),
      ),
    );
    const gone = rows
      .filter((_, i) => [404, 410].includes(results[i].reason?.statusCode))
      .map((r) => r.endpoint);
    if (gone.length)
      await db.query(
        "DELETE FROM rentkeep.devices WHERE endpoint=ANY($1::text[])",
        [gone],
      );
    // Codes only: the full errors contain each phone's private address.
    for (const { reason } of results.filter((r) => r.status === "rejected"))
      console.error("Push refused:", reason?.statusCode || reason?.code || "-");
    if (results.some((r) => r.status === "fulfilled")) return "push";
    attempted = rows.length > 0;
  }
  if (settings.email && env.RESEND_API_KEY && env.EMAIL_FROM) {
    attempted = true;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": event.event_key,
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [event.recipient],
        subject: message.title,
        text: email,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) return "email";
    console.error("Email refused:", response.status);
  }
  if (!attempted)
    throw Object.assign(Error("No reminder channel is set up."), {
      code: NO_CHANNEL,
    });
  throw Error("No provider accepted the reminder.");
}
// Makes at most one delivery attempt per run. Cancelled reminders and those
// waiting for setup are skipped so they cannot hold up one that can be sent.
export async function dispatch(db, state, admins, sender = deliver) {
  const { rows } = await db.query(
    "SELECT * FROM rentkeep.deliveries WHERE status='pending' AND next_attempt<=now() ORDER BY next_attempt LIMIT 50",
  );
  for (const event of rows) {
    const latest =
      (await db.query("SELECT data FROM rentkeep.workspace WHERE singleton"))
        .rows[0]?.data || state;
    const tenancy = latest.tenancies.find((t) => t.id === event.tenancy_id);
    const date =
      typeof event.end_date === "string"
        ? event.end_date
        : event.end_date.toISOString().slice(0, 10);
    const currentWindow =
      tenancy &&
      latest.settings.months
        .filter((m) => shiftMonths(tenancy.end, -m) <= today())
        .sort((a, b) => a - b)[0];
    if (
      !admins.some((a) => a.notify && a.email === event.recipient) ||
      !tenancy ||
      tenancy.archived ||
      tenancy.end !== date ||
      tenancy.end < today() ||
      currentWindow !== event.window_months
    ) {
      await db.query(
        "UPDATE rentkeep.deliveries SET status='superseded' WHERE event_key=$1",
        [event.event_key],
      );
      continue;
    }
    try {
      const channel = await sender(db, event, latest.settings);
      await db.query(
        "UPDATE rentkeep.deliveries SET status='accepted',channel=$2,accepted_at=now(),attempts=attempts+1 WHERE event_key=$1",
        [event.event_key, channel],
      );
    } catch (e) {
      if (e.code === NO_CHANNEL) {
        // Nothing was tried, so wait for setup without using up attempts.
        await db.query(
          "UPDATE rentkeep.deliveries SET next_attempt=now()+interval '1 hour' WHERE event_key=$1",
          [event.event_key],
        );
        continue;
      }
      await db.query(
        "UPDATE rentkeep.deliveries SET attempts=attempts+1,next_attempt=now()+interval '1 hour',status=CASE WHEN attempts>=23 THEN 'failed' ELSE 'pending' END WHERE event_key=$1",
        [event.event_key],
      );
    }
    return;
  }
}
