// Turns a change from the history into a sentence that follows a person's name.
import { unitLabel } from "../domain.js";
import { shortMoney } from "../format.js";

const sentences = {
  room: ({ unit, created }) =>
    `${created ? "added" : "updated"} ${unit ? unitLabel(unit) : "a unit"}`,
  tenancy: ({ tenant }) =>
    tenant ? `added ${tenant.name} as a tenant` : "added a tenant",
  edit: ({ tenant }) => `updated ${tenancyOf(tenant)}`,
  archive: ({ tenant }) => `archived ${tenancyOf(tenant)}`,
  renew: ({ tenant }) => `renewed ${tenancyOf(tenant)}`,
  invoice: ({ invoice }) =>
    invoice ? `created ${invoice.number} for ${invoice.name}` : "created an invoice",
  payment: ({ payment, invoice }) =>
    payment && invoice
      ? `recorded ${shortMoney(payment.amount, invoice.currency)} from ${invoice.name}`
      : "recorded a payment",
  void: ({ invoice }) =>
    invoice ? `voided ${invoice.number} for ${invoice.name}` : "voided an invoice",
  reverse: ({ payment, invoice }) =>
    payment && invoice
      ? `reversed receipt ${payment.receipt} from ${invoice.name}`
      : "reversed a payment",
  settings: () => "changed the reminder settings",
};
const tenancyOf = (tenant) => (tenant ? `${tenant.name}’s tenancy` : "a tenancy");

/**
 * Names come from the current records, so a renamed tenant shows the new name.
 * @returns {string}
 */
export function describeActivity({ action, records }, state) {
  if (!Object.hasOwn(sentences, action)) return "changed the records";
  const find = (collection) => {
    const entry = records.find((r) => r.record === collection);
    return entry && state[collection].find((r) => r.id === entry.id);
  };
  const payment = find("payments");
  const invoice =
    find("invoices") ?? state.invoices.find((i) => i.id === payment?.invoiceId);
  return sentences[action]({
    unit: find("rooms"),
    tenant: find("tenancies"),
    invoice,
    payment,
    created: records.some((r) => r.created),
  });
}
