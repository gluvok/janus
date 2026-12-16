import { PrinterIcon } from "@hugeicons/core-free-icons";
import type { SessionUser } from "@/stores/use-user-store";
import { formatDateTime } from "@/lib/utils";
import { ReceiptRolePill } from "./role-pill";
import { ReceiptIcon } from "./section";

/** Every page's footer: the slip's name, when and by whom it was printed, and the page count. */
export function ReceiptPageFooter({
  label,
  printedAt,
  printedBy,
  page,
  totalPages,
}: {
  label: string;
  printedAt: string;
  printedBy: SessionUser | null;
  page: number;
  totalPages: number;
}) {
  return (
    <div className="mt-auto pt-3 border-t border-[#cfccbf] flex items-center justify-between gap-3 text-2xs text-[#5f6558]">
      <span className="font-heading font-semibold text-[#4a6741] whitespace-nowrap">{label}</span>
      <div className="flex flex-col items-center gap-1 min-w-0">
        <span className="flex items-center gap-1">
          <ReceiptIcon icon={PrinterIcon} />
          Printed {formatDateTime(printedAt)} &bull; Computer-generated slip
        </span>
        {printedBy && (
          <span className="flex items-center gap-1 whitespace-nowrap">
            <span>by</span>
            <span className="font-mono">#{printedBy.id}</span>
            <span className="font-semibold text-[#1f241d]">{printedBy.name}</span>
            {printedBy.username && <span className="font-mono">@{printedBy.username}</span>}
            <ReceiptRolePill role={printedBy.role} />
          </span>
        )}
      </div>
      <div className="flex items-center gap-1 font-mono tabular-nums text-[#5f6558] whitespace-nowrap">
        <span>Page</span>
        <strong className="text-[#1f241d] font-bold">{page}</strong>
        <span>of</span>
        <strong className="text-[#1f241d] font-bold">{totalPages}</strong>
      </div>
    </div>
  );
}
