import type * as React from "react";
import { PrinterIcon } from "@hugeicons/core-free-icons";
import type { User } from "@/lib/schemas/users";
import { formatDateTime } from "@/lib/utils";
import { ReceiptRolePill } from "./role-pill";
import { ReceiptIcon } from "./section";

/** The footer line of a page: details on the left, then `label` and the page count. */
export function PageFooterLine({
  label,
  page,
  totalPages,
  children,
}: {
  label: string;
  page: number;
  totalPages: number;
  children: React.ReactNode;
}) {
  return (
    // One line, so every part shares a single centre line; the page's header already names it.
    <div className="mt-auto pt-3 border-t border-paper-edge flex items-center justify-between gap-6 font-sans text-2xs leading-4 text-paper-muted">
      <div className="flex items-center gap-1 min-w-0 whitespace-nowrap">{children}</div>
      <div className="flex items-center gap-1 shrink-0 whitespace-nowrap">
        <span>{label}</span>
        <span aria-hidden>&middot;</span>
        <span className="tabular-nums">
          Page <strong className="font-bold text-paper-ink">{page}</strong> of{" "}
          <strong className="font-bold text-paper-ink">{totalPages}</strong>
        </span>
      </div>
    </div>
  );
}

/** Every slip page's footer: when and by whom it was printed, and the page count, on one line. */
export function ReceiptPageFooter({
  printedAt,
  printedBy,
  page,
  totalPages,
}: {
  printedAt: string;
  printedBy: User;
  page: number;
  totalPages: number;
}) {
  return (
    <PageFooterLine label="Computer-generated slip" page={page} totalPages={totalPages}>
      <ReceiptIcon icon={PrinterIcon} />
      <span className="tabular-nums">Printed {formatDateTime(printedAt)}</span>
      <span aria-hidden>&middot;</span>
      <span className="tabular-nums">By #{printedBy.id}</span>
      <span className="font-semibold text-paper-ink truncate">{printedBy.name}</span>
      <span>@{printedBy.username}</span>
      <ReceiptRolePill
        role={printedBy.role}
        className="gap-0.5 px-1 py-px text-3xs leading-none [&_svg]:size-2.5"
      />
    </PageFooterLine>
  );
}
