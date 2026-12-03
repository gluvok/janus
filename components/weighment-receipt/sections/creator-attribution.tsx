import { UserEdit01Icon } from "@hugeicons/core-free-icons";
import type { UserRole } from "@/lib/schemas/users";
import type { ManualWeighment } from "@/lib/schemas/weighments";
import { cn } from "@/lib/utils";
import { ReceiptRolePill } from "./role-pill";
import { ReceiptIcon } from "./section";

export interface CreatorMeta {
  id: number;
  name: string;
  username: string;
  role: UserRole;
}

export function CreatorAttribution({
  creator,
  withDivider = false,
}: {
  creator: CreatorMeta;
  withDivider?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 min-w-0",
        withDivider && "mt-1.5 pt-1.5 border-t border-[#dfddd2]/80",
      )}
    >
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <div className="flex items-baseline gap-1 min-w-0">
          {/* The entry slip's "Recorded By" label carries this icon already. */}
          {withDivider && <ReceiptIcon icon={UserEdit01Icon} className="self-center" />}
          <span className="font-mono text-2xs text-[#5f6558] shrink-0">#{creator.id}</span>
          <span
            className={cn(
              "font-semibold text-[#1f241d] truncate",
              withDivider ? "text-2xs" : "text-xs",
            )}
          >
            {creator.name}
          </span>
        </div>
        <ReceiptRolePill role={creator.role} />
      </div>
      <span className="font-mono text-2xs text-[#5f6558] truncate">@{creator.username}</span>
    </div>
  );
}

/** Who recorded one of a manual weighment's two readings. */
export function weighmentCreator(weighment: ManualWeighment, direction: "in" | "out"): CreatorMeta {
  return {
    id: weighment[`${direction}_creator_id`],
    name: weighment[`${direction}_creator_name`],
    username: weighment[`${direction}_creator_username`],
    role: weighment[`${direction}_creator_role`],
  };
}
