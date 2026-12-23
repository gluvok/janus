export type TaxRegime = "new" | "old";

/** The year the rates below are for. Check them all, and this, after each Budget. */
export const TAX_YEAR = "2026-27";

/** Income above `from` is charged at `rate` percent, up to the next slab. */
interface Band {
  from: number;
  rate: number;
}

interface RegimeRules {
  standardDeduction: number;
  slabs: Band[];
  /** Tax is waived up to `maxIncome`, by at most `maxAmount`. */
  rebate: { maxIncome: number; maxAmount: number; hasMarginalRelief: boolean };
  /** Percent of the tax, set by the highest band the income is above. */
  surcharge: Band[];
}

const SURCHARGE_BANDS: Band[] = [
  { from: 50_00_000, rate: 10 },
  { from: 1_00_00_000, rate: 15 },
  { from: 2_00_00_000, rate: 25 },
];

const CESS_RATE = 4;

/** Income-tax Act 2025: section 202 (new regime), 156 (rebate) and 19 (standard deduction). */
const RULES: Record<TaxRegime, RegimeRules> = {
  new: {
    standardDeduction: 75_000,
    slabs: [
      { from: 4_00_000, rate: 5 },
      { from: 8_00_000, rate: 10 },
      { from: 12_00_000, rate: 15 },
      { from: 16_00_000, rate: 20 },
      { from: 20_00_000, rate: 25 },
      { from: 24_00_000, rate: 30 },
    ],
    rebate: { maxIncome: 12_00_000, maxAmount: 60_000, hasMarginalRelief: true },
    surcharge: SURCHARGE_BANDS,
  },
  // The slabs for people under 60.
  old: {
    standardDeduction: 50_000,
    slabs: [
      { from: 2_50_000, rate: 5 },
      { from: 5_00_000, rate: 20 },
      { from: 10_00_000, rate: 30 },
    ],
    rebate: { maxIncome: 5_00_000, maxAmount: 12_500, hasMarginalRelief: false },
    surcharge: [...SURCHARGE_BANDS, { from: 5_00_00_000, rate: 37 }],
  },
};

export const standardDeduction = (regime: TaxRegime) => RULES[regime].standardDeduction;

/** The Act rounds both the income and the tax to the nearest ten rupees. */
export const roundToTen = (rupees: number) => Math.round(rupees / 10) * 10;

function slabTax(income: number, slabs: Band[]): number {
  return slabs.reduce((tax, { from, rate }, index) => {
    const to = slabs[index + 1]?.from ?? Infinity;
    return tax + (Math.max(0, Math.min(income, to) - from) * rate) / 100;
  }, 0);
}

function taxAfterRebate(income: number, { slabs, rebate }: RegimeRules): number {
  const tax = slabTax(income, slabs);
  if (income <= rebate.maxIncome) return Math.max(0, tax - rebate.maxAmount);
  // Just past the limit, the tax can't be more than the income past it.
  return rebate.hasMarginalRelief ? Math.min(tax, income - rebate.maxIncome) : tax;
}

function taxWithSurcharge(income: number, rules: RegimeRules): number {
  const tax = taxAfterRebate(income, rules);
  const band = rules.surcharge.findLast(({ from }) => income > from);
  if (!band) return tax;
  // Marginal relief: crossing into a band can't cost more than the income past its start.
  const limit = taxWithSurcharge(band.from, rules) + income - band.from;
  return Math.min((tax * (100 + band.rate)) / 100, limit);
}

/** A year's income tax in rupees, cess included, on `taxableIncome` after all deductions. */
export function incomeTax(taxableIncome: number, regime: TaxRegime): number {
  const beforeCess = taxWithSurcharge(roundToTen(taxableIncome), RULES[regime]);
  // Multiplied before dividing: 1.04 isn't exact, and would round some amounts down by ten.
  return roundToTen((beforeCess * (100 + CESS_RATE)) / 100);
}
