import React, { useState } from "react";
import { ArrowUpRight, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableHeader,
  TableHead,
  TableRow,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import {
  Empty,
  Heading,
  Notice,
  Person,
  Pill,
  Surface,
} from "../components/workspace";
import { adminLabel, balance, today } from "../domain.js";
import { date, money, shortMoney } from "../format.js";
import { filterInvoices, moneySummary } from "../insights.js";
import "./payments.css";

const statuses = [
  ["all", "All"],
  ["unpaid", "Unpaid"],
  ["overdue", "Overdue"],
  ["paid", "Paid"],
];
const nothingFound = {
  unpaid: "No unpaid invoices",
  overdue: "Nothing is overdue",
  paid: "No paid invoices yet",
};

function InvoiceStatus({ invoice, left }) {
  if (invoice.voidedAt) return <Pill tone="gray">Void</Pill>;
  if (!left) return <Pill>Paid</Pill>;
  const isLate = invoice.due < today();
  return (
    <Pill tone={isLate ? "red" : "amber"}>
      {left < invoice.amount
        ? isLate
          ? "Part paid, overdue"
          : "Part paid"
        : isLate
          ? "Overdue"
          : "Due"}
    </Pill>
  );
}

function InvoiceAction({ invoice, left, onShow }) {
  return left > 0 ? (
    <Button
      size="sm"
      variant="outline"
      onClick={() => onShow("payment", invoice.id)}
    >
      Record payment
    </Button>
  ) : (
    <Button
      size="sm"
      variant="ghost"
      onClick={() => onShow("document", invoice.id)}
    >
      View invoice
      <ArrowUpRight className="size-3.5" />
    </Button>
  );
}

/** A table on wide screens and a list on phones. */
export function InvoiceList({ state, items, onShow }) {
  const rows = items.map((invoice) => ({
    invoice,
    left: balance(invoice, state.payments),
  }));
  const title = (i) => (
    <button
      type="button"
      className="text-left"
      onClick={() => onShow("document", i.id)}
    >
      <span className="person-name block">{i.name}</span>
      <span className="quiet block">
        {i.number} · {i.room}
      </span>
    </button>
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
              <TableHead className="table-heading">Still owed</TableHead>
              <TableHead className="table-heading">Status</TableHead>
              <TableHead className="table-heading text-right pr-6">
                Action
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ invoice, left }) => (
              <TableRow key={invoice.id}>
                <TableCell className="pl-6 py-4">{title(invoice)}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {date(invoice.due)}
                </TableCell>
                <TableCell className="text-sm font-medium tabular-nums">
                  {money(left, invoice.currency)}
                </TableCell>
                <TableCell>
                  <InvoiceStatus invoice={invoice} left={left} />
                </TableCell>
                <TableCell className="pr-6 text-right">
                  <InvoiceAction invoice={invoice} left={left} onShow={onShow} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="mobile-invoices">
        {rows.map(({ invoice, left }) => (
          <div key={invoice.id} className="p-[18px] border-b last:border-b-0">
            <div className="flex justify-between items-start gap-3">
              {title(invoice)}
              <InvoiceStatus invoice={invoice} left={left} />
            </div>
            <div className="flex justify-between items-end mt-3 gap-3">
              <div>
                <div className="text-sm font-semibold tabular-nums">
                  {money(left, invoice.currency)}
                </div>
                <div className="quiet">Due {date(invoice.due)}</div>
              </div>
              <InvoiceAction invoice={invoice} left={left} onShow={onShow} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Receipts({ state, onShow }) {
  if (!state.payments.length)
    return (
      <Empty title="No payments yet">
        A receipt appears here each time you record a payment.
      </Empty>
    );
  const newestFirst = state.payments
    .toReversed()
    .toSorted((a, b) => b.date.localeCompare(a.date));
  return newestFirst.map((p) => {
    const invoice = state.invoices.find((i) => i.id === p.invoiceId);
    return (
      <div className="attention-row" key={p.id}>
        <Person
          name={invoice.name}
          sub={`${p.receipt} · ${date(p.date)} · Verified by ${adminLabel(p.admin)}`}
        />
        <div className="text-right">
          <p className="text-sm font-semibold tabular-nums mb-1">
            {money(p.amount, invoice.currency)}
          </p>
          {p.reversedAt && <Pill tone="gray">Reversed</Pill>}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onShow("receipt", p.id)}
          >
            View receipt
            <ArrowUpRight className="size-3" />
          </Button>
        </div>
      </div>
    );
  });
}

/** @param {{ state: object, initialStatus?: string, onShow: (type: string, id?: string) => void }} props */
export default function Payments({ state, initialStatus = "all", onShow }) {
  const [status, setStatus] = useState(initialStatus);
  const [query, setQuery] = useState("");
  const items = filterInvoices(state, { status, query });
  const { owed, overdue, collected, currency, hasOtherCurrency } =
    moneySummary(state);
  return (
    <>
      <Heading
        title="Invoices & payments"
        description="Create an invoice, check the money has arrived, then record it."
      >
        <Button data-tour="create-invoice" onClick={() => onShow("invoice")}>
          <Plus />
          Create invoice
        </Button>
      </Heading>
      <dl className="payment-totals">
        {[
          ["Still owed", owed],
          ["Overdue", overdue, overdue > 0 && "is-late"],
          ["Collected this month", collected],
        ].map(([label, amount, tone]) => (
          <div key={label} className={tone || undefined}>
            <dt>{label}</dt>
            <dd>{shortMoney(amount, currency)}</dd>
          </div>
        ))}
      </dl>
      {hasOtherCurrency && (
        <p className="form-note mb-4">These totals are in {currency} only.</p>
      )}
      <Notice>
        Payments happen outside RentKeep by bank transfer or mobile money. An
        invoice is a request for payment, never proof of receipt.
      </Notice>
      <Surface className="mt-6" title="Invoices">
        {state.invoices.length > 0 && (
          <div className="invoice-tools">
            <div className="segmented" role="group" aria-label="Show invoices">
              {statuses.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={status === value ? "selected" : ""}
                  aria-pressed={status === value}
                  onClick={() => setStatus(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="invoice-search">
              <Search aria-hidden="true" />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tenant, unit or number"
                aria-label="Search invoices"
              />
            </div>
          </div>
        )}
        {items.length > 0 && (
          <InvoiceList state={state} items={items} onShow={onShow} />
        )}
        {!items.length && !state.invoices.length && (
          <Empty title="No invoices yet">
            Create an invoice to show what a tenant owes and when.
          </Empty>
        )}
        {!items.length && state.invoices.length > 0 && (
          <Empty
            title={
              query.trim()
                ? `Nothing matches “${query.trim()}”`
                : nothingFound[status]
            }
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setStatus("all");
                  setQuery("");
                }}
              >
                Show all invoices
              </Button>
            }
          />
        )}
      </Surface>
      <Surface className="mt-6" title="Payments and receipts">
        <Receipts state={state} onShow={onShow} />
      </Surface>
    </>
  );
}
