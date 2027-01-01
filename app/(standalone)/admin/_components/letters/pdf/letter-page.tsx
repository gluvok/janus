import type * as React from "react";
import { parseISO } from "date-fns";
import { ReceiptBranding } from "@/components/weighment-receipt/sections/branding";
import { ReceiptPage } from "@/components/weighment-receipt/views/receipt-page";
import type { Letterhead } from "@/lib/schemas/letters";

/** What every letter view gets: whose letter it is, its number, and when it was made. */
export interface LetterIssue {
  letterhead: Letterhead;
  number: string;
  issuedAt: Date;
}

const DAY_FORMAT = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/**
 * A "yyyy-MM-dd" day in en-IN, e.g. 1 April 2026. parseISO reads it as local midnight, so the
 * day can't drift.
 */
export const formatDay = (day: string) => DAY_FORMAT.format(parseISO(day));

/** The details company law asks for on a business letter. */
function LetterFooter({
  letterhead,
  page,
  totalPages,
}: {
  letterhead: Letterhead;
  page: number;
  totalPages: number;
}) {
  const contact = [
    letterhead.cin && `CIN\u00A0${letterhead.cin}`,
    letterhead.phone,
    letterhead.email,
    letterhead.website,
  ].filter(Boolean);
  return (
    <div className="mt-auto flex items-end justify-between gap-6 border-t border-paper-edge pt-3 text-2xs leading-4 text-paper-muted">
      <div className="flex min-w-0 flex-col wrap-anywhere">
        <span translate="no" className="font-semibold text-paper-ink">
          {letterhead.company_name}
        </span>
        <span>Registered office: {letterhead.office_address}</span>
        <span>{contact.join(" · ")}</span>
      </div>
      <span className="shrink-0 font-mono">
        Page{"\u00A0"}
        {page} of {totalPages}
      </span>
    </div>
  );
}

/** One page of a letter. The colors are the slip’s literal hexes, as html2canvas needs. */
export function LetterPage({
  issue,
  page = 1,
  totalPages = 1,
  children,
}: {
  issue: LetterIssue;
  page?: number;
  totalPages?: number;
  children: React.ReactNode;
}) {
  return (
    <ReceiptPage>
      <div className="flex min-h-0 flex-1 flex-col gap-6 px-6 pt-4">
        <div className="flex items-center justify-between gap-4">
          <ReceiptBranding size={page > 1 ? "compact" : "default"} />
          <div className="flex shrink-0 flex-col items-end font-mono text-2xs leading-4 text-paper-muted">
            <span className="font-semibold text-paper-ink">
              {DAY_FORMAT.format(issue.issuedAt)}
            </span>
            <span translate="no">
              Ref.{"\u00A0"}
              {issue.number}
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-4 text-[13px] leading-[1.6] wrap-anywhere">
          {children}
        </div>
        <LetterFooter letterhead={issue.letterhead} page={page} totalPages={totalPages} />
      </div>
    </ReceiptPage>
  );
}

export function LetterTitle({ children }: { children: React.ReactNode }) {
  return (
    <span className="font-heading text-lg leading-tight font-bold tracking-tight text-balance">
      {children}
    </span>
  );
}

/** Who the letter is to, by name, with the details that identify them under it. */
export function Addressee({ name, details }: { name: string; details: string[] }) {
  return (
    <div className="flex flex-col">
      <span className="font-semibold">{name}</span>
      {details.filter(Boolean).map((detail) => (
        <span key={detail} className="whitespace-pre-line text-paper-muted">
          {detail}
        </span>
      ))}
    </div>
  );
}

/** Lines to sign on, with who signs under them. */
export function SignatureBlock({
  heading,
  name,
  detail,
}: {
  heading: string;
  name: string;
  detail: string;
}) {
  return (
    <div className="flex w-80 flex-col">
      <span>{heading}</span>
      <div className="mt-12 border-t border-paper-rule pt-1.5">
        <span className="block font-semibold">{name}</span>
        <span className="block text-paper-muted">{detail}</span>
      </div>
    </div>
  );
}

export function CompanySignature({ letterhead }: { letterhead: Letterhead }) {
  return (
    <SignatureBlock
      heading={`For ${letterhead.company_name}`}
      name={letterhead.signatory_name}
      detail={letterhead.signatory_title}
    />
  );
}
