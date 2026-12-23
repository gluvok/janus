import { expect, test } from "vitest";
import { incomeTax, type TaxRegime } from "@/lib/salary/income-tax";
import { formatRupees, numberInWords } from "@/lib/salary/rupees";
import { salaryStructure } from "@/lib/salary/salary-structure";
import type { Salary } from "@/lib/schemas/letters";

const newSalary = (ctc: number): Salary => ({ regime: "new", ctc, basic_percent: 50 });
const oldSalary = (ctc: number, overrides: Partial<Extract<Salary, { regime: "old" }>> = {}) => ({
  regime: "old" as const,
  ctc,
  basic_percent: 50,
  hra_percent: 50,
  leave_travel_percent: 10,
  monthly_rent: 0,
  is_metro_rent: false,
  savings: 0,
  health_insurance: 0,
  home_loan_interest: 0,
  ...overrides,
});

// Worked out by hand from the rates, apart from this code.
test.each<[TaxRegime, number, number]>([
  ["new", 6_00_000, 0],
  ["new", 12_75_000, 0],
  ["new", 12_85_000, 10_400],
  ["new", 13_00_000, 26_000],
  ["new", 13_50_000, 74_100],
  ["new", 25_00_000, 3_19_800],
  ["new", 51_00_000, 11_49_200],
  ["new", 60_00_000, 15_52_980],
  ["new", 2_05_00_000, 71_15_680],
  ["new", 2_20_00_000, 80_04_750],
  ["new", 1_03_12_500, 31_70_900],
  ["old", 5_50_000, 0],
  ["old", 6_00_000, 23_400],
  ["old", 12_75_000, 1_87_200],
  ["old", 25_00_000, 5_69_400],
  ["old", 60_00_000, 18_27_540],
  ["old", 2_20_00_000, 83_16_750],
  ["old", 5_20_00_000, 2_12_84_250],
])("%s regime: a salary of %i is taxed %i", (regime, ctc, tax) => {
  const salary = regime === "new" ? newSalary(ctc) : oldSalary(ctc);
  expect(salaryStructure(salary).tax.yearly).toBe(tax);
});

// Where marginal relief on the surcharge stops, as published for these rates.
test.each<[TaxRegime, number]>([
  ["new", 51_61_194],
  ["new", 1_01_96_947],
  ["new", 2_08_92_800],
  ["old", 51_95_896],
  ["old", 1_02_14_695],
  ["old", 2_09_30_000],
  ["old", 5_30_17_827],
])("%s regime: surcharge relief ends at an income of %i", (regime, end) => {
  const gain = (from: number) => incomeTax(from + 10_000, regime) - incomeTax(from, regime);
  // Under relief every extra rupee is taxed away, and past it only the slab rate is.
  expect(gain(end - 20_000)).toBe(10_400);
  expect(gain(end + 100)).toBeLessThan(5_000);
});

test("the new regime has no HRA or leave travel, and the old one does", () => {
  const labels = (salary: Salary) => salaryStructure(salary).earnings.map((row) => row.label);
  expect(labels(newSalary(12_00_000))).toEqual(["Basic pay", "Special allowance"]);
  expect(labels(oldSalary(12_00_000))).toEqual([
    "Basic pay",
    "House rent allowance",
    "Leave travel allowance",
    "Special allowance",
  ]);
});

test.each([
  ["the rent above a tenth of basic", { monthly_rent: 20_000 }, 1_80_000],
  ["40% of basic outside the listed cities", { monthly_rent: 40_000 }, 2_40_000],
  ["half of basic in them", { monthly_rent: 40_000, is_metro_rent: true }, 3_00_000],
  ["the HRA paid", { monthly_rent: 40_000, hra_percent: 20 }, 1_20_000],
])("the HRA exemption is limited to %s", (_, overrides, exemption) => {
  const { taxDeductions } = salaryStructure(oldSalary(12_00_000, overrides));
  expect(taxDeductions).toContainEqual({
    label: "House rent allowance exemption",
    yearly: exemption,
  });
});

test("the old regime's deductions lower the taxable income", () => {
  const { taxableIncome, tax } = salaryStructure(
    oldSalary(12_00_000, {
      monthly_rent: 20_000,
      savings: 1_50_000,
      health_insurance: 25_000,
      home_loan_interest: 2_00_000,
    }),
  );
  expect(taxableIncome).toBe(5_95_000);
  expect(tax.yearly).toBe(32_760);
});

test.each([1, 11, 9_99_999, 10_00_000, 12_34_567, 10_00_00_000])(
  "the columns of a CTC of %i add up to their totals",
  (ctc) => {
    const noAllowance = oldSalary(ctc, { hra_percent: 90 });
    for (const salary of [newSalary(ctc), oldSalary(ctc), noAllowance]) {
      const { earnings, gross, tax, takeHome } = salaryStructure(salary);
      for (const column of ["yearly", "monthly"] as const) {
        expect(earnings.reduce((sum, row) => sum + row[column], 0)).toBe(gross[column]);
        expect(takeHome[column] + tax[column]).toBe(gross[column]);
      }
      expect(earnings.every((row) => row.monthly >= 0)).toBe(true);
      expect(gross.monthly).toBe(Math.round(ctc / 12));
    }
  },
);

test.each([
  [0, "zero"],
  [21, "twenty-one"],
  [100, "one hundred"],
  [12_50_000, "twelve lakh fifty thousand"],
  [1_05_00_019, "one crore five lakh nineteen"],
  [10_00_00_000, "ten crore"],
])("%i in words is %s", (value, words) => {
  expect(numberInWords(value)).toBe(words);
});

test("rupees are whole and grouped in lakhs", () => {
  expect(formatRupees(12_34_567)).toBe("₹12,34,567");
});
