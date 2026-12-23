import type { RelievingLetter } from "@/lib/schemas/letters";
import { EmployeeAddressee } from "./employee-addressee";
import {
  CompanySignature,
  formatDay,
  LetterPage,
  LetterTitle,
  type LetterIssue,
} from "./letter-page";

export function RelievingLetterView({
  issue,
  letter,
}: {
  issue: LetterIssue;
  letter: RelievingLetter;
}) {
  return (
    <LetterPage issue={issue}>
      <EmployeeAddressee employee={letter} />
      <LetterTitle>Relieving Letter</LetterTitle>
      <p>Dear {letter.employee_name},</p>
      <p>
        We refer to your resignation dated <strong>{formatDay(letter.resignation_date)}</strong>,
        which the company has accepted. You are relieved of your duties as {letter.designation} at{" "}
        {issue.letterhead.company_name} from the close of work on{" "}
        <strong>{formatDay(letter.last_working_day)}</strong>.
      </p>
      {letter.is_handover_complete && (
        <p>
          You have completed the handover of your work and returned the company&apos;s property.
        </p>
      )}
      <p>
        Your final dues will be settled separately, within the time the law allows. Your duty to
        keep the company&apos;s and its customers&apos; information confidential continues after you
        leave.
      </p>
      <p>Thank you for your work with us. We wish you success in the future.</p>
      <CompanySignature letterhead={issue.letterhead} />
    </LetterPage>
  );
}
