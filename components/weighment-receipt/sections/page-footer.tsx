import { PrinterIcon } from "@hugeicons/core-free-icons";
import type { User } from "@/lib/schemas/users";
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
  printedBy: User | null;
  page: number;
  totalPages: number;
}) {
  return (
    // Equal side columns keep the middle block on the page's centre; every line is h-4 so the
    // single-line sides sit on the same centre line as the two-line middle block.
    <div className="mt-auto pt-3 border-t border-[#cfccbf] grid grid-cols-[1fr_auto_1fr] items-center gap-3 font-sans text-2xs leading-4 text-[#5f6558]">
      <span className="h-4 flex items-center justify-self-start font-semibold text-[#4a6741] whitespace-nowrap">
        {label}
      </span>
      <div className="flex items-center gap-1.5 min-w-0">
        <ReceiptIcon icon={PrinterIcon} className="size-3.5" />
        <div className="flex flex-col items-center gap-1 min-w-0">
          <span className="h-4 flex items-center whitespace-nowrap">
            Printed {formatDateTime(printedAt)} &bull; Computer-generated slip
          </span>
          {printedBy && (
            <span className="h-4 flex items-center gap-1 whitespace-nowrap">
              <span>by</span>
              <span>#{printedBy.id}</span>
              <span className="font-semibold text-[#1f241d]">{printedBy.name}</span>
              <span>@{printedBy.username}</span>
              <ReceiptRolePill role={printedBy.role} />
            </span>
          )}
        </div>
      </div>
      <div className="h-4 flex items-center justify-self-end gap-1 whitespace-nowrap">
        <span>Page</span>
        <strong className="text-[#1f241d] font-bold">{page}</strong>
        <span>of</span>
        <strong className="text-[#1f241d] font-bold">{totalPages}</strong>
      </div>
    </div>
  );
}
