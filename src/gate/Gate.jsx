import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import BrandMark from "../components/BrandMark";
import Street from "../components/Street";
import { firstOpening, gatePhase } from "./phases.js";
import { GateOpen } from "./open.js";
import "./gate.css";

const SLOW_AFTER_MS = 5000;
// Ends the show even if the browser paused its animations.
const REVEAL_LIMIT_MS = 2500;
const REDUCED_REVEAL_MS = 50;
const ARRIVAL_MS = 2500;
/** Shortest time the lights are shown after signing in, so they never flicker. */
export const OPENING_MS = 1100;

/** The page behind the door rises into place while the door opens. */
function useArrival(isReady) {
  const [isArriving, setIsArriving] = useState(true);
  useEffect(() => {
    if (!isReady) return setIsArriving(true);
    const timer = setTimeout(() => setIsArriving(false), ARRIVAL_MS);
    return () => clearTimeout(timer);
  }, [isReady]);
  return isArriving;
}

function useSlowNotice(phase) {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    if (phase !== "opening") return setIsSlow(false);
    const timer = setTimeout(() => setIsSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [phase]);
  return isSlow;
}

/**
 * The way into RentKeep. One street scene stays on screen while the sign-in
 * card gives way to loading, and then its door opens onto the app.
 * @param {{ isReady?: boolean, isOpening?: boolean, title?: string,
 *   description?: string, message?: string, messageRole?: "alert" | "status",
 *   form?: React.ReactNode, children?: React.ReactNode }} props
 */
export default function Gate({
  isReady = false,
  isOpening = false,
  title,
  description,
  message,
  messageRole = "alert",
  form,
  children,
}) {
  const [isRevealed, setIsRevealed] = useState(false);
  const [isFullShow, setIsFullShow] = useState(false);
  const gate = useRef(null);
  const card = useRef(null);
  const app = useRef(null);
  const wasForm = useRef(false);
  const phase = gatePhase({ isReady, isOpening, isRevealed });
  const isSlow = useSlowNotice(phase);
  const isArriving = useArrival(isReady);

  useEffect(() => {
    if (!isReady) return setIsRevealed(false);
    const isReduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(
      () => setIsRevealed(true),
      isReduced ? REDUCED_REVEAL_MS : REVEAL_LIMIT_MS,
    );
    return () => clearTimeout(timer);
  }, [isReady]);

  useLayoutEffect(() => {
    // Someone who just signed in always gets the door; a refresh does not.
    if (phase === "form") setIsFullShow(true);
    if (phase !== "entering") return;
    if (firstOpening()) setIsFullShow(true);
    const door = gate.current
      .querySelector(".street-door")
      .getBoundingClientRect();
    gate.current.style.setProperty("--door-x", `${door.x + door.width / 2}px`);
    gate.current.style.setProperty("--door-y", `${door.y + door.height / 2}px`);
  }, [phase]);

  const hasCard = Boolean(form) && phase !== "open";
  // On phones the street stands on top of the card, whatever its height.
  useLayoutEffect(() => {
    if (!card.current) return;
    const observer = new ResizeObserver(([entry]) =>
      gate.current?.style.setProperty(
        "--card-height",
        `${entry.target.offsetHeight}px`,
      ),
    );
    observer.observe(card.current);
    return () => observer.disconnect();
  }, [hasCard]);

  // Keyboard focus follows the screen: into the app, or back to the card.
  useEffect(() => {
    if (phase === "form" || phase === "open") {
      const isLost = document.activeElement === document.body;
      if (wasForm.current && isLost)
        (phase === "open" ? app : card).current?.focus({ preventScroll: true });
      wasForm.current = phase === "form";
    }
  }, [phase]);

  // Behind the opening door the page waits for the light to fade.
  const arrival = isFullShow ? "is-arriving behind-door" : "is-arriving";
  return (
    <>
      {isReady && (
        <div
          ref={app}
          className={isArriving ? arrival : undefined}
          tabIndex={-1}
          inert={phase !== "open"}
        >
          <GateOpen value={phase === "open"}>{children}</GateOpen>
        </div>
      )}
      {phase !== "open" && (
        <div
          ref={gate}
          className={`gate ${isFullShow ? "" : "is-quick"}`}
          data-phase={phase}
          inert={phase === "entering"}
          onAnimationEnd={(e) => {
            if (e.animationName === "gate-reveal") setIsRevealed(true);
          }}
        >
          <div className="gate-scene" aria-hidden="true">
            <div className="gate-stars" />
            <div className="gate-moon" />
            <div className="gate-ground" />
            <div className="gate-street">
              <Street />
            </div>
          </div>
          <div className="gate-words">
            <p className="gate-brand">
              <BrandMark size={44} />
              RentKeep
            </p>
            <p className="gate-line">P&O Enterprise rentals, kept together.</p>
          </div>
          {form && (
            <main
              ref={card}
              className="gate-card"
              tabIndex={-1}
              inert={phase !== "form"}
            >
              <h1>{title}</h1>
              <p className="page-description">{description}</p>
              {message && (
                <p className="notice" role={messageRole}>
                  {message}
                </p>
              )}
              {form}
            </main>
          )}
          <p className="gate-status" role="status">
            {phase === "opening" &&
              (isSlow
                ? "Still opening. The first visit of the day can take longer."
                : "Opening your records")}
          </p>
        </div>
      )}
    </>
  );
}
