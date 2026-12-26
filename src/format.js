// How dates, money and names are written across the app. Amounts are minor units.
export const date = (d) =>
  new Date(d + "T12:00:00Z").toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    timeZone: "Africa/Accra",
    year: "numeric",
  });

const amount = (n, digits) =>
  (n / 100).toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

export const money = (n, currency = "units") => `${amount(n, 2)} ${currency}`;

/** For headline figures: leaves out ".00" but never hides real pesewas. */
export const shortMoney = (n, currency) =>
  `${amount(n, n % 100 ? 2 : 0)} ${currency}`;

/** @param {string} month as YYYY-MM */
export const monthName = (month, length = "short") =>
  new Date(month + "-15T12:00:00Z").toLocaleDateString(undefined, {
    month: length,
    timeZone: "UTC",
    ...(length === "long" && { year: "numeric" }),
  });

export const initials = (name) =>
  name
    .split(" ")
    .map((x) => x[0])
    .slice(0, 2)
    .join("");

export const AVATAR_TONES = 5;
/** The same person always gets the same colour. */
export const avatarTone = (name) =>
  [...name].reduce((sum, letter) => sum + letter.codePointAt(0), 0) %
  AVATAR_TONES;

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Relative for a week, then the date. @param {string} at ISO timestamp */
export function timeAgo(at, now = Date.now()) {
  const seconds = Math.max(0, (now - Date.parse(at)) / 1000);
  const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (seconds < MINUTE) return "just now";
  if (seconds < HOUR)
    return relative.format(-Math.floor(seconds / MINUTE), "minute");
  if (seconds < DAY) return relative.format(-Math.floor(seconds / HOUR), "hour");
  if (seconds < 7 * DAY)
    return relative.format(-Math.floor(seconds / DAY), "day");
  return date(at.slice(0, 10));
}
