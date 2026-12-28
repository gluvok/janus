import { useQueryClient } from "@tanstack/react-query";
import { Delete02Icon, SquareLock02Icon } from "@hugeicons/core-free-icons";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import type { AppIcon } from "@/lib/icons";
import { queryKeys } from "@/lib/query-keys";

/** An action that drops something that can’t be brought back. */
export interface DiscardAction {
  title: string;
  description: string;
  label: string;
  busyLabel: string;
  icon: AppIcon;
  run: () => void;
}

/** A new factory’s admin password goes with its keys. */
export const keysLostMessage = (hasPassword: boolean) =>
  `The new API keys ${hasPassword ? "and the admin password " : ""}can’t be shown again. Download them first.`;

export function useAdminDiscard({
  hasCreatedUnsaved,
  hasAddedUnsaved,
  hasUnsavedForms,
  onLock,
  onAfterReset,
}: {
  hasCreatedUnsaved: boolean;
  hasAddedUnsaved: boolean;
  hasUnsavedForms: boolean;
  onLock: () => void;
  onAfterReset: () => void;
}) {
  const queryClient = useQueryClient();
  const dialog = useRetainedDialog<DiscardAction>();

  const confirmDiscard = (isLossy: boolean, next: DiscardAction) => {
    if (!isLossy) return next.run();
    dialog.show(next);
  };

  const confirmReset = (result: { isUnsaved: boolean; clear: () => void }, hasPassword: boolean) =>
    confirmDiscard(result.isUnsaved, {
      title: "Discard Unsaved API Keys?",
      description: keysLostMessage(hasPassword),
      label: "Discard Keys",
      busyLabel: "Discarding…",
      icon: Delete02Icon,
      run: () => {
        result.clear();
        onAfterReset();
      },
    });

  const confirmLock = () => {
    const losses = [
      (hasCreatedUnsaved || hasAddedUnsaved) && keysLostMessage(hasCreatedUnsaved),
      hasUnsavedForms && "Locking clears the quote, letter, or company details you started.",
    ].filter(Boolean);
    confirmDiscard(losses.length > 0, {
      title: "Lock Panel?",
      description: losses.join(" "),
      label: "Lock Panel",
      busyLabel: "Locking…",
      icon: SquareLock02Icon,
      run: () => {
        queryClient.removeQueries({ queryKey: queryKeys.adminFactories });
        onLock();
      },
    });
  };

  return { dialog, confirmReset, confirmLock };
}
