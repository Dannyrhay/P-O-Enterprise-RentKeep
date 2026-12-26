import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Popover } from "radix-ui";
import { Button } from "@/components/ui/button";
import { placeSpot, tourSteps } from "./tour.js";
import "./tour.css";

const TOP_SPACE_SHARE = 0.1;
const MENU_PADDING = 2;
// Below this, such as a phone on its side, the card sits in the corner.
const SHORT_SCREEN = 440;
// Keeps the card off the menu at the bottom of a phone screen.
const CARD_MARGIN = { top: 12, right: 12, left: 12, bottom: 88 };

const screenSize = () => ({
  width: document.documentElement.clientWidth,
  height: window.innerHeight,
});

// The menu exists twice, for wide screens and for phones; only one is shown.
const findShown = (selector) =>
  [...document.querySelectorAll(selector)].find(
    (el) => el.getClientRects().length,
  );

function measure({ target, page }) {
  const spot = (selector, padding) => {
    const element = findShown(selector);
    return element
      ? placeSpot(element.getBoundingClientRect(), screenSize(), padding)
      : null;
  };
  return {
    part: spot(`[data-tour="${target}"]`),
    menu: spot(`[data-tour-menu="${page}"]`, MENU_PADDING),
  };
}

function scrollToPart(target) {
  const element = findShown(`[data-tour="${target}"]`);
  if (!element) return;
  const top = window.scrollY + element.getBoundingClientRect().top;
  window.scrollTo(0, top - window.innerHeight * TOP_SPACE_SHARE);
}

function useSpots({ target, page }) {
  const [spots, setSpots] = useState({ part: null, menu: null });
  useLayoutEffect(() => {
    const update = () => setSpots(measure({ target, page }));
    // People cannot scroll during the tour, so turning the phone has to.
    const handleResize = () => {
      scrollToPart(target);
      update();
    };
    handleResize();
    // Lists that finish loading can still move the lit part.
    const observer = new ResizeObserver(update);
    observer.observe(document.body);
    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", update, { passive: true });
    // A page that just opened is still rising into place.
    document.addEventListener("animationend", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", update);
      document.removeEventListener("animationend", update);
    };
  }, [target, page]);
  return spots;
}

function Spotlight({ part, menu }) {
  const lit = [
    part && { id: "part", className: "tour-ring", radius: 14, ...part },
    menu && { id: "menu", className: "tour-ring is-menu", radius: 12, ...menu },
  ].filter(Boolean);
  const box = ({ x, y, width, height, radius }) => ({
    x,
    y,
    width,
    height,
    rx: radius,
  });
  return createPortal(
    <svg className="tour-shade" aria-hidden="true">
      <mask id="tour-lights">
        <rect width="100%" height="100%" fill="#fff" />
        {lit.map((l) => (
          <rect key={l.id} {...box(l)} fill="#000" />
        ))}
      </mask>
      <rect
        className="tour-dim"
        width="100%"
        height="100%"
        mask="url(#tour-lights)"
      />
      {lit.map((l) => (
        <rect key={l.id} className={l.className} {...box(l)} />
      ))}
    </svg>,
    document.body,
  );
}

function anchorFor(part) {
  const { width, height } = screenSize();
  const corner = { x: width, y: 0, width: 0, height: 0 };
  const middle = { x: width / 2, y: height / 3, width: 0, height: 0 };
  const at = height < SHORT_SCREEN ? corner : (part ?? middle);
  return {
    getBoundingClientRect: () => new DOMRect(at.x, at.y, at.width, at.height),
  };
}

/**
 * Walks through the real pages and points at one part at a time.
 * @param {{ options: Parameters<typeof tourSteps>[0],
 *   onNavigate: (page: string) => void,
 *   onEnd: (finishedStep?: string) => void }} props
 */
export default function GuidedTour({ options, onNavigate, onEnd }) {
  // The number of stops is fixed at the start; a refresh of shared records can
  // still change what the last one says.
  const [showsChecklist] = useState(options.showsChecklist);
  const steps = tourSteps({
    ...options,
    showsChecklist,
    isSetUp: showsChecklist && !options.showsChecklist,
  });
  const [index, setIndex] = useState(0);
  const nextButton = useRef(null);
  const step = steps[index];
  const isLast = index === steps.length - 1;
  const { part, menu } = useSpots(step);
  const anchor = useMemo(() => ({ current: anchorFor(part) }), [part]);
  const pointsAtPart = part && window.innerHeight >= SHORT_SCREEN;

  function go(to) {
    if (to < 0) return;
    if (to >= steps.length) return onEnd(step.id);
    if (steps[to].page !== step.page) onNavigate(steps[to].page);
    setIndex(to);
    // Back disappears on the first stop and would take the focus with it.
    if (to === 0) nextButton.current?.focus();
  }
  function handleKeys(e) {
    if (e.key === "ArrowLeft") go(index - 1);
    // The last step can open a form, so only its button may finish the tour.
    if (e.key === "ArrowRight" && !isLast) go(index + 1);
  }

  return (
    <>
      <Spotlight part={part} menu={menu} />
      <Popover.Root open modal onOpenChange={(open) => !open && onEnd()}>
        <Popover.Anchor virtualRef={anchor} />
        <Popover.Portal>
          <Popover.Content
            className="tour-card"
            side="bottom"
            sideOffset={8}
            arrowPadding={22}
            collisionPadding={CARD_MARGIN}
            aria-labelledby="tour-title"
            aria-describedby="tour-body"
            onKeyDown={handleKeys}
            onInteractOutside={(e) => e.preventDefault()}
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              nextButton.current?.focus();
            }}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              // A form that opened at the end of the tour keeps the focus.
              if (!document.querySelector('[role="dialog"]'))
                document.querySelector("[data-tour-start]")?.focus();
            }}
          >
            <div className="tour-scroll">
              <div className="tour-head">
                <span className="tour-count">
                  {index + 1} of {steps.length}
                </span>
                {!isLast && (
                  <button
                    type="button"
                    className="tour-skip"
                    onClick={() => onEnd()}
                  >
                    Skip tour
                  </button>
                )}
              </div>
              <div aria-live="polite">
                <div className="tour-words" key={step.id}>
                  <h2 id="tour-title" className="tour-title">{step.title}</h2>
                  <p id="tour-body" className="tour-body">{step.body}</p>
                </div>
              </div>
              <div className="tour-foot">
                <div className="tour-dots" aria-hidden="true">
                  {steps.map((s) => (
                    <span
                      key={s.id}
                      className={s === step ? "is-here" : undefined}
                    />
                  ))}
                </div>
                <div className="tour-buttons">
                  {index > 0 && (
                    <Button variant="ghost" onClick={() => go(index - 1)}>
                      Back
                    </Button>
                  )}
                  <Button ref={nextButton} onClick={() => go(index + 1)}>
                    {isLast ? step.finish || "Done" : "Next"}
                  </Button>
                </div>
              </div>
            </div>
            {pointsAtPart && (
              <Popover.Arrow className="tour-arrow" width={22} height={11} />
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </>
  );
}
