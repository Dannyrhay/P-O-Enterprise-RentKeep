import React, { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const sentTo = {
  push: "Test sent. It should arrive within a minute wherever you enabled reminders.",
  email: "Test sent to your email. Check the spam folder too.",
};

/**
 * Turns reminders on for this device and proves that they arrive.
 * @param {{ canEnable: boolean, onEnable: () => Promise<void>,
 *   onTest: () => Promise<{ channel: "push" | "email" }> }} props
 */
export default function DeviceReminders({ canEnable, onEnable, onTest }) {
  const [isBusy, setIsBusy] = useState(false);
  async function run(task) {
    setIsBusy(true);
    try {
      toast.success(await task());
    } catch (e) {
      toast.error(e.message);
    } finally {
      setIsBusy(false);
    }
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {canEnable && (
          <Button
            type="button"
            variant="outline"
            disabled={isBusy}
            onClick={() =>
              run(async () => {
                await onEnable();
                return "Reminders are on for this device. Now send a test.";
              })
            }
          >
            Enable reminders on this device
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={isBusy}
          onClick={() => run(async () => sentTo[(await onTest()).channel])}
        >
          Send a test reminder
        </Button>
      </div>
      <p className="form-note">
        A test goes only to you.
        {canEnable &&
          " On iPhone, add RentKeep to your Home Screen first and open it from there."}
      </p>
    </div>
  );
}
