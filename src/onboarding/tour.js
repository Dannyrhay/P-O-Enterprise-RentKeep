// The stops of the guided tour, and where its light falls on the screen.

const SPOT_PADDING = 8;
const SCREEN_MARGIN = 4;
// A part taller than these allow is lit from its top, so the card still fits.
const MAX_SPOT_SHARE = 0.45;
const CARD_AND_MENU_HEIGHT = 415;
const MIN_SPOT_HEIGHT = 60;

/**
 * `target` matches a `data-tour` attribute and `page` a menu entry.
 * @param {{ isNew?: boolean, showsChecklist?: boolean,
 *   isSetUp?: boolean, months?: number[] }} options
 */
export function tourSteps({
  isNew = false,
  showsChecklist = false,
  isSetUp = false,
  months = [6, 3],
} = {}) {
  const steps = [
    {
      id: "money",
      page: "overview",
      target: "money",
      title: "This is your money at a glance",
      body: "What is overdue, what is still owed, and how many units are rented. Tap a box to see what is behind the number.",
    },
    {
      id: "next",
      page: "overview",
      target: "next",
      title: "This is your to-do list",
      body: "Late rent and tenancies about to end show up here by themselves, each with a button to deal with it.",
    },
    {
      id: "units",
      page: "rooms",
      target: "add-unit",
      title: "This is where you add a unit",
      body: "Each room, apartment or shop gets a card on this page. It shows who rents it, with buttons to call or message them.",
    },
    {
      id: "payments",
      page: "payments",
      target: "create-invoice",
      title: "This is how you ask for rent",
      body: "Create an invoice here. When the money reaches your account, record it and RentKeep makes the receipt.",
    },
    {
      id: "reminders",
      page: "reminders",
      target: "renewals",
      title: "This warns you before a tenancy ends",
      body: `Tenants show here ${months.join(" and ")} months before their tenancy ends. Only administrators see this. Tenants are never messaged.`,
    },
  ];
  if (!showsChecklist) return steps;
  // Someone else can finish the set-up while this tour is open.
  if (isSetUp)
    return [
      ...steps,
      {
        id: "checklist",
        page: "overview",
        target: "checklist",
        title: "You are all set",
        body: "Everything is set up. The question mark at the top of the page starts this tour again.",
      },
    ];
  return [
    ...steps,
    {
      id: "checklist",
      page: "overview",
      target: "checklist",
      title: isNew ? "Now it is your turn" : "Pick up where you stopped",
      body: "Follow these steps from top to bottom. Each one is ticked off when it is done.",
      ...(isNew && { finish: "Add your first unit" }),
    },
  ];
}

const maxSpotHeight = (screenHeight) =>
  Math.max(
    MIN_SPOT_HEIGHT,
    Math.min(
      Math.floor(screenHeight * MAX_SPOT_SHARE),
      screenHeight - CARD_AND_MENU_HEIGHT,
    ),
  );

/**
 * The lit area for an element: padded, inside the screen, never too tall.
 * @returns {{ x: number, y: number, width: number, height: number } | null}
 *   null when the element is off the screen
 */
export function placeSpot(rect, screen, padding = SPOT_PADDING) {
  const x = Math.max(SCREEN_MARGIN, rect.x - padding);
  const y = Math.max(SCREEN_MARGIN, rect.y - padding);
  const right = Math.min(
    screen.width - SCREEN_MARGIN,
    rect.x + rect.width + padding,
  );
  const bottom = Math.min(
    screen.height - SCREEN_MARGIN,
    rect.y + rect.height + padding,
  );
  if (right <= x || bottom <= y) return null;
  return {
    x,
    y,
    width: right - x,
    height: Math.min(bottom - y, maxSpotHeight(screen.height)),
  };
}
