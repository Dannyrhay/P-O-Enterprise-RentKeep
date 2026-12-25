// Decides what happens to an open form when another administrator saved first.
import { balance, canVoid, termEnd, unitLabel } from "./domain.js";

const NOT_SAVED = "Your change was not saved.";
const labels = {
  roomId: "rental unit",
  name: "name",
  email: "email",
  phone: "phone",
  start: "start date",
  end: "end date",
  term: "term",
  rent: "rent",
  frequency: "rent period",
  location: "location",
  kind: "rental type",
  note: "notes",
};
const byId = (records, id) => records.find((r) => r.id === id);
const activeTenancy = (state, id) => {
  const tenancy = byId(state.tenancies, id);
  return tenancy && !tenancy.archived ? tenancy : null;
};

/** The text a form shows for a saved record, keyed by field name. */
export function formValues(type, state, id) {
  if (type === "room") {
    const unit = byId(state.rooms, id);
    return {
      location: unit?.location || "",
      kind: unit?.kind || "Room",
      name: unit?.name || "",
      note: unit?.note || "",
    };
  }
  const t = byId(state.tenancies, id);
  return {
    roomId: t.roomId,
    name: t.name,
    email: t.email || "",
    phone: t.phone || "",
    start: t.start,
    end: t.end,
    term: String(t.term),
    rent: String(t.rent / 100),
    frequency: t.frequency,
  };
}

const same = (field, a, b) =>
  field === "rent"
    ? Math.round(Number(a) * 100) === Math.round(Number(b) * 100)
    : String(a).trim() === String(b).trim();

// Typed changes win; untouched fields take the other administrator's value.
function combine(original, latest, typed) {
  const fields = Object.keys(original);
  const theirs = fields.filter((f) => !same(f, original[f], latest[f]));
  const mine = fields.filter((f) => !same(f, original[f], typed[f]));
  return {
    draft: Object.fromEntries(
      fields.map((f) => [f, mine.includes(f) ? typed[f] : latest[f]]),
    ),
    changed: theirs.length > 0,
    clashes: theirs.filter(
      (f) => mine.includes(f) && !same(f, latest[f], typed[f]),
    ),
  };
}

// A start from one person and a term from the other need a new end date.
function combineTenancy(original, latest, typed) {
  const merged = combine(original, latest, typed);
  const { draft, clashes } = merged;
  const samePeriod = (other) =>
    same("start", draft.start, other.start) &&
    same("term", draft.term, other.term);
  if (samePeriod(typed) || samePeriod(latest)) return merged;
  return {
    ...merged,
    draft: { ...draft, end: termEnd(draft.start, Number(draft.term)) },
    clashes: clashes.filter((f) => f !== "end"),
    recalculated: true,
  };
}

function closedReason(after, { type, id, data }) {
  if (["edit", "archive", "renew"].includes(type) && !activeTenancy(after, id))
    return "Another administrator archived or renewed this tenancy.";
  if (type === "invoice" && !activeTenancy(after, data.tenancyId))
    return "Another administrator archived or renewed this tenancy.";
  if (
    type === "payment" &&
    !(balance(byId(after.invoices, id), after.payments) > 0)
  )
    return "Another administrator already settled or voided this invoice.";
  if (type === "void" && !canVoid(byId(after.invoices, id), after.payments))
    return "Another administrator already voided or recorded a payment on this invoice.";
  if (type === "reverse" && byId(after.payments, id)?.reversedAt)
    return "Another administrator already reversed this payment.";
  return "";
}

function mergedForm(before, after, { type, id, data }) {
  if (type !== "edit" && !(type === "room" && id))
    return { draft: data, notes: [] };
  const latest = formValues(type, after, id);
  const merge = type === "edit" ? combineTenancy : combine;
  const { draft, changed, clashes, recalculated } = merge(
    formValues(type, before, id),
    latest,
    data,
  );
  const shown = (f) =>
    f === "roomId" ? unitLabel(byId(after.rooms, latest[f])) : latest[f];
  return {
    draft,
    notes: [
      changed &&
        "Another administrator also changed this record. Their changes are shown together with yours.",
      clashes.length > 0 &&
        `They saved a different value for: ${clashes
          .map((f) => `${labels[f]} (${shown(f) || "blank"})`)
          .join(", ")}. Yours is kept in the form.`,
      recalculated &&
        "The end date was recalculated from the combined start date and term.",
    ].filter(Boolean),
  };
}

function changedAmount(before, after, { type, id, data }) {
  if (type === "payment")
    return (
      balance(byId(before.invoices, id), before.payments) !==
      balance(byId(after.invoices, id), after.payments)
    );
  if (type === "invoice")
    return (
      byId(before.tenancies, data.tenancyId)?.rent !==
      byId(after.tenancies, data.tenancyId)?.rent
    );
  return false;
}

/**
 * @param {object} before workspace the form was opened with
 * @param {object} after workspace as it is now
 * @param {{ type: string, id?: string | null, data: object }} action rejected change
 * @returns {{ open: boolean, message: string, draft?: object }} draft holds the
 *   values a unit or tenancy form should show next; other forms keep their own
 */
export function resolveConflict(before, after, action) {
  if (action.type === "settings")
    return {
      open: true,
      message:
        JSON.stringify(before.settings) === JSON.stringify(after.settings)
          ? "Another administrator saved a different change first. Save again to keep your settings."
          : `Another administrator changed the settings. The latest settings are shown. ${NOT_SAVED}`,
    };
  const reason = closedReason(after, action);
  if (reason) return { open: false, message: `${reason} ${NOT_SAVED}` };

  const { draft, notes } = mergedForm(before, after, action);
  const taken =
    ["tenancy", "edit"].includes(action.type) &&
    after.tenancies.some(
      (t) =>
        !t.archived &&
        t.roomId === draft.roomId &&
        (action.type === "tenancy" || t.id !== action.id),
    );
  const messages = [
    ...notes,
    taken && "The rental unit you chose was just taken. Choose another one.",
    changedAmount(before, after, action) &&
      "Another administrator changed what is owed here. Check the amount.",
    action.type === "renew" &&
      JSON.stringify(byId(before.tenancies, action.id)) !==
        JSON.stringify(byId(after.tenancies, action.id)) &&
      "Another administrator changed this tenancy. Check its details and the new start date.",
  ].filter(Boolean);
  if (!messages.length)
    messages.push("Another administrator saved a different change first.");
  return {
    open: true,
    draft: ["room", "tenancy", "edit"].includes(action.type)
      ? draft
      : undefined,
    message: [...messages, "Check the form and save again."].join(" "),
  };
}
