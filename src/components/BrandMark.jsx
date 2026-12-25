import React from "react";

/** The RentKeep house. Colours are attributes, so saved documents keep them. */
export default function BrandMark({ size = 40, className }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 80 80"
    >
      <rect x="1" y="1" width="78" height="78" rx="22" fill="#285d46" />
      <g
        fill="none"
        stroke="#fff"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path className="roof-line" d="M15 37 40 18l25 19M22 36v26h36V36" />
      </g>
      <path d="M34 62V45h12v17z" fill="#f0b541" />
    </svg>
  );
}
