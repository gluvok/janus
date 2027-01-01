import { useController, useWatch } from "react-hook-form";
import { Invoice01Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import { SegmentedToggle } from "@/components/layout/segmented-toggle";
import type { TaxRegime } from "@/lib/salary/income-tax";
import { formatRupees } from "@/lib/salary/rupees";
import { salaryStructure } from "@/lib/salary/salary-structure";
import { salarySchema, type SalaryFormValues } from "@/lib/schemas/letters";
import { CheckboxField, NumberField } from "../shared/form-fields";
import { FormSection } from "../shared/form-section";
import { SettledStatus } from "../shared/settled-status";

const REGIME_OPTIONS = [
  { value: "new", label: "New Regime", icon: SparklesIcon },
  { value: "old", label: "Old Regime", icon: Invoice01Icon },
] as const;

export const DEFAULT_SALARY: SalaryFormValues = {
  regime: "new",
  ctc: Number.NaN,
  basic_percent: 50,
  hra_percent: 50,
  leave_travel_percent: 10,
  monthly_rent: 0,
  is_metro_rent: false,
  savings: 0,
  health_insurance: 0,
  home_loan_interest: 0,
};

interface SalaryForm {
  salary: SalaryFormValues;
}

export const SALARY_REVALIDATE_TARGETS = {
  "salary.regime": ["salary.basic_percent"],
  "salary.hra_percent": ["salary.basic_percent"],
  "salary.leave_travel_percent": ["salary.basic_percent"],
} as const;

function RegimeToggle() {
  const { field } = useController<SalaryForm, "salary.regime">({ name: "salary.regime" });
  return (
    <SegmentedToggle<TaxRegime, (typeof REGIME_OPTIONS)[number]>
      value={field.value}
      onValueChange={field.onChange}
      options={REGIME_OPTIONS}
      ariaLabel="Tax regime"
      className="w-full max-w-xs"
      itemClassName="flex-1 text-xs"
    />
  );
}

/** What lowers the tax in the old regime; the new one allows none of it. */
function OldRegimeDeductions() {
  return (
    <FormSection title="Old Regime Deductions">
      <p className="text-xs text-muted-foreground">
        For the tax estimate. Leave at 0 anything the employee hasn’t declared.
      </p>
      <div className="grid items-start gap-2.5 sm:grid-cols-2">
        <NumberField<SalaryForm>
          name="salary.monthly_rent"
          label="Rent per Month (₹)"
          description="What the employee pays for their home."
        />
        <NumberField<SalaryForm>
          name="salary.savings"
          label="80C Savings per Year (₹)"
          description="Up to ₹1,50,000."
        />
        <NumberField<SalaryForm>
          name="salary.health_insurance"
          label="Health Insurance per Year (₹)"
          description="₹25,000 for family and ₹25,000 for parents; ₹50,000 each for seniors."
        />
        <NumberField<SalaryForm>
          name="salary.home_loan_interest"
          label="Home Loan Interest per Year (₹)"
          description="Up to ₹2,00,000 for a home they live in."
        />
      </div>
      <CheckboxField<SalaryForm>
        name="salary.is_metro_rent"
        label="Rents in Mumbai, Delhi, Kolkata, Chennai, Bengaluru, Hyderabad, Pune, or Ahmedabad"
      />
    </FormSection>
  );
}

/** The annexure’s main figures as they are typed. */
export function SalarySummary() {
  const salary = useWatch<SalaryForm, "salary">({ name: "salary" });
  const { data } = salarySchema.safeParse(salary);
  const structure = data ? salaryStructure(data) : null;
  const figures = [
    { label: "Gross per Month", row: structure?.gross },
    { label: "Tax per Month", row: structure?.tax },
    { label: "Take-Home per Month", row: structure?.takeHome },
  ];
  return (
    <>
      <SettledStatus
        text={figures
          .flatMap(({ label, row }) => (row ? `${label} ${formatRupees(row.monthly)}` : []))
          .join(", ")}
      />
      <dl className="grid grid-cols-3 gap-3 lg:grid-cols-1 lg:gap-0 lg:divide-y lg:divide-border/80">
        {figures.map(({ label, row }, index) => {
          const isTakeHome = index === figures.length - 1;
          return (
            <div
              key={label}
              className={
                isTakeHome
                  ? "flex min-w-0 flex-col gap-0.5 lg:pt-2.5"
                  : "flex min-w-0 flex-col gap-0.5 lg:flex-row lg:items-center lg:justify-between lg:py-2 lg:first:pt-0"
              }
            >
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd
                className={
                  isTakeHome
                    ? "min-w-0 font-heading text-sm font-bold wrap-break-word tabular-nums text-foreground sm:text-base lg:text-lg"
                    : "min-w-0 text-sm font-semibold wrap-break-word tabular-nums text-foreground sm:text-base lg:text-xs lg:font-medium"
                }
              >
                {row ? formatRupees(row.monthly) : "–"}
              </dd>
            </div>
          );
        })}
      </dl>
    </>
  );
}

export function SalaryFields({ title, ctcLabel }: { title: string; ctcLabel: string }) {
  const isOldRegime = useWatch<SalaryForm, "salary.regime">({ name: "salary.regime" }) === "old";

  return (
    <>
      <FormSection title={title}>
        <RegimeToggle />
        <div className="grid items-start gap-2.5 sm:grid-cols-2 @xl:grid-cols-4">
          <NumberField<SalaryForm> name="salary.ctc" label={ctcLabel} placeholder="e.g. 600000…" />
          <NumberField<SalaryForm>
            name="salary.basic_percent"
            label="Basic Pay (% of CTC)"
            step="any"
            inputMode="decimal"
            description="Labor codes count at least 50% of pay as wages."
          />
          {isOldRegime ? (
            <>
              <NumberField<SalaryForm>
                name="salary.hra_percent"
                label="HRA (% of Basic)"
                step="any"
                inputMode="decimal"
              />
              <NumberField<SalaryForm>
                name="salary.leave_travel_percent"
                label="Leave Travel (% of Basic)"
                step="any"
                inputMode="decimal"
              />
            </>
          ) : null}
        </div>
      </FormSection>
      {isOldRegime ? <OldRegimeDeductions /> : null}
    </>
  );
}
