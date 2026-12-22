import { ROLE_META } from "@/lib/roles";
import type { UserRole } from "@/lib/schemas/users";
import { cn } from "@/lib/utils";
import { ReceiptPill } from "./section";

const ROLE_HEX: Record<UserRole, string> = {
  admin: "#745063",
  manager: "#8c5e1a",
  operator: "#4a6741",
};

export function ReceiptRolePill({ role, className }: { role: UserRole; className?: string }) {
  return (
    <ReceiptPill
      icon={ROLE_META[role].icon}
      label={ROLE_META[role].label}
      hex={ROLE_HEX[role]}
      className={cn("px-1.5", className)}
    />
  );
}
