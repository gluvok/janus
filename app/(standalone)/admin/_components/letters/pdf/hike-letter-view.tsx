import { formatRupees } from "@/lib/salary/rupees";
import type { HikeLetter } from "@/lib/schemas/letters";
import { formatNumber } from "@/lib/utils";
import { EmployeeAddressee } from "./employee-addressee";
import {
  CompanySignature,
  formatDay,
  LetterPage,
  LetterTitle,
  type LetterIssue,
} from "./letter-page";
import { SalaryAnnexure } from "./salary-annexure";

const TOTAL_PAGES = 2;

function PayChange({ currentCtc, newCtc }: { currentCtc: number; newCtc: number }) {
  const increase = newCtc - currentCtc;
  const percent = Math.round((increase / currentCtc) * 10_000) / 100;
  const figures = [
    { label: "Current yearly CTC", value: formatRupees(currentCtc) },
    { label: "Increase", value: `${formatRupees(increase)} (${formatNumber(percent)}%)` },
    { label: "New yearly CTC", value: formatRupees(newCtc) },
  ];
  return (
    <div className="grid grid-cols-3 divide-x divide-paper-line rounded-lg border border-paper-edge bg-paper py-3">
      {figures.map(({ label, value }) => (
        <div key={label} className="flex flex-col px-4">
          <span className="text-[11px] text-paper-muted">{label}</span>
          <span className="font-mono font-semibold">{value}</span>
        </div>
      ))}
    </div>
  );
}

export function HikeLetterView({ issue, letter }: { issue: LetterIssue; letter: HikeLetter }) {
  return (
    <div className="flex flex-col gap-6">
      <LetterPage issue={issue} page={1} totalPages={TOTAL_PAGES}>
        <EmployeeAddressee employee={letter} />
        <LetterTitle>Revision of Your Salary</LetterTitle>
        <p>Dear {letter.employee_name},</p>
        <p>
          We are pleased to tell you that your salary has been revised with effect from{" "}
          <strong>{formatDay(letter.effective_date)}</strong>.
        </p>
        <PayChange currentCtc={letter.current_ctc} newCtc={letter.salary.ctc} />
        {letter.new_designation && (
          <p>
            Your job title from the same date is <strong>{letter.new_designation}</strong>.
          </p>
        )}
        {letter.note && <p className="whitespace-pre-line">{letter.note}</p>}
        <p>
          Annexure A gives the new breakup and an estimate of your tax and take-home pay under the{" "}
          {letter.salary.regime} tax regime. All other terms of your employment stay the same.
        </p>
        <p>Thank you for your work, and congratulations.</p>
        <CompanySignature letterhead={issue.letterhead} />
      </LetterPage>
      <LetterPage issue={issue} page={2} totalPages={TOTAL_PAGES}>
        <SalaryAnnexure name={letter.employee_name} salary={letter.salary} />
      </LetterPage>
    </div>
  );
}
