import type { ExperienceLetter } from "@/lib/schemas/letters";
import { servicePeriod } from "@/lib/service-period";
import {
  CompanySignature,
  formatDay,
  LetterPage,
  LetterTitle,
  type LetterIssue,
} from "./letter-page";

export function ExperienceLetterView({
  issue,
  letter,
}: {
  issue: LetterIssue;
  letter: ExperienceLetter;
}) {
  const { employee_name, employee_id, designation, department } = letter;
  return (
    <LetterPage issue={issue}>
      <LetterTitle>Experience Letter</LetterTitle>
      <p>To whom it may concern,</p>
      <p>
        This is to certify that <strong>{employee_name}</strong>
        {employee_id ? (
          <>
            {" "}
            (employee ID <span translate="no">{employee_id}</span>)
          </>
        ) : null}{" "}
        was employed with {issue.letterhead.company_name} from{" "}
        <strong>{formatDay(letter.joining_date)}</strong> to{" "}
        <strong>{formatDay(letter.last_working_day)}</strong>, a period of{" "}
        {servicePeriod(letter.joining_date, letter.last_working_day)}.
      </p>
      <p>
        The last position held was <strong>{designation}</strong>
        {department ? ` in ${department}` : null}.
      </p>
      {letter.duties ? (
        <div className="flex flex-col gap-1">
          <span>The main duties were:</span>
          <ul className="flex flex-col gap-1">
            {letter.duties
              .split("\n")
              .filter((duty) => duty.trim())
              .map((duty, index) => (
                <li key={index} className="grid grid-cols-[1rem_1fr]">
                  <span className="text-paper-green">•</span>
                  <span>{duty}</span>
                </li>
              ))}
          </ul>
        </div>
      ) : null}
      {letter.includes_conduct ? (
        <p>To the best of our knowledge, {employee_name}’s conduct during this time was good.</p>
      ) : null}
      <p>We wish {employee_name} success in the future.</p>
      <CompanySignature letterhead={issue.letterhead} />
    </LetterPage>
  );
}
