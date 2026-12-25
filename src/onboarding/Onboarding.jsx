import React from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Field } from "../components/workspace";

/** @param {{ open: boolean, name?: string, isNew: boolean, onFinish: (result: { name: string, next?: "tour" | "unit" }) => void }} props */
export function Welcome({ open, name = "", isNew, onFinish }) {
  const finish = (form, next) =>
    onFinish({ name: new FormData(form).get("name").trim(), next });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onFinish({ name })}
    >
      <DialogContent className="sm:max-w-[480px] max-h-[90dvh] overflow-y-auto p-6 sm:p-8 gap-6">
        <DialogHeader className="text-left">
          <DialogTitle className="text-2xl leading-tight tracking-tight pr-8">
            Welcome to RentKeep
          </DialogTitle>
          <DialogDescription className="text-[15px] leading-6">
            Your units, tenants, invoices and payments, in one place for the
            whole family. Take a one-minute tour and we will point out what
            each part is for.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            finish(e.currentTarget, "tour");
          }}
        >
          <Field
            label="What should we call you? (optional)"
            name="name"
            maxLength={30}
            autoComplete="given-name"
            defaultValue={name}
          />
          <p className="form-note mt-2">Only this device remembers your name.</p>
          <div className="welcome-actions">
            <Button type="submit" size="lg">
              Show me around
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="lg"
              onClick={(e) =>
                finish(e.currentTarget.form, isNew ? "unit" : undefined)
              }
            >
              {isNew ? "Skip and add a unit" : "Skip the tour"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Set-up progress. Only the next open step carries a button. */
export function Checklist({ steps, onStep, onHide }) {
  const completed = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  if (!next) return null;
  return (
    <section
      className="checklist"
      data-tour="checklist"
      aria-labelledby="checklist-title"
    >
      <div className="checklist-head">
        <div>
          <h2 id="checklist-title" className="checklist-title">
            Set up RentKeep
          </h2>
          <p className="quiet">
            {completed} of {steps.length} steps done
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onHide}>
          Hide guide
        </Button>
      </div>
      <progress
        className="checklist-progress"
        aria-label="Set-up progress"
        value={completed}
        max={steps.length}
      />
      <ol className="checklist-steps">
        {steps.map((step, i) => (
          <li
            key={step.id}
            className={
              step.done ? "is-done" : step === next ? "is-next" : undefined
            }
            aria-current={step === next ? "step" : undefined}
          >
            <span className="checklist-mark" aria-hidden="true">
              {step.done ? <Check /> : i + 1}
            </span>
            <div className="checklist-text">
              <p className="person-name">
                {step.title}
                {step.done && <span className="sr-only"> (done)</span>}
              </p>
              {step === next && <p className="quiet">{step.detail}</p>}
            </div>
            {step === next && (
              <Button onClick={() => onStep(step.id)}>{step.action}</Button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
