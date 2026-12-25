import React from "react";
import BrandMark from "./components/BrandMark";
import "./sign-in.css";

const lit = "#f0b541";
const dark = "#173c2c";
const windows = (x, y, columns, rows, litOnes) =>
  Array.from({ length: columns * rows }, (_, i) => (
    <rect
      key={i}
      x={x + (i % columns) * 26}
      y={y + Math.floor(i / columns) * 32}
      width="14"
      height="18"
      rx="1.5"
      fill={litOnes.includes(i) ? lit : dark}
    />
  ));

/** A street of the things RentKeep looks after: a home, apartments and a shop. */
function Street() {
  return (
    <svg
      className="sign-in-street"
      viewBox="0 0 420 200"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      <path d="M0 199h420" stroke="#6fb08d" strokeWidth="2" />
      <path d="M22 118 74 78l52 40v81H22z" fill="#3b7a5c" />
      <path d="M14 121 74 74l60 47" fill="none" stroke="#a9d2ba" strokeWidth="5" />
      <rect x="64" y="156" width="22" height="43" fill={dark} />
      <rect x="36" y="130" width="18" height="18" rx="1.5" fill={lit} />
      <rect x="96" y="130" width="18" height="18" rx="1.5" fill={lit} />
      <rect x="152" y="22" width="112" height="177" fill="#5b9a79" />
      <rect x="146" y="16" width="124" height="8" fill="#a9d2ba" />
      {windows(168, 40, 4, 4, [1, 4, 6, 11, 12])}
      <rect x="196" y="170" width="24" height="29" fill={dark} />
      <rect x="286" y="104" width="116" height="95" fill="#3b7a5c" />
      <path d="M280 104h128l-9 24H289z" fill="#e3f5e8" />
      <path
        d="M306 104h20l-3 24h-19zM346 104h20l1 24h-21zM386 104h22l-9 24h-10z"
        fill={lit}
      />
      <rect x="300" y="142" width="50" height="36" rx="2" fill={lit} />
      <rect x="364" y="142" width="24" height="57" fill={dark} />
    </svg>
  );
}

/** @param {{ title: string, description: string, message?: string, messageRole?: "alert" | "status", children?: React.ReactNode }} props */
export default function SignIn({
  title,
  description,
  message,
  messageRole = "alert",
  children,
}) {
  return (
    <main className="sign-in">
      <div className="sign-in-scene">
        <p className="sign-in-brand">
          <BrandMark size={44} />
          RentKeep
        </p>
        <p className="sign-in-line">P&O Enterprise rentals, kept together.</p>
        <Street />
      </div>
      <div className="sign-in-form">
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
        {message && (
          <p className="notice" role={messageRole}>
            {message}
          </p>
        )}
        {children}
      </div>
    </main>
  );
}
