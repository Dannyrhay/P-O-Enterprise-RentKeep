import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Empty, Surface } from "../components/workspace";
import { timeAgo } from "../format.js";
import { describeActivity } from "./describe.js";
import "./activity.css";

const SHOWN_FIRST = 5;

/** @param {{ api: (path: string) => Promise<object>, state: object, person: string }} props */
export default function RecentActivity({ api, state, person }) {
  const [entries, setEntries] = useState(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [isExpanded, setIsExpanded] = useState(false);
  // The records are replaced after every save and refresh, so the list follows.
  useEffect(() => {
    let active = true;
    api("activity")
      .then((result) => {
        if (!active) return;
        setEntries(result.entries);
        setHasFailed(false);
      })
      .catch(() => active && setHasFailed(true));
    return () => {
      active = false;
    };
  }, [api, state, attempt]);
  const shown = isExpanded ? entries : entries?.slice(0, SHOWN_FIRST);
  return (
    <Surface title="Recent changes">
      {hasFailed && (
        <p className="activity-note" role="status">
          Recent changes could not be loaded.
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Try again
          </Button>
        </p>
      )}
      {!entries && !hasFailed && (
        <p className="activity-note">Loading recent changes…</p>
      )}
      {entries?.length === 0 && (
        <Empty title="No changes yet">
          You will see who added or changed a record here.
        </Empty>
      )}
      {entries?.length > 0 && (
        <ul className="activity-list">
          {shown.map((entry) => (
            <li key={entry.id}>
              <p>
                <strong>{entry.who === person ? "You" : entry.who}</strong>{" "}
                {describeActivity(entry, state)}
              </p>
              <time className="quiet" dateTime={entry.at}>
                {timeAgo(entry.at)}
              </time>
            </li>
          ))}
        </ul>
      )}
      {entries?.length > SHOWN_FIRST && (
        <div className="next-more">
          <button type="button" onClick={() => setIsExpanded((open) => !open)}>
            {isExpanded ? "Show fewer" : "Show more changes"}
          </button>
        </div>
      )}
    </Surface>
  );
}
