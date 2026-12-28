import { TAX_YEAR } from "@/lib/salary/income-tax";
import { formatRupees, numberInWords } from "@/lib/salary/rupees";
import { salaryStructure, type SalaryRow } from "@/lib/salary/salary-structure";
import type { Salary } from "@/lib/schemas/letters";
import { cn } from "@/lib/utils";
import { LetterTitle } from "./letter-page";

// Amounts are monospaced, as html2canvas ignores tabular-nums and their edges would not line up.
const ROW = "grid grid-cols-[1fr_8rem_8rem] gap-3 px-4 py-1.5";

function AnnexureRow({ row, isTotal = false }: { row: SalaryRow; isTotal?: boolean }) {
  return (
    <div
      className={cn(ROW, "border-t border-paper-line", isTotal && "bg-paper-band font-semibold")}
    >
      <span>{row.label}</span>
      <span className="text-right font-mono">{formatRupees(row.monthly)}</span>
      <span className="text-right font-mono">{formatRupees(row.yearly)}</span>
    </div>
  );
}

function TaxWorking({ structure }: { structure: ReturnType<typeof salaryStructure> }) {
  const lines = [
    { label: "Gross pay", amount: formatRupees(structure.gross.yearly) },
    ...structure.taxDeductions.map(({ label, yearly }) => ({
      label: `Less: ${label}`,
      amount: formatRupees(yearly),
    })),
    { label: "Taxable income", amount: formatRupees(structure.taxableIncome) },
    { label: "Income tax for the year, with cess", amount: formatRupees(structure.tax.yearly) },
  ];
  return (
    <div className="flex flex-col gap-1">
      <span className="font-heading font-semibold">How the tax is estimated</span>
      {lines.map(({ label, amount }) => (
        <div key={label} className="flex justify-between gap-4">
          <span className="text-paper-muted">{label}</span>
          <span className="shrink-0 text-right font-mono">{amount}</span>
        </div>
      ))}
    </div>
  );
}

export function SalaryAnnexure({ name, salary }: { name: string; salary: Salary }) {
  const structure = salaryStructure(salary);
  const regimeName = `${salary.regime} tax regime`;
  return (
    <>
      <div className="flex flex-col gap-1">
        <LetterTitle>Annexure A: Salary Breakup</LetterTitle>
        <span className="text-paper-muted">
          {name}, under the {regimeName}
        </span>
      </div>
      <div className="overflow-hidden rounded-lg border border-paper-edge">
        <div className={cn(ROW, "bg-paper-green font-heading font-semibold text-white")}>
          <span>Component</span>
          <span className="text-right">Monthly</span>
          <span className="text-right">Yearly</span>
        </div>
        {structure.earnings.map((row) => (
          <AnnexureRow key={row.label} row={row} />
        ))}
        <AnnexureRow row={structure.gross} isTotal />
        <AnnexureRow row={structure.tax} />
        <AnnexureRow row={structure.takeHome} isTotal />
      </div>
      <span>
        Yearly CTC in words: <strong>Rupees {numberInWords(salary.ctc)} only</strong>
      </span>
      <TaxWorking structure={structure} />
      <div className="flex flex-col gap-1 text-[11px] leading-4 text-paper-muted">
        <span>
          The CTC does not include a provident fund contribution. Tax and take-home pay are
          estimates and not terms of employment. They assume a full tax year at the {TAX_YEAR}{" "}
          rates, a resident under 60, and no other income.
        </span>
        <span>
          The tax deducted each month will follow the law in force and the regime and proofs given
          to the company. Other deductions required by law, if any, are not shown.
        </span>
        {salary.regime === "old" ? (
          <span>
            House rent allowance is paid in full, but its tax exemption and any deduction above
            other than the standard one need proof. Leave travel allowance is treated as taxable
            here until a trip is claimed.
          </span>
        ) : null}
      </div>
    </>
  );
}
