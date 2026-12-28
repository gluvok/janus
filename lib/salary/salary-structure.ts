import type { Salary } from "../schemas/letters.ts";
import { incomeTax, roundToTen, standardDeduction } from "./income-tax.ts";

export interface SalaryRow {
  label: string;
  yearly: number;
  monthly: number;
}

interface YearlyAmount {
  label: string;
  yearly: number;
}

const percentOf = (amount: number, percent: number) => Math.round((amount * percent) / 100);

/**
 * Adds monthly amounts in whole rupees. Each is the difference between two rounded running
 * totals, so the monthly column adds up to the monthly total exactly.
 */
function withMonthly(amounts: YearlyAmount[]): SalaryRow[] {
  let runningTotal = 0;
  return amounts.map(({ label, yearly }) => {
    const before = Math.round(runningTotal / 12);
    runningTotal += yearly;
    return { label, yearly, monthly: Math.round(runningTotal / 12) - before };
  });
}

function payComponents(salary: Salary) {
  const basic = percentOf(salary.ctc, salary.basic_percent);
  if (salary.regime === "new") return { basic, hra: 0, leaveTravel: 0 };
  // Each is capped at what is left of the CTC, which rounding up could pass by a rupee.
  const hra = Math.min(percentOf(basic, salary.hra_percent), salary.ctc - basic);
  const leaveTravel = Math.min(
    percentOf(basic, salary.leave_travel_percent),
    salary.ctc - basic - hra,
  );
  return { basic, hra, leaveTravel };
}

/** The least of the HRA paid, the rent above a tenth of basic pay, and a share of basic pay. */
function hraExemption(basic: number, hra: number, yearlyRent: number, isMetro: boolean): number {
  const rentAboveTenth = Math.max(0, yearlyRent - basic / 10);
  return Math.floor(Math.min(hra, rentAboveTenth, percentOf(basic, isMetro ? 50 : 40)));
}

/** What comes off the pay before tax. Leave travel is taxed until a trip is claimed. */
function deductions(salary: Salary, basic: number, hra: number): YearlyAmount[] {
  const standard = {
    label: "Standard deduction",
    yearly: Math.min(salary.ctc, standardDeduction(salary.regime)),
  };
  if (salary.regime === "new") return [standard];
  const claimed = [
    {
      label: "House rent allowance exemption",
      yearly: hraExemption(basic, hra, salary.monthly_rent * 12, salary.is_metro_rent),
    },
    { label: "Savings and investments (80C)", yearly: salary.savings },
    { label: "Health insurance (80D)", yearly: salary.health_insurance },
    { label: "Home loan interest", yearly: salary.home_loan_interest },
  ];
  return [standard, ...claimed.filter(({ yearly }) => yearly > 0)];
}

/** A salary's breakup, estimated tax and take-home for a full year, in whole rupees. */
export function salaryStructure(salary: Salary) {
  const { ctc, regime } = salary;
  const { basic, hra, leaveTravel } = payComponents(salary);
  const earnings = [
    { label: "Basic pay", yearly: basic },
    { label: "House rent allowance", yearly: hra },
    { label: "Leave travel allowance", yearly: leaveTravel },
    { label: "Special allowance", yearly: ctc - basic - hra - leaveTravel },
  ];

  const taxDeductions = deductions(salary, basic, hra);
  const deducted = taxDeductions.reduce((sum, { yearly }) => sum + yearly, 0);
  const taxableIncome = roundToTen(Math.max(0, ctc - deducted));
  const tax = incomeTax(taxableIncome, regime);
  const [takeHome, taxRow] = withMonthly([
    { label: "Estimated take-home pay", yearly: ctc - tax },
    { label: "Estimated income tax", yearly: tax },
  ]);

  return {
    earnings: withMonthly(earnings.filter(({ yearly }) => yearly > 0)),
    gross: { label: "Gross pay (CTC)", yearly: ctc, monthly: Math.round(ctc / 12) },
    taxDeductions,
    taxableIncome,
    tax: taxRow,
    takeHome,
  };
}
