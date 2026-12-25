// What a new administrator still has to set up, and what this device remembers.

/**
 * Record steps complete from the shared records, so they agree for every
 * administrator. Only the reminder step belongs to one person and device.
 */
export function setupSteps(state, preferences, canEnableDevice = false) {
  return [
    {
      id: "unit",
      title: "Add your first unit",
      detail: "A room, apartment or shop that you rent out.",
      action: "Add unit",
      done: state.rooms.length > 0,
    },
    {
      id: "tenant",
      title: "Add the tenant",
      detail: "Their contact details, rent and dates.",
      action: "Add tenant",
      done: state.tenancies.length > 0,
    },
    {
      id: "invoice",
      title: "Create an invoice",
      detail: "Shows what the tenant owes and when it is due.",
      action: "Create invoice",
      done: state.invoices.some((i) => !i.voidedAt),
    },
    {
      id: "payment",
      title: "Record a payment",
      detail: "Do this once the money has reached your account.",
      action: "Record payment",
      done: state.payments.some((p) => !p.reversedAt),
    },
    {
      id: "reminders",
      title: canEnableDevice
        ? "Turn on reminders on this device"
        : "Check your reminder times",
      detail: canEnableDevice
        ? "Get a notification before a tenancy ends."
        : "Choose how many months before a tenancy ends you want to know.",
      action: "Open reminder settings",
      done: !!(canEnableDevice
        ? preferences.deviceEnabled
        : preferences.timesChecked),
    },
  ];
}

const key = (person) => `rentkeep-guide-${person}`;
const deviceStorage = () => globalThis.localStorage;

/** @returns {{ welcomed?: boolean, name?: string, timesChecked?: boolean,
 *   deviceEnabled?: boolean, hidden?: boolean }} */
export function readPreferences(person, storage) {
  try {
    const saved = JSON.parse(
      (storage ?? deviceStorage()).getItem(key(person)),
    );
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    // Unreadable or blocked storage only means the guide is shown again.
    return {};
  }
}

/** @returns {boolean} false when this device cannot remember the choice */
export function savePreferences(person, preferences, storage) {
  try {
    (storage ?? deviceStorage()).setItem(
      key(person),
      JSON.stringify(preferences),
    );
    return true;
  } catch {
    return false;
  }
}

export function greeting(hour, name = "") {
  const part =
    hour >= 5 && hour < 12
      ? "morning"
      : hour >= 12 && hour < 17
        ? "afternoon"
        : "evening";
  return ["Good " + part, name.trim()].filter(Boolean).join(", ");
}
