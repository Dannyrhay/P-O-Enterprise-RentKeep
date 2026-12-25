// Phone numbers are free text, so a link is offered only for a clear number.
const GHANA = "233";
const SHORTEST = 9;
const LONGEST = 15;

// Returns digits with a country code, or "" when the number is not clear.
function internationalDigits(text) {
  const digits = text.replace(/\D/g, "");
  const isInternational = text.includes("+") || digits.startsWith("00");
  if (!isInternational && /^0\d{9}$/.test(digits))
    return GHANA + digits.slice(1);
  if (!isInternational && !digits.startsWith(GHANA)) return "";
  // "+233 (0)24…" repeats the local zero after the country code.
  const number = digits.replace(/^00/, "").replace(/^2330/, GHANA);
  if (number.startsWith(GHANA)) return /^\d{12}$/.test(number) ? number : "";
  return number.length >= SHORTEST && number.length <= LONGEST ? number : "";
}

/**
 * Uses the first number when several are written in one field.
 * @param {string | undefined} phone
 * @returns {{ call: string, whatsapp: string } | null}
 */
export function contactLinks(phone) {
  const number = internationalDigits((phone ?? "").split(/[/,;]|\bor\b/)[0]);
  return number
    ? { call: `tel:+${number}`, whatsapp: `https://wa.me/${number}` }
    : null;
}
