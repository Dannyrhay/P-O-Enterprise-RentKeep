import React, { useState, useEffect, useRef } from "react";

import { createPortal } from "react-dom";
import {
  Building2,
  LayoutDashboard,
  DoorOpen,
  Wallet,
  CalendarClock,
  Settings2,
  Plus,
  ChevronRight,
  ArrowUpRight,
  ArrowLeft,
  Search,
  Bell,
  Download,
  Printer,
  Archive,
  RefreshCw,
  Mail,
  Smartphone,
  Info,
  Check,
  ArrowRight,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableHeader,
  TableHead,
  TableRow,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { Toaster, toast } from "sonner";
import {
  today,
  shiftMonths,
  daysLeft,
  balance,
  recordPayment,
  reminder,
  seed,
  unitLabel,
  unitTypes,
  saveUnit,
  adminLabel,
  canVoid,
  voidInvoice,
  reversePayment,
  termEnd,
} from "./domain.js";
import { formValues, resolveConflict } from "./conflict.js";
import Overview from "./overview/Overview";
import { Welcome } from "./onboarding/Onboarding";
import { readPreferences, savePreferences } from "./onboarding/setup.js";
import { date, money } from "./format.js";
import { forms } from "./formCopy.js";
import {
  Empty,
  Field,
  Heading,
  Notice,
  Person,
  Pill,
  Select,
  Surface,
} from "./components/workspace";
import "./styles.css";
const KEY = "rentkeep-demo-v1";
const nav = [
  ["overview", LayoutDashboard, "Overview"],
  ["rooms", DoorOpen, "Locations & tenants"],
  ["payments", Wallet, "Payments"],
  ["reminders", CalendarClock, "Reminders"],
  ["settings", Settings2, "Settings"],
];
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function readState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { data: seed(), error: "" };
    const data = JSON.parse(raw);
    if (
      data.version !== 1 ||
      !Array.isArray(data.tenancies) ||
      !Array.isArray(data.invoices) ||
      !data.settings
    )
      throw Error();
    for (const name of ["Sibling 1", "Sibling 2"])
      if (!data.settings.admins.some((a) => a.name === name))
        data.settings.admins.push({ name, email: "" });
    return { data, error: "" };
  } catch {
    return {
      data: seed(),
      error:
        "Saved data could not be read. This session uses fictional demo data.",
    };
  }
}
export default function App({ live = null }) {
  const [initial] = useState(() =>
    live ? { data: live.initial.data, error: "" } : readState(),
  );
  const revision = useRef(live?.initial.revision ?? 0),
    inFlight = useRef(false),
    retry = useRef(null);
  const [saving, setSaving] = useState(false);
  async function send(action) {
    if (inFlight.current) throw Error("A save is already in progress.");
    inFlight.current = true;
    setSaving(true);
    const payload = JSON.stringify([revision.current, action]);
    if (retry.current?.payload !== payload)
      retry.current = { payload, id: crypto.randomUUID() };
    try {
      const result = await live.api("commands", {
        requestId: retry.current.id,
        revision: revision.current,
        action,
      });
      revision.current = result.revision;
      setState(result.data);
      setWarning("");
      setSyncError("");
      setModal(null);
      retry.current = null;
      toast.success(forms[action.type].saved);
      return result;
    } catch (e) {
      const failed = (error) => ({
        open: true,
        message: error.message || "Unable to save.",
      });
      const { open, message } =
        e.status === 409
          ? await refreshAfterConflict(action).catch(failed)
          : failed(e);
      // An open form shows the message itself.
      if (!modal || !open) setWarning(message);
      toast.error(message);
      throw Error(message);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }
  async function refreshAfterConflict(action) {
    const result = await live.api("workspace");
    const outcome = resolveConflict(state, result.data, action);
    revision.current = result.revision;
    retry.current = null;
    setState(result.data);
    if (outcome.draft)
      setDraft({ values: outcome.draft, revision: result.revision });
    if (!outcome.open) setModal(null);
    return outcome;
  }
  const [state, setState] = useState(initial.data);
  const [warning, setWarning] = useState(initial.error);
  const [syncError, setSyncError] = useState("");
  // What a form shows after another administrator saved first.
  const [draft, setDraft] = useState(null);
  const [page, setPage] = useState("overview");
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState("active");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [error, setError] = useState("");
  const [invoiceTenant, setInvoiceTenant] = useState("");
  const person = live?.initial.actor.name ?? "demo";
  const canEnableDevice = !!(
    live?.initial.actor.notify && live.initial.delivery.push
  );
  const [preferences, setPreferences] = useState(() => readPreferences(person));
  useEffect(() => {
    if (!live || modal || page === "settings") return;
    let active = true;
    async function sync() {
      if (document.hidden || inFlight.current) return;
      try {
        const next = await live.api("workspace");
        if (active && !inFlight.current && next.revision > revision.current) {
          revision.current = next.revision;
          setState(next.data);
        }
        if (active) setSyncError("");
      } catch {
        if (active)
          setSyncError(
            "Shared records could not be refreshed. Trying again shortly.",
          );
      }
    }
    const timer = setInterval(sync, 30000);
    window.addEventListener("focus", sync);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", sync);
    };
  }, [live, modal, page]);
  const active = state.tenancies.filter((t) => !t.archived);
  const alerts = active.filter((t) => reminder(t, state.settings.months));
  const open = state.invoices.filter((i) => balance(i, state.payments) > 0);
  const room = (t) => unitLabel(state.rooms.find((r) => r.id === t.roomId));
  const remaining = (t) =>
    daysLeft(t.end) < 0
      ? `${Math.abs(daysLeft(t.end))} days past end`
      : `${daysLeft(t.end)} days remaining`;
  function commit(mutator) {
    const copy = structuredClone(state);
    mutator(copy);
    setState(copy);
    try {
      localStorage.setItem(KEY, JSON.stringify(copy));
      setWarning("");
    } catch {
      setWarning(
        "Changes are in memory only. Browser storage is unavailable. Export a backup before closing.",
      );
    }
    setModal(null);
    toast.success(forms[modal?.type ?? "settings"].saved);
  }
  function navigate(p) {
    if (live) setWarning("");
    setPage(p);
    setSelected(null);
    setSearch("");
    window.scrollTo(0, 0);
  }
  function view(t) {
    setPage("rooms");
    setSelected(t.id);
    window.scrollTo(0, 0);
  }
  function show(type, id, hint = "") {
    // Without a tenant or a free unit, open the form that has to come first.
    if (type === "invoice" && !active.length)
      return show(
        "tenancy",
        null,
        "Add a tenant first. Then you can create the invoice.",
      );
    if (
      type === "tenancy" &&
      !state.rooms.some((r) => !active.some((t) => t.roomId === r.id))
    )
      return show(
        "room",
        null,
        state.rooms.length
          ? "Every unit is occupied. Add another unit, or archive a tenancy that has ended."
          : "Add a unit first. Then you can add the tenant.",
      );
    setError("");
    if (type === "invoice") setInvoiceTenant(id || active[0].id);
    if (live) setWarning("");
    setDraft(null);
    setModal({ type, id, hint });
  }
  function remember(changes) {
    // Reads the saved copy, because device registration can finish much later.
    savePreferences(person, { ...readPreferences(person), ...changes });
    setPreferences((latest) => ({ ...latest, ...changes }));
  }
  function startStep(step) {
    if (step === "unit") return show("room");
    if (step === "tenant") return show("tenancy");
    if (step === "payment") {
      const due = open.toSorted((a, b) => a.due.localeCompare(b.due))[0];
      return due ? show("payment", due.id) : show("invoice");
    }
    if (step === "invoice") return show("invoice");
    // Without device notifications, seeing the reminder times is the whole step.
    if (!canEnableDevice) remember({ timesChecked: true });
    navigate("settings");
  }
  function invoiceAction(i) {
    return balance(i, state.payments) > 0 ? (
      <Button size="sm" variant="outline" onClick={() => show("payment", i.id)}>
        Record payment
      </Button>
    ) : (
      <Button size="sm" variant="ghost" onClick={() => show("document", i.id)}>
        View invoice
        <ArrowUpRight className="size-3.5" />
      </Button>
    );
  }
  function invoiceStatus(i) {
    if (i.voidedAt) return <Pill tone="gray">Void</Pill>;
    const b = balance(i, state.payments);
    return (
      <Pill tone={b ? (i.due < today() ? "red" : "amber") : ""}>
        {b
          ? b < i.amount
            ? "Part paid"
            : i.due < today()
              ? "Overdue"
              : "Due"
          : "Paid"}
      </Pill>
    );
  }
  function Invoices({ items }) {
    if (!items.length)
      return (
        <Empty title="No invoices yet">
          Create an invoice to show what a tenant owes and when.
        </Empty>
      );
    return (
      <>
        <div className="desktop-invoices">
          <Table>
            <TableHeader>
              <TableRow className="bg-[#fcfdfa]">
                <TableHead className="table-heading pl-6 h-11">
                  Tenant / invoice
                </TableHead>
                <TableHead className="table-heading">Due date</TableHead>
                <TableHead className="table-heading">Outstanding</TableHead>
                <TableHead className="table-heading">Status</TableHead>
                <TableHead className="table-heading text-right pr-6">
                  Action
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((i) => (
                <TableRow key={i.id}>
                  <TableCell className="pl-6 py-4">
                    <button
                      className="text-left"
                      onClick={() => show("document", i.id)}
                    >
                      <div className="person-name">{i.name}</div>
                      <div className="quiet">
                        {i.number} · {i.room}
                      </div>
                    </button>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {date(i.due)}
                  </TableCell>
                  <TableCell className="text-sm font-medium tabular-nums">
                    {money(balance(i, state.payments), i.currency)}
                  </TableCell>
                  <TableCell>{invoiceStatus(i)}</TableCell>
                  <TableCell className="pr-6 text-right">
                    {invoiceAction(i)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="mobile-invoices">
          {items.map((i) => (
            <div key={i.id} className="p-[18px] border-b last:border-b-0">
              <div className="flex justify-between items-start gap-3">
                <button
                  className="text-left"
                  onClick={() => show("document", i.id)}
                >
                  <div className="person-name">{i.name}</div>
                  <div className="quiet">
                    {i.number} · {i.room}
                  </div>
                </button>
                {invoiceStatus(i)}
              </div>
              <div className="flex justify-between items-end mt-4 gap-3">
                <div>
                  <div className="text-sm font-semibold tabular-nums">
                    {money(balance(i, state.payments), i.currency)}
                  </div>
                  <div className="quiet">Due {date(i.due)}</div>
                </div>
                {invoiceAction(i)}
              </div>
            </div>
          ))}
        </div>
      </>
    );
  }
  function NoCards() {
    if (search)
      return (
        <Empty
          title={`Nothing matches “${search}”`}
          action={
            <Button variant="outline" onClick={() => setSearch("")}>
              Clear search
            </Button>
          }
        >
          Try a location, a unit name or a tenant.
        </Empty>
      );
    if (filter === "archive")
      return (
        <Empty title="No archived tenancies">
          When a tenant moves out, their details and receipts are kept here.
        </Empty>
      );
    return (
      <Empty
        title="No units yet"
        action={<Button onClick={() => show("room")}>Add unit</Button>}
      >
        Add each room, apartment or shop that you rent out.
      </Empty>
    );
  }
  function Rooms() {
    const list =
      filter === "archive" ? state.tenancies.filter((t) => t.archived) : active;
    const cards = (
      filter === "archive"
        ? list.map((t) => ({
            r: state.rooms.find((r) => r.id === t.roomId),
            t,
          }))
        : state.rooms.map((r) => ({
            r,
            t: list.find((t) => t.roomId === r.id),
          }))
    ).filter(({ r, t }) =>
      [unitLabel(r), r.kind || "Room", t?.name]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
    );
    const groups = new Map();
    for (const card of cards) {
      const key = card.r.location || "";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(card);
    }
    return (
      <>
        <Heading
          title="Locations & tenants"
          description="Every unit, who rents it and when the tenancy ends."
        >
          <Button onClick={() => show("room")}>
            <Plus />
            Add unit
          </Button>
        </Heading>
        <div className="flex items-center justify-between gap-3 flex-wrap mb-6">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search location, unit or tenant"
              aria-label="Search location, unit or tenant"
              className="pl-9 bg-white h-10"
            />
          </div>
          <div className="segmented">
            {[
              ["active", "Current"],
              ["archive", "Archive"],
            ].map(([k, v]) => (
              <button
                key={k}
                className={filter === k ? "selected" : ""}
                onClick={() => setFilter(k)}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
        {Array.from(groups)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([location, units]) => (
            <section key={location} className="mb-8">
              <h2 className="text-lg font-semibold mb-3">
                {location || "Location not assigned"}
              </h2>
              <div className="room-grid">
                {units.map(({ r, t }) => (
                  <Surface key={t?.id || r.id} className="room-card">
                    <div className="flex items-center justify-between">
                      <div className="bg-[#f0f4ec] text-[#7c926d] rounded-lg p-3">
                        <DoorOpen className="size-5" />
                      </div>
                      <Pill tone={t ? (t.archived ? "gray" : "") : "amber"}>
                        {t
                          ? t.archived
                            ? "Archived"
                            : "Occupied"
                          : "Available"}
                      </Pill>
                    </div>
                    <h2 className="text-base font-semibold mt-5 tracking-tight">
                      {r.name}
                    </h2>
                    <p className="quiet mt-1">
                      {[r.kind || "Room", r.note].filter(Boolean).join(" · ")}
                    </p>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => show("room", r.id)}
                    >
                      Edit unit
                    </Button>
                    <div className="room-card-line" />
                    {t ? (
                      <>
                        <Person name={t.name} sub={`${t.term}-year tenancy`} />
                        <div className="room-detail-line mt-5">
                          <span className="text-muted-foreground">
                            Rent per {t.frequency}
                          </span>
                          <span className="font-medium">
                            {money(t.rent, state.settings.currency)}
                          </span>
                        </div>
                        <div className="room-detail-line">
                          <span className="text-muted-foreground">Tenancy ends</span>
                          <span>{date(t.end)}</span>
                        </div>
                        <Button
                          className="w-full mt-4 justify-between"
                          variant="outline"
                          onClick={() => view(t)}
                        >
                          View tenancy
                          <ArrowRight />
                        </Button>
                      </>
                    ) : (
                      <>
                        <h3 className="text-sm font-medium">
                          Ready for a new tenant
                        </h3>
                        <p className="quiet mt-2 mb-8">
                          Keep contacts, rent and dates
                          <br />
                          in one organised place.
                        </p>
                        <Button
                          className="w-full"
                          variant="outline"
                          onClick={() => show("tenancy", r.id)}
                        >
                          <Plus />
                          Add tenant
                        </Button>
                      </>
                    )}
                  </Surface>
                ))}
              </div>
            </section>
          ))}
        {!cards.length && NoCards()}
      </>
    );
  }
  function Detail() {
    const t = state.tenancies.find((t) => t.id === selected);
    const progress = Math.min(
      100,
      Math.max(
        0,
        (100 * (Date.parse(today()) - Date.parse(t.start))) /
          (Date.parse(t.end) - Date.parse(t.start)),
      ),
    );
    return (
      <>
        <Button
          variant="ghost"
          className="mb-5 -ml-3"
          onClick={() => navigate("rooms")}
        >
          <ArrowLeft />
          Locations & tenants
        </Button>
        <Heading
          title={t.name}
          description={
            t.archived
              ? `${room(t)} · Archived tenancy, history kept`
              : `${room(t)} · ${t.term}-year tenancy · ${remaining(t)}`
          }
        >
          <Pill tone={t.archived ? "gray" : ""}>
            {t.archived ? "Archived" : "Current tenancy"}
          </Pill>
        </Heading>
        <Surface
          title="Tenancy details"
          action={
            !t.archived && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => show("edit", t.id)}
              >
                Edit details
              </Button>
            )
          }
        >
          <div className="p-6">
            <dl className="detail-fields">
              {[
                ["Start date", date(t.start)],
                ["End date", date(t.end)],
                [
                  "Rent",
                  `${money(t.rent, state.settings.currency)} / ${t.frequency}`,
                ],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <div className="h-1.5 bg-[#edf2e8] rounded-full overflow-hidden mt-7 mb-3">
              <div
                style={{ width: progress + "%" }}
                className="h-full bg-[#8caa77]"
              />
            </div>
            <p className="quiet mb-7">
              {remaining(t)} · Calculated from the recorded end date.
            </p>
            <dl className="detail-fields">
              {[
                ["Email", t.email || "Not provided"],
                ["Phone", t.phone || "Not provided"],
                [
                  "Reminders",
                  state.settings.months.join(" & ") + " months before end",
                ],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            {!t.archived && (
              <div className="flex flex-wrap gap-3 mt-8">
                <Button onClick={() => show("invoice", t.id)}>
                  <FileText />
                  Create invoice
                </Button>
                <Button variant="outline" onClick={() => show("renew", t.id)}>
                  <RefreshCw />
                  Renew tenancy
                </Button>
                <Button
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => show("archive", t.id)}
                >
                  <Archive />
                  Archive
                </Button>
              </div>
            )}
          </div>
        </Surface>
        <Surface title="Invoices & payment history" className="mt-6">
          <Invoices
            items={state.invoices.filter((i) => i.tenancyId === t.id)}
          />
        </Surface>
      </>
    );
  }
  function Payments() {
    return (
      <>
        <Heading
          title="Invoices & payments"
          description="Create an invoice, check the money has arrived, then record it."
        >
          <Button onClick={() => show("invoice")}>
            <Plus />
            Create invoice
          </Button>
        </Heading>
        <Notice>
          Payments happen outside RentKeep by bank transfer or mobile money. An
          invoice is a request for payment, never proof of receipt.
        </Notice>
        <Surface
          className="mt-6"
          title="All invoices"
          action={<Pill tone="gray">{state.invoices.length} records</Pill>}
        >
          <Invoices items={state.invoices} />
        </Surface>
        <Surface className="mt-6" title="Verified payments & receipts">
          {state.payments.length ? (
            state.payments.map((p) => {
              const i = state.invoices.find((i) => i.id === p.invoiceId);
              return (
                <div className="attention-row" key={p.id}>
                  <Person
                    name={i.name}
                    sub={`${p.receipt} · ${date(p.date)} · Verified by ${adminLabel(p.admin)}`}
                  />
                  <div className="text-right">
                    <p className="text-sm font-semibold mb-1">
                      {money(p.amount, i.currency)}
                    </p>
                    {p.reversedAt && <Pill tone="gray">Reversed</Pill>}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => show("receipt", p.id)}
                    >
                      View receipt
                      <ArrowUpRight className="size-3" />
                    </Button>
                  </div>
                </div>
              );
            })
          ) : (
            <Empty title="No payments yet">
              A receipt appears here each time you record a payment.
            </Empty>
          )}
        </Surface>
      </>
    );
  }
  function Reminders() {
    const later = active
      .filter((t) => !reminder(t, state.settings.months))
      .sort((a, b) => a.end.localeCompare(b.end));
    return (
      <>
        <Heading
          title="Renewal reminders"
          description="Tenancies that end soon, so you can renew or plan ahead."
        >
          <Button variant="outline" onClick={() => navigate("settings")}>
            <Settings2 />
            Preferences
          </Button>
        </Heading>
        <Notice>
          <strong>
            Administrators only:{" "}
            {state.settings.admins
              .slice(0, 2)
              .map((a) => a.name)
              .join(" and ")}
            .
          </strong>{" "}
          Reminders remain visible here.{" "}
          {live
            ? "See Settings for delivery configuration."
            : "Push and email are not connected."}{" "}
          No messages go to tenants.
        </Notice>
        <Surface
          className="mt-6"
          title="Ready for review"
          action={<Pill tone="amber">{alerts.length} tenancies</Pill>}
        >
          {alerts.map((t) => (
            <div className="attention-row" key={t.id}>
              <Person name={t.name} sub={`${room(t)} · Ends ${date(t.end)}`} />
              <div className="text-right">
                <Pill tone="amber">
                  {reminder(t, state.settings.months).replace(
                    " renewal reminder",
                    " notice",
                  )}
                </Pill>
                <div className="mt-2">
                  <Button variant="ghost" size="sm" onClick={() => view(t)}>
                    Review
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Renew tenancy for ${t.name}`}
                    onClick={() => show("renew", t.id)}
                  >
                    Renew
                  </Button>
                </div>
              </div>
            </div>
          ))}
          {!alerts.length && (
            <Empty title="No renewals waiting">
              Tenancies show here {state.settings.months.join(" and ")} months
              before they end.
            </Empty>
          )}
        </Surface>
        <Surface className="mt-6" title="Coming later">
          {later.map((t) => (
            <div className="attention-row" key={t.id}>
              <Person name={t.name} sub={`${room(t)} · Ends ${date(t.end)}`} />
              <span className="quiet text-right">{remaining(t)}</span>
            </div>
          ))}
          {!later.length && (
            <Empty title="No later tenancies">
              Tenancies that end further ahead are listed here.
            </Empty>
          )}
        </Surface>
      </>
    );
  }
  function Settings() {
    return (
      <>
        <Heading
          title="Settings"
          description="Reminder times, administrators and a copy of your records."
        />
        {live?.keySetupUrl && (
          <p className="mb-5">
            <a className="underline" href={live.keySetupUrl}>
              Set up a sign-in key
            </a>
          </p>
        )}
        <form
          key={JSON.stringify(state.settings)}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const months = f
              .get("months")
              .split(",")
              .map((v) => Number(v.trim()));
            if (
              months.some((n) => !Number.isInteger(n) || n < 1 || n > 24) ||
              !f.get("currency").trim()
            ) {
              toast.error(
                "Use whole months between 1 and 24 and a currency label.",
              );
              return;
            }
            if (live) {
              try {
                await send({
                  type: "settings",
                  data: { months, push: f.has("push"), email: f.has("email") },
                });
              } catch {}
              return;
            }
            commit((s) => {
              s.settings = {
                ...s.settings,
                months: [...new Set(months)].sort((a, b) => b - a),
                currency: f.get("currency").trim(),
                push: f.has("push"),
                email: f.has("email"),
                admins: s.settings.admins.map((a, i) => ({
                  ...a,
                  email: f.get("admin" + i),
                })),
              };
            });
          }}
        >
          <div className="settings-grid">
            <Surface title="Reminder preferences">
              <div className="p-6 space-y-6">
                <Field
                  label="Months before tenancy end"
                  name="months"
                  required
                  defaultValue={state.settings.months.join(", ")}
                />
                <p className="form-note">
                  Separate whole months with commas. Default: 6 and 3.
                </p>
                <div className="flex justify-between gap-4 items-center">
                  <div className="flex items-center gap-3">
                    <Smartphone className="size-4 text-[#819577]" />
                    <div>
                      <label htmlFor="push" className="text-sm font-medium">
                        Phone notifications
                      </label>
                      <p className="quiet">
                        {live?.initial.delivery.push
                          ? "Ready to use"
                          : "Not set up yet"}
                      </p>
                    </div>
                  </div>
                  <Switch
                    id="push"
                    name="push"
                    defaultChecked={state.settings.push}
                  />
                </div>
                <div className="flex justify-between gap-4 items-center">
                  <div className="flex items-center gap-3">
                    <Mail className="size-4 text-[#819577]" />
                    <div>
                      <label htmlFor="email" className="text-sm font-medium">
                        Email reminders
                      </label>
                      <p className="quiet">
                        {live?.initial.delivery.email
                          ? "Ready to use"
                          : "Not set up yet"}
                      </p>
                    </div>
                  </div>
                  <Switch
                    id="email"
                    name="email"
                    defaultChecked={state.settings.email}
                  />
                </div>
                <Notice>
                  {live
                    ? "After you turn reminders on, check that each person really receives them."
                    : "Demo preferences only. In-app reminders remain available."}
                </Notice>
                {canEnableDevice && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={async () => {
                      try {
                        await live.registerDevice(
                          live.initial.delivery.publicKey,
                        );
                        remember({ deviceEnabled: true });
                        toast.success("Reminders are on for this device");
                      } catch (e) {
                        toast.error(e.message);
                      }
                    }}
                  >
                    Enable reminders on this device
                  </Button>
                )}
                <p className="form-note">
                  Reminders go to administrators only. Tenants are never sent
                  messages.
                </p>
              </div>
            </Surface>
            <Surface title="Administrators & currency">
              <div className="p-6 space-y-5">
                {state.settings.admins.map((a, i) => (
                  <Field
                    key={a.name}
                    label={`${a.name} · ${i < 2 ? "Admin and reminder recipient" : "Admin"}`}
                    readOnly={!!live}
                    type="email"
                    name={"admin" + i}
                    defaultValue={a.email}
                    placeholder="name@example.com"
                  />
                ))}
                <p className="form-note">
                  {live
                    ? "Four approved accounts have full administrative access. Reminders go to the first two accounts."
                    : "Demo profiles. Live access requires a separate sign-in for each of the four administrators."}
                </p>
                <Field
                  label="Currency"
                  readOnly={!!live}
                  name="currency"
                  maxLength={12}
                  required
                  defaultValue={state.settings.currency}
                />
                <p className="form-note">
                  Ghana cedis use the currency code GHS. Existing invoices
                  retain their original currency.
                </p>
              </div>
            </Surface>
          </div>
          <Button disabled={saving} className="mt-6" type="submit">
            <Check />
            Save preferences
          </Button>
        </form>
        <Surface
          className="mt-7"
          title={live ? "Shared records & exports" : "Local records & backups"}
        >
          <div className="p-6">
            <p className="form-note mb-5">
              {live
                ? "Export a copy of the shared records. The export contains tenant contact and payment details."
                : "Demo records are saved in this browser only. Export a backup to keep your review work."}
            </p>
            <Button
              variant="outline"
              onClick={() =>
                download(
                  "rentkeep-backup-" + today() + ".json",
                  JSON.stringify(state, null, 2),
                  "application/json",
                )
              }
            >
              <Download />
              Export JSON backup
            </Button>
          </div>
        </Surface>
        <Surface className="mt-7" title="Getting started">
          <div className="p-6">
            <p className="form-note mb-5">
              See the welcome message and the set-up steps on Overview again.
            </p>
            <Button
              variant="outline"
              onClick={() => {
                remember({ welcomed: false, hidden: false });
                navigate("overview");
              }}
            >
              Show the welcome guide again
            </Button>
          </div>
        </Surface>
      </>
    );
  }
  const current = state.tenancies.find((t) => t.id === modal?.id);
  const invoice = state.invoices.find((i) => i.id === modal?.id);
  const payment = state.payments.find((p) => p.id === modal?.id);
  const docInvoice =
    modal?.type === "receipt" || modal?.type === "reverse"
      ? state.invoices.find((i) => i.id === payment?.invoiceId)
      : invoice;
  const docContent = docInvoice ? (
    <Receipt
      invoice={docInvoice}
      payment={modal?.type === "receipt" ? payment : null}
      state={state}
      live={!!live}
    />
  ) : null;
  async function submit(e) {
    e.preventDefault();
    setError("");
    const f = new FormData(e.currentTarget);
    try {
      const type = modal.type;
      if (live) {
        const data = Object.fromEntries(f);
        if (type === "payment") {
          data.verified = f.has("verified");
          data.split = f.has("split");
        }
        if (["archive", "void", "reverse"].includes(type))
          data.confirmed = f.has("confirmed");
        const result = await send({ type, id: modal.id || null, data });
        if (type === "renew") view({ id: result.selectedId });
        return;
      }
      if (type === "room") {
        commit((s) => saveUnit(s.rooms, Object.fromEntries(f), modal.id));
      }
      if (type === "tenancy" || type === "edit") {
        const d = Object.fromEntries(f);
        d.name = d.name.trim();
        d.term = Number(d.term);
        d.rent = Math.round(Number(d.rent) * 100);
        d.end = d.end || shiftMonths(d.start, d.term * 12);
        if (
          !d.name ||
          d.end <= d.start ||
          !Number.isSafeInteger(d.rent) ||
          d.rent <= 0
        )
          throw Error(
            "Enter a name, positive rent and an end date after the start.",
          );
        commit((s) => {
          if (type === "edit")
            Object.assign(
              s.tenancies.find((t) => t.id === current.id),
              d,
            );
          else
            s.tenancies.push({
              ...d,
              id: crypto.randomUUID(),
              archived: false,
            });
        });
      }
      if (type === "invoice") {
        const t = state.tenancies.find((t) => t.id === f.get("tenancyId"));
        const amount = Math.round(Number(f.get("amount")) * 100);
        if (!Number.isSafeInteger(amount) || amount <= 0)
          throw Error("Enter a valid positive amount.");
        commit((s) =>
          s.invoices.push({
            id: crypto.randomUUID(),
            number: "INV-" + String(s.invoices.length + 1).padStart(4, "0"),
            tenancyId: t.id,
            name: t.name,
            room: room(t),
            amount,
            currency: s.settings.currency,
            date: today(),
            due: f.get("due"),
            description: f.get("description"),
          }),
        );
      }
      if (type === "payment")
        commit((s) =>
          recordPayment(s, {
            invoiceId: invoice.id,
            amount: Math.round(Number(f.get("amount")) * 100),
            date: f.get("date"),
            method: f.get("method"),
            admin: f.get("admin"),
            reference: f.get("reference"),
            verified: f.has("verified"),
            split: f.has("split"),
          }),
        );
      if (type === "void" || type === "reverse") {
        const reason = f.get("reason").trim();
        if (!reason) throw Error("Enter a reason for this correction.");
        const correct = type === "void" ? voidInvoice : reversePayment;
        commit((s) => correct(s, modal.id, { reason, by: "You" }));
      }
      if (type === "archive")
        commit((s) =>
          Object.assign(
            s.tenancies.find((t) => t.id === current.id),
            { archived: true, archivedAt: today() },
          ),
        );
      if (type === "renew") {
        if (f.get("start") <= current.end)
          throw Error(
            "The new tenancy must begin after the previous end date.",
          );
        const id = crypto.randomUUID();
        commit((s) => {
          const t = s.tenancies.find((t) => t.id === current.id);
          t.archived = true;
          t.archivedAt = today();
          const next = {
            ...t,
            id,
            start: f.get("start"),
            end: shiftMonths(f.get("start"), Number(f.get("term")) * 12),
            term: Number(f.get("term")),
            archived: false,
            previousId: t.id,
          };
          delete next.archivedAt;
          s.tenancies.push(next);
        });
        view({ id });
      }
    } catch (err) {
      setError(err.message);
    }
  }
  function Fields() {
    if (!modal) return null;
    const t = current;
    switch (modal.type) {
      case "room": {
        const unit = draft?.values ?? formValues("room", state, modal.id);
        const locations = [
          ...new Set(state.rooms.map((r) => r.location).filter(Boolean)),
        ].sort();
        return (
          <div className="space-y-5">
            <Field
              label="Location"
              name="location"
              required
              maxLength={100}
              defaultValue={unit.location}
              list="known-locations"
              placeholder="Choose or enter a location"
            />
            <datalist id="known-locations">
              {locations.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
            <Field label="Rental type">
              <Select name="kind" defaultValue={unit.kind}>
                {unitTypes.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </Select>
            </Field>
            <Field
              label="Unit name or number"
              name="name"
              required
              maxLength={100}
              defaultValue={unit.name}
            />
            <Field
              label="Notes"
              name="note"
              maxLength={200}
              defaultValue={unit.note}
            />
          </div>
        );
      }
      case "tenancy":
      case "edit": {
        const values =
          draft?.values ??
          (t
            ? formValues("edit", state, t.id)
            : { roomId: modal.id, start: today(), term: 1, frequency: "year" });
        const taken = (r) =>
          active.some((a) => a.roomId === r.id && a.id !== t?.id);
        // Runs only when the start or term changes, so an agreed end date that
        // differs from the term is otherwise kept.
        const followTerm = (e) => {
          const { start, term, end } = e.currentTarget.form.elements;
          if (end) end.value = termEnd(start.value, Number(term.value));
        };
        return (
          <>
            {!live && (
              <p className="form-note mb-5">
                Demo workspace. Use fictional contact details.
              </p>
            )}
            <div className="form-grid">
              <Field label="Rental unit">
                <Select name="roomId" defaultValue={values.roomId}>
                  {state.rooms
                    .filter((r) => r.id === values.roomId || !taken(r))
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {unitLabel(r)}
                        {taken(r) && " (taken)"}
                      </option>
                    ))}
                </Select>
              </Field>
              <Field
                label="Tenant name"
                name="name"
                required
                maxLength={80}
                defaultValue={values.name}
              />
              <Field
                label="Email"
                name="email"
                type="email"
                defaultValue={values.email}
              />
              <Field label="Phone" name="phone" defaultValue={values.phone} />
              <Field
                label="Start date"
                type="date"
                name="start"
                required
                defaultValue={values.start}
                onChange={followTerm}
              />
              <Field label="Tenancy term">
                <Select
                  name="term"
                  defaultValue={values.term}
                  onChange={followTerm}
                >
                  {[1, 2, 3].map((n) => (
                    <option key={n} value={n}>
                      {n} year{n > 1 ? "s" : ""}
                    </option>
                  ))}
                </Select>
              </Field>
              {t && (
                <Field
                  label="End date"
                  name="end"
                  type="date"
                  required
                  defaultValue={values.end}
                />
              )}
              <Field
                label={`Rent amount (${state.settings.currency})`}
                name="rent"
                type="number"
                required
                min="0.01"
                step="0.01"
                defaultValue={values.rent}
              />
              <Field label="Rent applies per">
                <Select name="frequency" defaultValue={values.frequency}>
                  {["year", "month", "tenancy"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <p className="form-note mt-5">
              {t
                ? "Changing the start date or term updates the end date. You can still adjust it."
                : "The end date follows the start date and term. You can edit it later."}
            </p>
          </>
        );
      }
      case "invoice":
        return (
          <div className="space-y-5">
            <Notice>
              An invoice requests payment. It does not confirm funds were
              received.
            </Notice>
            <Field label="Tenancy">
              <Select
                name="tenancyId"
                value={invoiceTenant}
                onChange={(e) => setInvoiceTenant(e.target.value)}
              >
                {active.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {room(t)}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="form-grid">
              <Field
                key={invoiceTenant}
                label={`Amount (${state.settings.currency})`}
                name="amount"
                type="number"
                min="0.01"
                step="0.01"
                required
                defaultValue={
                  active.find((t) => t.id === invoiceTenant)?.rent / 100
                }
              />
              <Field
                label="Due date"
                name="due"
                type="date"
                required
                defaultValue={today()}
              />
            </div>
            <Field
              label="Description / rental period"
              name="description"
              required
              defaultValue="Rent"
              maxLength={200}
            />
          </div>
        );
      case "payment":
        return (
          <div className="space-y-5">
            <Notice>
              <strong>
                {invoice.name} · {invoice.number}
              </strong>
              <br />
              Outstanding:{" "}
              {money(balance(invoice, state.payments), invoice.currency)}.
              Verify receipt in the external account first.
            </Notice>
            <div className="form-grid">
              <Field
                label={`Amount received (${invoice.currency})`}
                name="amount"
                type="number"
                min="0.01"
                max={balance(invoice, state.payments) / 100}
                step="0.01"
                required
                defaultValue={balance(invoice, state.payments) / 100}
              />
              <Field
                label="Received date"
                name="date"
                type="date"
                required
                max={today()}
                defaultValue={today()}
              />
              <Field label="Payment method">
                <Select name="method">
                  <option>Bank transfer</option>
                  <option>Mobile money</option>
                </Select>
              </Field>
              <Field label="Verified by">
                <Select
                  name="admin"
                  disabled={!!live}
                  defaultValue={live?.initial.actor.name || "You"}
                >
                  {state.settings.admins.map((a) => (
                    <option key={a.name}>{a.name}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field
              label="External transaction reference"
              name="reference"
              required
              maxLength={120}
            />
            <label className="check-row">
              <input
                className="accent-[#285d46]"
                type="checkbox"
                name="verified"
                required
              />
              I checked the external account and verified that these funds were
              received.
            </label>
            <label className="check-row">
              <input
                className="accent-[#285d46]"
                type="checkbox"
                name="split"
              />
              This same transfer also paid another invoice that is already
              recorded.
            </label>
          </div>
        );
      case "void":
      case "reverse": {
        const voiding = modal.type === "void";
        return (
          <div className="space-y-5">
            <Notice>
              {voiding
                ? `${invoice.number} for ${invoice.name} will no longer be owed. It stays in your records, marked void.`
                : `${payment.receipt} for ${money(payment.amount, docInvoice.currency)} will be marked reversed and the amount becomes outstanding again. No money is moved.`}
            </Notice>
            <Field
              label="Reason for this correction"
              name="reason"
              required
              maxLength={200}
            />
            <label className="check-row">
              <input
                type="checkbox"
                name="confirmed"
                required
                className="accent-[#285d46]"
              />
              I understand this cannot be undone.
            </label>
          </div>
        );
      }
      case "archive":
        return (
          <div className="space-y-5">
            <p className="form-note">
              Archive {t.name} and make {room(t)} available? Contacts, invoices
              and receipts stay in the archive.
            </p>
            <label className="check-row">
              <input
                type="checkbox"
                name="confirmed"
                required
                className="accent-[#285d46]"
              />
              I confirm this tenant has departed.
            </label>
          </div>
        );
      case "renew": {
        const next = new Date(t.end + "T12:00:00Z");
        next.setUTCDate(next.getUTCDate() + 1);
        return (
          <div className="space-y-5">
            <p className="form-note">
              The current tenancy is archived with its invoices and receipts. A
              new tenancy keeps contact details and rent.
            </p>
            <Field
              label="New start date"
              name="start"
              type="date"
              required
              defaultValue={next.toISOString().slice(0, 10)}
            />
            <Field label="New term">
              <Select name="term">
                {[1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    {n} year{n > 1 ? "s" : ""}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        );
      }
      default:
        return null;
    }
  }
  return (
    <>
      <aside className="app-sidebar">
        <div className="flex items-center gap-2.5 px-2">
          <div className="brand-icon">
            <Building2 className="size-5" />
          </div>
          <span className="brand-name">
            RentKeep<span className="text-[#5f8a4d]">.</span>
          </span>
        </div>
        <div className="org-switch">
          <div className="bg-[#f1f4ed] text-[#798969] rounded-md p-2">
            <Building2 className="size-4" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold">P&O Enterprise</p>
            <p className="text-xs text-muted-foreground mt-1">Rental workspace</p>
          </div>
        </div>
        <div className="nav-caption">Workspace</div>
        <nav aria-label="Main navigation">
          {nav.map(([k, Icon, label]) => (
            <button
              key={k}
              className={"nav-item " + (page === k ? "active" : "")}
              onClick={() => navigate(k)}
              aria-current={page === k ? "page" : undefined}
            >
              <Icon />
              {label}
              {k === "reminders" && alerts.length > 0 && (
                <span className="ml-auto text-xs bg-[#f2e9d6] text-[#7a5a1e] rounded px-1.5 py-0.5">
                  {alerts.length}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="p-4 bg-[#f7f9f4] rounded-lg border border-[#e8eddf] mb-5">
            <div className="flex gap-2 text-sm font-medium text-muted-foreground">
              <Info className="size-3.5" />
              {live ? "Family workspace" : "Demo workspace"}
            </div>
            <p className="text-xs leading-5 text-muted-foreground mt-2">
              {live
                ? "Shared records · Ghana"
                : "Fictional records · This browser only"}
            </p>
          </div>
          <div className="flex items-center gap-3 border-t pt-5 px-2">
            <Avatar className="size-8">
              <AvatarFallback className="text-xs bg-[#eaf0e4] text-muted-foreground">
                PO
              </AvatarFallback>
            </Avatar>
            <div>
              <p className="text-sm font-medium">
                {live?.initial.actor.name || "Family team"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">Administrators</p>
            </div>
          </div>
        </div>
      </aside>
      <div className="app-shell">
        <header className="topbar">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Building2 className="size-4" />
            <span className="desktop-only">Workspace</span>
            <ChevronRight className="size-3 desktop-only" />
            <span className="font-medium text-[#52674a]">
              {nav.find((n) => n[0] === page)[2]}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="desktop-only text-sm text-muted-foreground">
              {date(today())}
            </span>
            <span className={live ? "desktop-only" : undefined}>
              <Pill tone={live ? "" : "amber"}>
                {live ? "Shared workspace" : "Fictional demo"}
              </Pill>
            </span>
            {live && (
              <Button variant="ghost" size="sm" onClick={live.signOut}>
                Sign out
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              aria-label="View reminders"
              onClick={() => navigate("reminders")}
              className="size-8 relative"
            >
              <Bell className="size-4" />
              {alerts.length > 0 && (
                <span className="absolute top-1 right-1.5 size-1.5 rounded-full bg-[#c8ac6b]" />
              )}
            </Button>
          </div>
        </header>
        <main className="workspace">
          {(warning || syncError) && (
            <div className="mb-6">
              <Notice>{warning || syncError}</Notice>
            </div>
          )}
          {selected
            ? Detail()
            : page === "overview"
              ? (
                  <Overview
                    state={state}
                    preferences={preferences}
                    canEnableDevice={canEnableDevice}
                    onShow={show}
                    onView={(id) => view({ id })}
                    onNavigate={navigate}
                    onStep={startStep}
                    onHideGuide={() => {
                      remember({ hidden: true });
                      toast.info("You can show the guide again from Settings.");
                    }}
                  />
                )
              : page === "rooms"
                ? Rooms()
                : page === "payments"
                  ? Payments()
                  : page === "reminders"
                    ? Reminders()
                    : Settings()}
          <footer className="footer-note">
            {live
              ? "RentKeep for P&O Enterprise · Shared workspace · Ghana"
              : "RentKeep for P&O Enterprise · Demo records stay in this browser."}
          </footer>
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {nav.map(([k, Icon, label]) => (
          <button
            key={k}
            className={page === k ? "active" : ""}
            aria-current={page === k ? "page" : undefined}
            onClick={() => navigate(k)}
          >
            <Icon />
            {k === "rooms" ? "Locations" : label}
          </button>
        ))}
      </nav>
      <Welcome
        open={!preferences.welcomed && !modal}
        name={preferences.name}
        isNew={!state.rooms.length}
        onFinish={({ name, start }) => {
          remember({ welcomed: true, name });
          if (start && !state.rooms.length) show("room");
        }}
      />
      <Dialog
        open={!!modal}
        onOpenChange={(open) => {
          // A save in progress still has to report back to this form.
          if (!open && !saving) setModal(null);
        }}
      >
        <DialogContent className="sm:max-w-[560px] max-h-[90dvh] overflow-y-auto p-6 gap-5">
          <DialogHeader>
            <DialogTitle className="text-xl tracking-tight">
              {modal?.type === "room" && modal.id
                ? "Edit unit"
                : forms[modal?.type]?.title}
            </DialogTitle>
            <DialogDescription>
              {modal?.hint || forms[modal?.type]?.description}
            </DialogDescription>
          </DialogHeader>
          {["document", "receipt"].includes(modal?.type) ? (
            <>
              {docContent}
              <div className="form-actions flex-wrap">
                {modal.type === "document" &&
                  canVoid(docInvoice, state.payments) && (
                    <Button
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => show("void", docInvoice.id)}
                    >
                      Void invoice
                    </Button>
                  )}
                {modal.type === "receipt" && !payment.reversedAt && (
                  <Button
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => show("reverse", payment.id)}
                  >
                    Reverse payment
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={async () => {
                    const { renderToStaticMarkup } = await import(
                      "react-dom/server"
                    );
                    download(
                      (payment?.receipt || docInvoice.number) + ".html",
                      `<!doctype html><html><head><meta charset="utf-8"><title>RentKeep document</title><style>body{font:15px system-ui;max-width:700px;margin:40px auto;padding:20px;color:#24372d}h1{font-size:28px}p{line-height:1.7}hr{border:0;border-top:1px solid #ddd;margin:25px 0}</style></head><body>${renderToStaticMarkup(docContent)}</body></html>`,
                      "text/html",
                    );
                  }}
                >
                  <Download />
                  HTML
                </Button>
                <Button onClick={() => window.print()}>
                  <Printer />
                  Print / Save PDF
                </Button>
              </div>
            </>
          ) : (
            <form key={draft?.revision} onSubmit={submit}>
              {Fields()}
              {error && (
                <p role="alert" className="form-error">
                  {error}
                </p>
              )}
              <div className="form-actions">
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setModal(null)}
                >
                  Cancel
                </Button>
                <Button disabled={saving} type="submit">
                  {saving ? "Saving…" : forms[modal?.type]?.submit}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
      {docContent &&
        createPortal(
          <div className="print-only">{docContent}</div>,
          document.body,
        )}
      <Toaster richColors position="top-center" />
    </>
  );
}
function Receipt({ invoice: i, payment: p, state, live }) {
  const cancelled = p
    ? p.reversedAt && ["Reversed", p.reversedAt, p.reversalReason]
    : i.voidedAt && ["Void", i.voidedAt, i.voidReason];
  return (
    <article className="receipt-paper">
      <p className="quiet">P&O Enterprise</p>
      <h1>{p ? "Payment receipt" : "Invoice"}</h1>
      {!live && <Pill tone="amber">Fictional demo document</Pill>}
      {cancelled && (
        <p style={{ color: "#a33a2c", fontWeight: 600 }}>
          {cancelled[0].toUpperCase()} · {date(cancelled[1])} · {cancelled[2]}
        </p>
      )}
      <p className="quiet mt-4">
        {p?.receipt || i.number} · {date(p?.date || i.date)}
      </p>
      <hr className="receipt-rule" />
      <p className="quiet">{p ? "Received from" : "Bill to"}</p>
      <h2 className="text-lg font-semibold mt-1">{i.name}</h2>
      <p className="quiet mt-3">
        {i.room}
        <br />
        {i.description}
      </p>
      <p style={{ fontSize: 32, fontWeight: 600, margin: "25px 0" }}>
        {money(p?.amount || i.amount, i.currency)}
      </p>
      {p ? (
        <>
          <p className="quiet">
            Method: {p.method}
            <br />
            Reference: {p.reference}
            <br />
            Receipt recorded by: {adminLabel(p.admin)}
            <br />
            Invoice: {i.number}
          </p>
          <p className="text-sm mt-4">
            {cancelled
              ? "This payment was reversed. This document is not proof of payment."
              : "Administrator confirmed receipt of funds externally."}
          </p>
        </>
      ) : (
        <>
          <p className="quiet">
            Due: {date(i.due)}
            <br />
            Outstanding: {money(balance(i, state.payments), i.currency)}
          </p>
          <p className="text-sm font-semibold mt-4">
            This invoice is not proof of payment.
          </p>
        </>
      )}
      <hr className="receipt-rule" />
      <p className="quiet">
        {live ? "P&O Enterprise · Ghana" : "Fictional demonstration document."}
      </p>
    </article>
  );
}
