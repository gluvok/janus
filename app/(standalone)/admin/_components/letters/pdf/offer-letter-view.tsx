import { countOf } from "@/lib/count-of";
import { formatRupees, numberInWords } from "@/lib/salary/rupees";
import type { OfferLetter } from "@/lib/schemas/letters";
import {
  Addressee,
  CompanySignature,
  formatDay,
  LetterPage,
  LetterTitle,
  SignatureBlock,
  type LetterIssue,
} from "./letter-page";
import { SalaryAnnexure } from "./salary-annexure";

const TOTAL_PAGES = 3;

function offerTerms({ probation_months, notice_days, work_location }: OfferLetter) {
  return [
    {
      title: "Place of work",
      text: `You will be based at ${work_location}. The company may ask you to travel or to work from another place when the work needs it.`,
    },
    probation_months > 0 && {
      title: "Probation",
      text: `Your first ${countOf(probation_months, "month")} will be a probation period. The company will confirm your employment in writing at the end of it, or extend it if more time is needed.`,
    },
    {
      title: "Notice",
      text: `Either side may end the employment with ${countOf(notice_days, "day")} of written notice.`,
    },
    {
      title: "Conditions",
      text: "This offer depends on the documents and information you give us being true and complete. If something turns out to be wrong, you will have a chance to explain before the company acts on it.",
    },
    {
      title: "Confidentiality",
      text: "You will keep the company’s and its customers’ confidential information private, during your employment and after it ends.",
    },
    {
      title: "Work you create",
      text: "Software, designs, documents, and other work you create as part of your job belong to the company.",
    },
    {
      title: "Pay and tax",
      text: "Your pay is as set out in Annexure A. The company will deduct tax and any other amounts the law requires.",
    },
  ].filter((term) => term !== false);
}

function OfferPage({ issue, letter }: { issue: LetterIssue; letter: OfferLetter }) {
  const { company_name } = issue.letterhead;
  const ctc = letter.salary.ctc;
  return (
    <LetterPage issue={issue} page={1} totalPages={TOTAL_PAGES}>
      <Addressee name={letter.candidate_name} details={[letter.candidate_address]} />
      <LetterTitle>Offer of Employment: {letter.designation}</LetterTitle>
      <p>Dear {letter.candidate_name},</p>
      <p>
        We are pleased to offer you the full-time position of <strong>{letter.designation}</strong>
        {letter.department && ` in ${letter.department}`} at {company_name}, based at{" "}
        {letter.work_location}.
      </p>
      <p>
        Your joining date is <strong>{formatDay(letter.joining_date)}</strong>. Your yearly cost to
        company (CTC) will be <strong>{formatRupees(ctc)}</strong> (Rupees {numberInWords(ctc)}{" "}
        only). Annexure A gives the breakup and an estimate of your tax and take-home pay under the{" "}
        {letter.salary.regime} tax regime.
      </p>
      <p>
        The terms of the offer are on the next page. To accept, please sign and return a copy of
        this letter by <strong>{formatDay(letter.accept_by)}</strong>. The offer lapses if we have
        not received it by then.
      </p>
      <p>We look forward to working with you.</p>
      <CompanySignature letterhead={issue.letterhead} />
    </LetterPage>
  );
}

function TermsPage({ issue, letter }: { issue: LetterIssue; letter: OfferLetter }) {
  return (
    <LetterPage issue={issue} page={2} totalPages={TOTAL_PAGES}>
      <LetterTitle>Terms of the Offer</LetterTitle>
      <ol className="flex flex-col gap-2.5">
        {offerTerms(letter).map(({ title, text }, index) => (
          <li key={title} className="grid grid-cols-[1.5rem_1fr]">
            <span className="font-mono text-paper-muted">{index + 1}.</span>
            <span>
              <strong>{title}.</strong> {text}
            </span>
          </li>
        ))}
      </ol>
      {letter.other_terms ? (
        <div className="flex flex-col gap-1">
          <strong>Other terms</strong>
          <span className="whitespace-pre-line">{letter.other_terms}</span>
        </div>
      ) : null}
      <div className="flex flex-col gap-3 border-t border-paper-line pt-4">
        <span className="font-heading text-sm font-bold">Acceptance</span>
        <span>
          I accept this offer on the terms in this letter and Annexure A, and will join on{" "}
          {formatDay(letter.joining_date)}.
        </span>
        <SignatureBlock heading="Signed" name={letter.candidate_name} detail="Date:" />
      </div>
    </LetterPage>
  );
}

export function OfferLetterView({ issue, letter }: { issue: LetterIssue; letter: OfferLetter }) {
  return (
    <div className="flex flex-col gap-6">
      <OfferPage issue={issue} letter={letter} />
      <TermsPage issue={issue} letter={letter} />
      <LetterPage issue={issue} page={3} totalPages={TOTAL_PAGES}>
        <SalaryAnnexure name={letter.candidate_name} salary={letter.salary} />
      </LetterPage>
    </div>
  );
}
