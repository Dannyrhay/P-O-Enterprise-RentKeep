// Describes what a saved change altered, for the change history.
const collections = ["rooms", "tenancies", "invoices", "payments"];

const pick = (record, fields) =>
  Object.fromEntries(
    fields.filter((f) => Object.hasOwn(record, f)).map((f) => [f, record[f]]),
  );

function difference(record, id, before, after) {
  if (!before) return { record, id, before: null, after };
  const fields = [
    ...new Set([...Object.keys(before), ...Object.keys(after)]),
  ].filter((f) => JSON.stringify(before[f]) !== JSON.stringify(after[f]));
  return (
    fields.length > 0 && {
      record,
      id,
      before: pick(before, fields),
      after: pick(after, fields),
    }
  );
}

/**
 * Lists new records in full and changed records by their changed fields.
 * Administrator details come from configuration, so they are left out.
 * @returns {{ record: string, id: string | null, before: object | null, after: object }[]}
 */
export function describeChanges(before, after) {
  const records = collections.flatMap((name) => {
    const previous = new Map(before[name].map((r) => [r.id, r]));
    return after[name].map((r) =>
      difference(name, r.id, previous.get(r.id), r),
    );
  });
  const settings = difference(
    "settings",
    null,
    { ...before.settings, admins: undefined },
    { ...after.settings, admins: undefined },
  );
  return [...records, settings].filter(Boolean);
}
