
"use client";

import { useState } from "react";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";

const initialValues = {
  rent: "",
  agency: "",
  legal: "",
  caution: "",
  service: "",
  other: "",
};

type CostKey = keyof typeof initialValues;

const fields: {
  key: CostKey;
  label: string;
  description: string;
}[] = [
  { key: "rent", label: "Rent amount", description: "The rent requested by the landlord" },
  { key: "agency", label: "Agency fee", description: "Agent or letting fee, if applicable" },
  { key: "legal", label: "Legal fee", description: "Agreement and documentation fees" },
  { key: "caution", label: "Caution deposit", description: "Refundable deposit, if applicable" },
  { key: "service", label: "Service charge", description: "Maintenance or estate service fees" },
  { key: "other", label: "Other charges", description: "Any additional upfront costs" },
];

const formatNaira = (amount: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);

export default function CalculatorPage() {
  const [values, setValues] = useState(initialValues);

  const total = Object.values(values).reduce(
    (sum, value) => sum + (Number(value) || 0),
    0
  );

  const rent = Number(values.rent) || 0;
  const additionalCosts = total - rent;

  function updateValue(key: CostKey, value: string) {
    if (value !== "" && Number(value) < 0) return;

    setValues((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function resetCalculator() {
    setValues(initialValues);
  }

  async function copySummary() {
    const summary = [
      "TRP MOVE-IN COST ESTIMATE",
      "",
      ...fields.map(
        (field) =>
          `${field.label}: ${formatNaira(Number(values[field.key]) || 0)}`
      ),
      "",
      `Additional costs: ${formatNaira(additionalCosts)}`,
      `TOTAL MOVE-IN COST: ${formatNaira(total)}`,
      "",
      "This is an estimate. Confirm all charges before making payment.",
    ].join("\n");

    try {
      await navigator.clipboard.writeText(summary);
      alert("Cost breakdown copied successfully.");
    } catch {
      alert("Unable to copy. Please try again.");
    }
  }

  return (
    <>
      <Navbar />

      <main className="calculator-page">
        <div className="calculator-container">
          <header className="calculator-header">
            <span className="calculator-label">TRP RENTAL TOOLS</span>

            <h1>Move-in Cost Calculator</h1>

            <p>
              Know what you need before renting. Calculate your estimated
              upfront rental costs and plan your budget with confidence.
            </p>
          </header>

          <div className="calculator-layout">
            <section className="calculator-form-card">
              <div className="calculator-form-heading">
                <h2>Enter your rental costs</h2>
                <p>
                  Enter the amounts quoted to you in Nigerian naira.
                </p>
              </div>

              <div className="calculator-fields">
                {fields.map((field) => (
                  <div className="calculator-field" key={field.key}>
                    <label htmlFor={field.key}>{field.label}</label>

                    <div className="calculator-input-wrap">
                      <span className="calculator-currency">₦</span>

                      <input
                        id={field.key}
                        type="number"
                        min="0"
                        step="100"
                        value={values[field.key]}
                        onChange={(event) =>
                          updateValue(field.key, event.target.value)
                        }
                        placeholder="Enter amount"
                      />
                    </div>

                    <small>{field.description}</small>
                  </div>
                ))}
              </div>

              <div className="calculator-actions">
                <button
                  type="button"
                  className="calculator-reset-btn"
                  onClick={resetCalculator}
                >
                  Reset calculator
                </button>

                <button
                  type="button"
                  className="calculator-copy-btn"
                  onClick={copySummary}
                >
                  Copy cost breakdown
                </button>
              </div>
            </section>

            <aside className="calculator-summary">
              <span className="calculator-summary-label">
                YOUR ESTIMATED BUDGET
              </span>

              <h2>Move-in Summary</h2>

              <p className="calculator-summary-intro">
                Your estimated upfront rental expenses based on the amounts
                entered.
              </p>

              <div className="calculator-summary-rows">
                <div className="calculator-summary-row">
                  <span>Rent</span>
                  <strong>{formatNaira(rent)}</strong>
                </div>

                <div className="calculator-summary-row">
                  <span>Additional costs</span>
                  <strong>{formatNaira(additionalCosts)}</strong>
                </div>
              </div>

              <div className="calculator-total">
                <p>Total estimated move-in cost</p>
                <strong>{formatNaira(total)}</strong>
              </div>

              <div className="calculator-tip">
                <strong>Plan before you pay</strong>
                <p>
                  Always request a clear breakdown of charges and confirm
                  payment details with the legitimate property owner or
                  authorised agent before making any payment.
                </p>
              </div>

              <p className="calculator-disclaimer">
                This calculator provides an estimate only. Actual costs
                depend on the property, agreement and applicable charges.
              </p>
            </aside>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}
