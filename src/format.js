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
