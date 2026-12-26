import React from "react";
import "./street.css";

const GROUND = 350;

/** Windows in rows. The ones in `lit` are on; the rest can be switched on. */
function Windows({ x, y, columns, rows, lit = [], stepX = 30, stepY = 40 }) {
  return Array.from({ length: columns * rows }, (_, i) => (
    <rect
      key={i}
      className={lit.includes(i) ? "street-window is-lit" : "street-window"}
      // Spreads the order, so lights come on here and there, not row by row.
      style={{ "--order": (i * 7 + x) % 13 }}
      x={x + (i % columns) * stepX}
      y={y + Math.floor(i / columns) * stepY}
      width="16"
      height="22"
      rx="2"
    />
  ));
}

const Block = ({ x, top, width, fill, roof = "#a9d2ba" }) => (
  <>
    <rect x={x} y={top} width={width} height={GROUND - top} fill={fill} />
    <rect x={x - 6} y={top - 8} width={width + 12} height="9" rx="2" fill={roof} />
  </>
);

const Tree = ({ x, size = 1 }) => (
  <g transform={`translate(${x} ${GROUND}) scale(${size})`}>
    <rect x="-3" y="-34" width="6" height="34" fill="#17392b" />
    <circle cy="-56" r="28" fill="#2f6d50" />
    <circle cx="-9" cy="-64" r="13" fill="#3f8462" />
  </g>
);

const SmallHouse = ({ x, fill = "#33705a" }) => (
  <>
    <path d={`M${x} 272l66-50 66 50v78H${x}z`} fill={fill} />
    <path
      d={`M${x - 10} 276l76-58 76 58`}
      fill="none"
      stroke="#8fc3a6"
      strokeWidth="6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <rect x={x + 56} y="302" width="24" height="48" rx="2" fill="#17392b" />
  </>
);

/** The house in the middle. Its door opens onto the app. */
const MainHouse = () => (
  <>
    <path d="M708 216 800 142l92 74v134H708z" fill="#4c8f6c" />
    <rect x="852" y="136" width="20" height="48" fill="#3b7a5c" />
    <path
      d="m694 222 106-86 106 86"
      fill="none"
      stroke="#dff1e5"
      strokeWidth="9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle className="street-window is-lit" cx="800" cy="196" r="12" />
    <Windows x={728} y={246} columns={2} rows={1} lit={[0]} stepX={128} />
    <rect x="774" y="262" width="52" height="88" rx="3" fill="#dff1e5" />
    <g className="street-door">
      <rect x="780" y="268" width="40" height="82" fill="#ffd98a" />
      <g className="street-door-panel">
        <rect x="780" y="268" width="40" height="82" fill="#f0b541" />
        <circle cx="812" cy="312" r="2.6" fill="#17392b" />
      </g>
    </g>
  </>
);

const Shop = () => (
  <>
    <rect x="950" y="212" width="182" height="138" fill="#3b7a5c" />
    <path d="M940 206h202l-12 34H952z" fill="#e3f5e8" />
    <path
      d="M974 206h34l-5 34h-32zM1042 206h34l2 34h-34zM1110 206h32l-12 34h-17z"
      fill="#f0b541"
    />
    <rect
      className="street-window is-lit"
      x="968"
      y="260"
      width="86"
      height="56"
      rx="3"
    />
    <rect x="1078" y="258" width="36" height="92" rx="2" fill="#17392b" />
  </>
);

/**
 * A street of what RentKeep looks after: homes, apartments and a shop.
 * @param {{ className?: string, viewBox?: string }} props
 */
export default function Street({
  className = "",
  viewBox = "0 0 1600 360",
}) {
  return (
    <svg className={`street ${className}`} viewBox={viewBox} aria-hidden="true">
      <path
        d="M0 350V214h70v-52h84v84h96v-64h64v52h96V128h92v120h110v-70h74v66h96v-38h90v44h104v-92h84v72h96v-54h76v74h90v-98h86v88h102v-42h90v142z"
        fill="#1a4433"
      />
      <Block x={76} top={150} width={156} fill="#2f6d50" />
      <Windows x={98} y={176} columns={4} rows={4} lit={[2, 9]} />
      <SmallHouse x={268} />
      <Tree x={438} />
      <Block x={480} top={70} width={186} fill="#5b9a79" />
      <Windows x={502} y={98} columns={5} rows={5} lit={[1, 5, 12, 18, 21]} />
      <rect x="558" y="304" width="30" height="46" rx="2" fill="#17392b" />
      <Tree x={690} size={0.7} />
      <MainHouse />
      <Tree x={922} size={0.85} />
      <Shop />
      <Block x={1174} top={112} width={150} fill="#4c8f6c" />
      <Windows x={1194} y={140} columns={4} rows={5} lit={[3, 6, 16]} />
      <Tree x={1356} />
      <SmallHouse x={1398} fill="#2f6d50" />
      <path d={`M0 ${GROUND}h1600v10H0z`} fill="#122f24" />
    </svg>
  );
}
