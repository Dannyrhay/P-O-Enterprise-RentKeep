import React from "react";
import BrandMark from "./components/BrandMark";
export default function Opening({ label = "Opening RentKeep" }) {
  return (
    <div className="opening" role="status" aria-live="polite">
      <div className="opening-inner">
        <BrandMark className="opening-mark" />
        <p className="opening-org">P&O Enterprise</p>
        <h1>
          RentKeep<span>.</span>
        </h1>
        <div className="opening-track" />
        <p className="opening-label">{label}</p>
      </div>
    </div>
  );
}
