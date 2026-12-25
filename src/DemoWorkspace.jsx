import React from "react";
import App from "./App";
import Gate from "./gate/Gate";

/** Made-up records on this device, with no sign-in. */
export default function DemoWorkspace() {
  return (
    <Gate isReady>
      <App />
    </Gate>
  );
}
