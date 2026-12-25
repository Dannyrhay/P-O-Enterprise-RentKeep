// Which part of the way in is on screen: form, opening, entering or open.

export function gatePhase({ isReady, isOpening, isRevealed }) {
  if (isReady) return isRevealed ? "open" : "entering";
  return isOpening ? "opening" : "form";
}

const KEY = "rentkeep-opened";

/** True once per browser session, so a refresh is not slowed by the show. */
export function firstOpening(storage) {
  try {
    const store = storage ?? globalThis.sessionStorage;
    if (store.getItem(KEY)) return false;
    store.setItem(KEY, "1");
    return true;
  } catch {
    // Without storage every refresh would look like the first visit.
    return false;
  }
}
