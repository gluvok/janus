import { CHANGE_ACTION_META } from "@/lib/record-types";
import type { ChangeAction } from "@/lib/schemas/changes";
import { ToneBadge } from "./tone-badge";

export function ChangeActionBadge({ action }: { action: ChangeAction }) {
  return <ToneBadge {...CHANGE_ACTION_META[action]} />;
}
