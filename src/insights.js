// Turns the shared records into the figures and next steps on the Overview.
import { balance, daysLeft, reminder, today, unitLabel } from "./domain.js";

const DUE_SOON_DAYS = 14;
const sum = (items, pick) => items.reduce((total, x) => total + pick(x), 0);
const byDate = (field) => (a, b) => a[field].localeCompare(b[field]);

// Payments that still count, limited to the workspace currency.
function countedPayments({ invoices, payments, settings }) {
  const included = new Set(
    invoices.filter((i) => i.currency === settings.currency).map((i) => i.id),
  );
  return payments.filter((p) => !p.reversedAt && included.has(p.invoiceId));
}

const openInvoices = (state) =>
  state.invoices.filter((i) => balance(i, state.payments) > 0);

/**
 * Amounts are in minor units and cover the workspace currency only.
 * @returns {{ currency: string, owed: number, owedCount: number, overdue: number,
 *   overdueCount: number, collected: number, hasOtherCurrency: boolean }}
 */
export function moneySummary(state, now = today()) {
  const { currency } = state.settings;
  const owed = openInvoices(state).filter((i) => i.currency === currency);
  const overdue = owed.filter((i) => i.due < now);
  const left = (i) => balance(i, state.payments);
  return {
    currency,
    owed: sum(owed, left),
    owedCount: owed.length,
    overdue: sum(overdue, left),
    overdueCount: overdue.length,
    collected: sum(
      countedPayments(state).filter((p) => p.date.startsWith(now.slice(0, 7))),
      (p) => p.amount,
    ),
    hasOtherCurrency: state.invoices.some(
      (i) => !i.voidedAt && i.currency !== currency,
    ),
  };
}

/** @returns {{ month: string, amount: number }[]} oldest first, ending with this month */
export function monthlyIncome(state, now = today(), count = 6) {
  const [year, month] = now.split("-").map(Number);
  const payments = countedPayments(state);
  return Array.from({ length: count }, (_, i) => {
    const key = new Date(Date.UTC(year, month - count + i, 1))
      .toISOString()
      .slice(0, 7);
    return {
      month: key,
      amount: sum(
        payments.filter((p) => p.date.startsWith(key)),
        (p) => p.amount,
      ),
    };
  });
}

/**
 * Most urgent first: overdue invoices, ended tenancies, renewals, invoices due soon.
 * `action` names the form that deals with it and `target` the record it opens.
 */
export function nextActions(state, now = today()) {
  const open = openInvoices(state).toSorted(byDate("due"));
  const renewals = state.tenancies
    .filter((t) => reminder(t, state.settings.months, now))
    .toSorted(byDate("end"));
  const payment = (kind) => (i) => ({
    id: `${kind}-${i.id}`,
    kind,
    action: "payment",
    target: i.id,
    name: i.name,
    place: i.room,
    days: daysLeft(i.due, now),
    amount: balance(i, state.payments),
    currency: i.currency,
  });
  const renew = (kind) => (t) => ({
    id: `${kind}-${t.id}`,
    kind,
    action: "renew",
    target: t.id,
    name: t.name,
    place: unitLabel(state.rooms.find((r) => r.id === t.roomId)),
    days: daysLeft(t.end, now),
  });
  return [
    ...open.filter((i) => i.due < now).map(payment("overdue")),
    ...renewals.filter((t) => t.end < now).map(renew("ended")),
    ...renewals.filter((t) => t.end >= now).map(renew("renewal")),
    ...open
      .filter((i) => i.due >= now && daysLeft(i.due, now) <= DUE_SOON_DAYS)
      .map(payment("due")),
  ];
}

/**
 * @param {{ status: "all" | "unpaid" | "overdue" | "paid", query?: string }} filter
 * @returns {object[]} matching invoices, newest first
 */
export function filterInvoices(state, { status, query = "" }, now = today()) {
  const words = query.trim().toLowerCase();
  const left = (i) => balance(i, state.payments);
  const matches = {
    all: () => true,
    unpaid: (i) => left(i) > 0,
    overdue: (i) => left(i) > 0 && i.due < now,
    paid: (i) => !i.voidedAt && left(i) <= 0,
  };
  return state.invoices
    .filter(matches[status])
    .filter((i) =>
      [i.name, i.room, i.number].join(" ").toLowerCase().includes(words),
    )
    .toReversed()
    .toSorted((a, b) => b.date.localeCompare(a.date));
}
