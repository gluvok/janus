import { PrinterIcon } from "@hugeicons/core-free-icons";
import type { SessionUser } from "@/stores/use-user-store";
import { formatDateTime } from "@/lib/utils";
import { ReceiptRolePill } from "./role-pill";
import { ReceiptIcon } from "./section";

/** Every page's footer: when and by whom it was printed, and the page count, on one line. */
export function ReceiptPageFooter({
  printedAt,
  printedBy,
  page,
  totalPages,
}: {
  printedAt: string;
  printedBy: SessionUser | null;
  page: number;
  totalPages: number;
}) {
  return (
    // One line, so every part shares a single centre line; the slip's header already names it.
    <div className="mt-auto pt-3 border-t border-[#cfccbf] flex items-center justify-between gap-6 font-sans text-2xs leading-4 text-[#5f6558]">
      <div className="flex items-center gap-1 min-w-0 whitespace-nowrap">
        <ReceiptIcon icon={PrinterIcon} />
        <span>Printed {formatDateTime(printedAt)}</span>
        {printedBy && (
          <>
            <span aria-hidden>&middot;</span>
            <span>By</span>
            <span className="font-semibold text-[#1f241d] truncate">{printedBy.name}</span>
            {printedBy.username && <span>@{printedBy.username}</span>}
            <ReceiptRolePill
              role={printedBy.role}
              className="gap-0.5 px-1 py-px text-3xs leading-none [&_svg]:size-2.5"
            />
          </>
        )}
      </div>
      <div className="flex items-center gap-1 shrink-0 whitespace-nowrap">
        <span>Computer-generated slip</span>
        <span aria-hidden>&middot;</span>
        <span>
          Page <strong className="font-bold text-[#1f241d]">{page}</strong> of{" "}
          <strong className="font-bold text-[#1f241d]">{totalPages}</strong>
        </span>
      </div>
    </div>
  );
}
