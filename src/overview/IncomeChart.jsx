import React, { useState } from "react";
import { ArrowRight } from "lucide-react";
import Street from "../components/Street";
import { money, monthName, shortMoney } from "../format.js";

const SMALLEST_BAR_PERCENT = 4;

/** Money received per month. Choosing a column shows that month's total. */
export default function IncomeChart({ months, currency, onOpenPayments }) {
  const [chosen, setChosen] = useState(null);
  const current = months.at(-1);
  const selected = months.find((m) => m.month === chosen) ?? current;
  const highest = Math.max(...months.map((m) => m.amount));
  const height = (amount) =>
    amount ? Math.max(SMALLEST_BAR_PERCENT, (amount / highest) * 100) : 0;
  return (
    <section
      className={highest > 0 ? "income" : "income is-empty"}
      aria-labelledby="income-title"
    >
      <div className="income-figure" aria-live="polite">
        <h2 id="income-title">
          {selected === current
            ? "Collected this month"
            : `Collected in ${monthName(selected.month, "long")}`}
        </h2>
        <p className="income-total">{shortMoney(selected.amount, currency)}</p>
      </div>
      {highest > 0 ? (
        <div className="income-columns" role="group" aria-label="Last 6 months">
          {months.map((m) => (
            <button
              key={m.month}
              type="button"
              className="income-column"
              aria-pressed={m === selected}
              aria-label={`${monthName(m.month, "long")}: ${money(m.amount, currency)}`}
              onClick={() => setChosen(m.month)}
            >
              <span className="income-tip" aria-hidden="true">
                {shortMoney(m.amount, currency)}
              </span>
              <span className="income-slot">
                <span
                  className="income-bar"
                  style={{ height: `${height(m.amount)}%` }}
                />
              </span>
              <span className="income-month">{monthName(m.month)}</span>
            </button>
          ))}
        </div>
      ) : (
        <>
          <p className="income-empty">
            No payments in the last six months. Each one you record adds to
            this chart.
          </p>
          <Street className="income-art" viewBox="452 48 690 312" />
        </>
      )}
      <div className="income-foot">
        {highest > 0 && (
          <details>
            <summary>View as table</summary>
            <table>
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col">Collected</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.month}>
                    <th scope="row">{monthName(m.month, "long")}</th>
                    <td>{money(m.amount, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
        <button type="button" className="income-link" onClick={onOpenPayments}>
          View payments
          <ArrowRight aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
