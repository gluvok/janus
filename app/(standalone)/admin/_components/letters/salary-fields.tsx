import { useController, useWatch, type Control } from "react-hook-form";
import { Invoice01Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import { SegmentedToggle } from "@/components/layout/segmented-toggle";
import type { TaxRegime } from "@/lib/salary/income-tax";
import { formatRupees } from "@/lib/salary/rupees";
import { salaryStructure } from "@/lib/salary/salary-structure";
import { salarySchema, type SalaryFormValues } from "@/lib/schemas/letters";
import { CheckboxField, NumberField } from "../shared/form-fields";
import { FormSection } from "../shared/form-section";

const REGIME_OPTIONS = [
  { value: "new", label: "New regime", icon: SparklesIcon },
  { value: "old", label: "Old regime", icon: Invoice01Icon },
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

/** The offer and hike forms both hold `salary`; react-hook-form can't narrow its Control to it. */
const salaryControl = <T extends SalaryForm>(control: Control<T>) =>
  control as unknown as Control<SalaryForm>;

function RegimeToggle({ control }: { control: Control<SalaryForm> }) {
  const { field } = useController({ control, name: "salary.regime" });
  return (
    <SegmentedToggle<TaxRegime, (typeof REGIME_OPTIONS)[number]>
      value={field.value}
      onValueChange={field.onChange}
      options={REGIME_OPTIONS}
      ariaLabel="Tax regime"
      className="w-full max-w-xs"
      itemClassName="flex-1 text-xs"
      renderLabel={(option) => <span>{option.label}</span>}
    />
  );
}

/** What lowers the tax in the old regime; the new one allows none of it. */
function OldRegimeDeductions({ control }: { control: Control<SalaryForm> }) {
  return (
    <FormSection title="Old regime deductions">
      <p className="text-xs text-muted-foreground">
        For the tax estimate. Leave at 0 what the person hasn&apos;t declared.
      </p>
      <div className="grid items-start gap-2.5 sm:grid-cols-2">
        <NumberField
          control={control}
          name="salary.monthly_rent"
          label="Rent a month (₹)"
          description="What the person pays for their home."
        />
        <NumberField
          control={control}
          name="salary.savings"
          label="80C savings a year (₹)"
          description="Up to ₹1,50,000."
        />
        <NumberField
          control={control}
          name="salary.health_insurance"
          label="Health insurance a year (₹)"
          description="₹25,000 for family and ₹25,000 for parents; ₹50,000 each for seniors."
        />
        <NumberField
          control={control}
          name="salary.home_loan_interest"
          label="Home loan interest a year (₹)"
          description="Up to ₹2,00,000 for a home they live in."
        />
      </div>
      <CheckboxField
        control={control}
        name="salary.is_metro_rent"
        label="Rents in Mumbai, Delhi, Kolkata, Chennai, Bengaluru, Hyderabad, Pune or Ahmedabad"
      />
    </FormSection>
  );
}

/** The annexure's main figures as they are typed. */
export function SalarySummary<T extends SalaryForm>({ control }: { control: Control<T> }) {
  const salary = useWatch({ control: salaryControl(control), name: "salary" });
  const { data } = salarySchema.safeParse(salary);
  const structure = data && salaryStructure(data);
  const figures = [
    { label: "Gross a month", row: structure?.gross },
    { label: "Tax a month", row: structure?.tax },
    { label: "Take-home a month", row: structure?.takeHome },
  ];
  return (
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
                  ? "font-heading text-sm font-bold break-words tabular-nums text-foreground sm:text-base lg:text-lg"
                  : "text-sm font-semibold break-words tabular-nums text-foreground sm:text-base lg:text-xs lg:font-medium"
              }
            >
              {row ? formatRupees(row.monthly) : "–"}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function SalaryFields<T extends SalaryForm>({
  control: letterControl,
  title,
  ctcLabel,
}: {
  control: Control<T>;
  title: string;
  ctcLabel: string;
}) {
  const control = salaryControl(letterControl);
  const isOldRegime = useWatch({ control, name: "salary.regime" }) === "old";

  return (
    <>
      <FormSection title={title}>
        <RegimeToggle control={control} />
        <div className="grid items-start gap-2.5 sm:grid-cols-2 @xl:grid-cols-4">
          <NumberField
            control={control}
            name="salary.ctc"
            label={ctcLabel}
            placeholder="e.g. 600000"
          />
          <NumberField
            control={control}
            name="salary.basic_percent"
            label="Basic pay (% of CTC)"
            step="any"
            inputMode="decimal"
            description="Labour codes count at least 50% of pay as wages."
          />
          {isOldRegime && (
            <>
              <NumberField
                control={control}
                name="salary.hra_percent"
                label="HRA (% of basic)"
                step="any"
                inputMode="decimal"
              />
              <NumberField
                control={control}
                name="salary.leave_travel_percent"
                label="Leave travel (% of basic)"
                step="any"
                inputMode="decimal"
              />
            </>
          )}
        </div>
      </FormSection>
      {isOldRegime && <OldRegimeDeductions control={control} />}
    </>
  );
}
