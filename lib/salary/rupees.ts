const wholeRupeeFormat = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const indianNumberFormat = new Intl.NumberFormat("en-IN");

export function formatRupees(rupees: number): string {
  return wholeRupeeFormat.format(rupees);
}

export function formatIndianNumber(value: number): string {
  return indianNumberFormat.format(value);
}

const ONES =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");

const SCALES: Array<[size: number, name: string]> = [
  [1_00_00_000, "crore"],
  [1_00_000, "lakh"],
  [1000, "thousand"],
  [100, "hundred"],
];

/** A whole number in words, in lakhs and crores: 1250000 is "twelve lakh fifty thousand". */
export function numberInWords(value: number): string {
  if (value < 20) return ONES[value];
  if (value < 100) {
    const tens = TENS[Math.floor(value / 10) - 2];
    return value % 10 ? `${tens}-${ONES[value % 10]}` : tens;
  }
  const [size, name] = SCALES.find(([scale]) => value >= scale) ?? SCALES[SCALES.length - 1];
  const leading = `${numberInWords(Math.floor(value / size))} ${name}`;
  const rest = value % size;
  return rest ? `${leading} ${numberInWords(rest)}` : leading;
}
