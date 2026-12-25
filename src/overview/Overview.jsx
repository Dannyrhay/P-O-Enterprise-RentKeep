import React from "react";
import {
  AlertCircle,
  CalendarClock,
  ChevronRight,
  Plus,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, Heading, Surface } from "../components/workspace";
import { shortMoney } from "../format.js";
import { moneySummary, monthlyIncome, nextActions } from "../insights.js";
import { Checklist } from "../onboarding/Onboarding";
import { greeting, setupSteps } from "../onboarding/setup.js";
import { unitLabel } from "../domain.js";
import RecentActivity from "../activity/RecentActivity";
import IncomeChart from "./IncomeChart";
import "./overview.css";

const SHOWN_ACTIONS = 5;
const count = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const days = (n) => count(Math.abs(n), "day");

function headline(state, actions) {
  if (!state.rooms.length) return "Add your first unit to get started.";
  const overdue = actions.filter((a) => a.kind === "overdue").length;
  const renewals = actions.filter((a) => a.action === "renew").length;
  const parts = [
    overdue && count(overdue, "overdue invoice"),
    renewals && count(renewals, "tenancy to renew", "tenancies to renew"),
  ].filter(Boolean);
  return parts.length
    ? `You have ${parts.join(" and ")}.`
    : "No overdue invoices and no renewals waiting.";
}

function describe({ kind, days: left, amount, currency }) {
  const owes = amount && shortMoney(amount, currency);
  if (kind === "overdue") return `Owes ${owes}, ${days(left)} overdue`;
  if (kind === "due")
    return `Owes ${owes}, due ${left ? `in ${days(left)}` : "today"}`;
  if (kind === "ended") return `Tenancy ended ${days(left)} ago`;
  return `Tenancy ends ${left ? `in ${days(left)}` : "today"}`;
}

const icons = {
  overdue: AlertCircle,
  ended: AlertCircle,
  renewal: CalendarClock,
  due: Wallet,
};

function StatCard({ label, value, note, tone = "", onClick }) {
  return (
    <button type="button" className={`figure-card ${tone}`} onClick={onClick}>
      <span className="figure-label">
        {label}
        <ChevronRight aria-hidden="true" />
      </span>
      <span className="figure-value">{value}</span>
      <span className="figure-note">{note}</span>
    </button>
  );
}

function NextSteps({ actions, onShow, onView, onNavigate }) {
  const rest = actions.slice(SHOWN_ACTIONS);
  const open = (a) =>
    a.action === "renew" ? onView(a.target) : onShow("document", a.target);
  return (
    <Surface title="Do this next" data-tour="next">
      {actions.slice(0, SHOWN_ACTIONS).map((a) => {
        const Icon = icons[a.kind];
        return (
          <div className="next-row" key={a.id}>
            <span className={`next-icon ${a.kind}`} aria-hidden="true">
              <Icon />
            </span>
            <button
              type="button"
              className="next-text"
              onClick={() => open(a)}
            >
              <span className="person-name">{a.name}</span>
              <span
                className={`next-detail ${a.days < 0 ? "is-late" : ""}`}
              >
                {describe(a)}
              </span>
              <span className="quiet">{a.place}</span>
            </button>
            <Button
              variant="outline"
              size="sm"
              aria-label={`${a.action === "renew" ? "Renew tenancy for" : "Record payment from"} ${a.name}`}
              onClick={() => onShow(a.action, a.target)}
            >
              {a.action === "renew" ? "Renew" : "Record payment"}
            </Button>
          </div>
        );
      })}
      {rest.length > 0 && (
        <div className="next-more">
          <span>{rest.length} more</span>
          {rest.some((a) => a.action === "renew") && (
            <button type="button" onClick={() => onNavigate("reminders")}>
              All renewals
            </button>
          )}
          {rest.some((a) => a.action === "payment") && (
            <button
              type="button"
              onClick={() => onNavigate("payments", "unpaid")}
            >
              All invoices
            </button>
          )}
        </div>
      )}
      {!actions.length && (
        <Empty title="Nothing waiting">
          Overdue rent and tenancies that end soon will show here.
        </Empty>
      )}
    </Surface>
  );
}

function Units({ rooms, tenants, onShow, onView, onNavigate }) {
  const locations = [...new Set(rooms.map((r) => r.location || ""))].sort();
  return (
    <Surface
      title="Your units"
      action={
        <Button variant="ghost" size="sm" onClick={() => onNavigate("rooms")}>
          Manage units
        </Button>
      }
    >
      {rooms.length ? (
        <div className="unit-map">
          {locations.map((location) => (
            <div key={location}>
              <h3 className="unit-place">
                {location || "Location not assigned"}
              </h3>
              <div className="unit-tiles">
                {rooms
                  .filter((r) => (r.location || "") === location)
                  .map((r) => {
                    const tenant = tenants.find((t) => t.roomId === r.id);
                    return (
                      <button
                        type="button"
                        key={r.id}
                        className={`unit-tile ${tenant ? "" : "vacant"}`}
                        aria-label={`${unitLabel(r)}, ${tenant ? `rented by ${tenant.name}` : "available, add a tenant"}`}
                        onClick={() =>
                          tenant ? onView(tenant.id) : onShow("tenancy", r.id)
                        }
                      >
                        <span>{r.name}</span>
                        <small>{tenant ? tenant.name : "Available"}</small>
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty
          title="No units yet"
          action={<Button onClick={() => onShow("room")}>Add unit</Button>}
        >
          Add each room, apartment or shop that you rent out.
        </Empty>
      )}
    </Surface>
  );
}

/**
 * @param {object} props
 * @param {object} props.state shared records
 * @param {object} props.preferences what this device remembers about the guide
 * @param {boolean} props.canEnableDevice reminders can be sent to this device
 * @param {(type: string, id?: string) => void} props.onShow opens a form or document
 * @param {(tenancyId: string) => void} props.onView opens a tenancy
 * @param {(page: string, invoices?: string) => void} props.onNavigate
 * @param {(id: string) => void} props.onStep starts a set-up step
 * @param {() => void} props.onHideGuide
 * @param {{ api: Function, person: string }} [props.activity] change history, when shared
 */
export default function Overview({
  state,
  preferences,
  canEnableDevice,
  onShow,
  onView,
  onNavigate,
  onStep,
  onHideGuide,
  activity,
}) {
  const summary = moneySummary(state);
  const actions = nextActions(state);
  const tenants = state.tenancies.filter((t) => !t.archived);
  const occupied = new Set(tenants.map((t) => t.roomId)).size;
  const { currency } = summary;
  const hasUnits = state.rooms.length > 0;
  return (
    <>
      <Heading
        title={greeting(new Date().getHours(), preferences.name)}
        description={headline(state, actions)}
      >
        <Button onClick={() => onShow(hasUnits ? "tenancy" : "room")}>
          <Plus />
          {hasUnits ? "Add tenant" : "Add unit"}
        </Button>
      </Heading>
      {!preferences.hidden && (
        <Checklist
          steps={setupSteps(state, preferences, canEnableDevice)}
          onStep={onStep}
          onHide={onHideGuide}
        />
      )}
      <div className="money-grid">
        <IncomeChart
          months={monthlyIncome(state)}
          currency={currency}
          onOpenPayments={() => onNavigate("payments")}
        />
        <div className="figure-stack" data-tour="money">
          <StatCard
            label="Overdue"
            tone={summary.overdue ? "is-overdue" : ""}
            value={shortMoney(summary.overdue, currency)}
            note={
              summary.overdueCount
                ? count(summary.overdueCount, "invoice") + " past the due date"
                : summary.hasOtherCurrency
                  ? `Nothing in ${currency} is late`
                  : "Nothing is late"
            }
            onClick={() => onNavigate("payments", "overdue")}
          />
          <StatCard
            label="Still owed"
            value={shortMoney(summary.owed, currency)}
            note={
              summary.owedCount
                ? count(summary.owedCount, "unpaid invoice") +
                  (summary.overdueCount ? ", overdue included" : "")
                : "No unpaid invoices"
            }
            onClick={() => onNavigate("payments", "unpaid")}
          />
          <StatCard
            label="Units occupied"
            value={`${occupied} of ${state.rooms.length}`}
            note={
              hasUnits
                ? `${state.rooms.length - occupied} available`
                : "No units yet"
            }
            onClick={() => onNavigate("rooms")}
          />
        </div>
      </div>
      {summary.hasOtherCurrency && (
        <p className="form-note mb-6">
          These totals are in {currency} only. Invoices in other currencies are
          in Payments.
        </p>
      )}
      <div className="dashboard-grid">
        <NextSteps
          actions={actions}
          onShow={onShow}
          onView={onView}
          onNavigate={onNavigate}
        />
        <Units
          rooms={state.rooms}
          tenants={tenants}
          onShow={onShow}
          onView={onView}
          onNavigate={onNavigate}
        />
      </div>
      {activity && <RecentActivity {...activity} state={state} />}
    </>
  );
}
