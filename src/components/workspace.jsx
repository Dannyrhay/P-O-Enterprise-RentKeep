// Building blocks shared by every page of the workspace.
import React from "react";
import { CheckCircle2, Info } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { avatarTone, initials } from "../format.js";

export function Pill({ children, tone = "" }) {
  return <span className={"status-pill " + tone}>{children}</span>;
}
export function Person({ name, sub }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar className="attention-avatar size-9">
        <AvatarFallback
          className={`avatar-fallback tone-${avatarTone(name)} text-xs`}
        >
          {initials(name)}
        </AvatarFallback>
      </Avatar>
      <div>
        <div className="person-name">{name}</div>
        {sub && <div className="quiet">{sub}</div>}
      </div>
    </div>
  );
}
export function Heading({ title, description, children }) {
  return (
    <div className="page-heading">
      <div>
        <h1 className="page-title">{title}</h1>
        <p className="page-description">{description}</p>
      </div>
      {children}
    </div>
  );
}
export function Surface({
  title,
  action,
  children,
  className = "",
  ...props
}) {
  return (
    <section className={"surface " + className} {...props}>
      {title && (
        <div className="surface-head">
          <h2 className="section-title">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function Notice({ children }) {
  return (
    <div className="notice">
      <Info />
      <div>{children}</div>
    </div>
  );
}
export function Field({ label, children, ...props }) {
  return (
    <label className="input-label">
      {label}
      {children || <Input {...props} />}
    </label>
  );
}
export function Select({ children, ...props }) {
  return (
    <select
      className="flex h-10 w-full rounded-md border border-input bg-white px-3 text-sm shadow-xs outline-none focus:ring-2 focus:ring-ring/30"
      {...props}
    >
      {children}
    </select>
  );
}
/** Says why a list is empty and, where it helps, offers the next step. */
export function Empty({ title, children, action }) {
  return (
    <div className="empty">
      <CheckCircle2 aria-hidden="true" />
      <p className="empty-title">{title}</p>
      {children && <p className="quiet">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
