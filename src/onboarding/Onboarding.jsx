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

/** @param {{ open: boolean, name?: string, isNew: boolean, onFinish: (result: { name: string, start: boolean }) => void }} props */
export function Welcome({ open, name = "", isNew, onFinish }) {
  const finish = (form, start) =>
    onFinish({ name: new FormData(form).get("name").trim(), start });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onFinish({ name, start: false })}
    >
      <DialogContent className="sm:max-w-[480px] max-h-[90dvh] overflow-y-auto p-6 sm:p-8 gap-6">
        <DialogHeader className="text-left">
          <DialogTitle className="text-2xl leading-tight tracking-tight pr-8">
            Welcome to RentKeep
          </DialogTitle>
          <DialogDescription className="text-[15px] leading-6">
            {isNew
              ? "Your units, tenants, invoices and payments, in one place for the whole family. Start with one unit and we will guide you from there."
              : "Your units, tenants, invoices and payments, in one place for the whole family. Overview shows what to do next."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            finish(e.currentTarget, true);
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
              {isNew ? "Add your first unit" : "See what to do next"}
            </Button>
            {isNew && (
              <Button
                type="button"
                variant="ghost"
                size="lg"
                onClick={(e) => finish(e.currentTarget.form, false)}
              >
                Look around first
              </Button>
            )}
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
    <section className="checklist" aria-labelledby="checklist-title">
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
