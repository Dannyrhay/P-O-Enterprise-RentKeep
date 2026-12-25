import React, { Suspense, lazy } from "react";
import Gate from "./gate/Gate";
import "./styles.css";
const Workspace =
  import.meta.env.VITE_RENTKEEP_MODE === "railway"
    ? lazy(() => import("./RailwayWorkspace"))
    : import.meta.env.VITE_RENTKEEP_MODE === "live"
      ? lazy(() => import("./LiveWorkspace"))
      : lazy(() => import("./DemoWorkspace"));
export default function Entry() {
  return (
    <Suspense fallback={<Gate isOpening />}>
      <Workspace />
    </Suspense>
  );
}
