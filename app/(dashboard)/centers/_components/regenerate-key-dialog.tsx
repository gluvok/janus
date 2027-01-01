"use client";

import { AlertCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Callout } from "@/components/dialogs/callout";
import { ConfirmActionDialog } from "@/components/dialogs/confirm-action-dialog";
// Not loaded on demand: a failed download would lose a key that has already replaced the old one.
import { OneTimeSecretDialog } from "@/components/dialogs/one-time-secret-dialog";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import { http } from "@/lib/http";
import type { Center, RegeneratedCenterKey } from "@/lib/schemas/centers";
import { factorySlug } from "@/lib/schemas/onboarding";

/**
 * Replaces the key a center’s scale uploads with. Only its digest is stored, so a lost or stolen
 * key can’t be looked up: an admin makes a new one, shown once.
 */
export function RegenerateKeyDialog({
  open,
  onOpenChange,
  center,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  center: Center;
  onSuccess: () => void;
}) {
  const newKey = useRetainedDialog<string>();

  const regenerate = async () => {
    const res = await http.post<{ data: RegeneratedCenterKey }>("/api/centers/api-key", {
      id: center.id,
    });
    newKey.show(res.data.data.api_key);
    onSuccess();
  };

  return (
    <>
      <ConfirmActionDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Regenerate Device Key"
        description={`A new key for “${center.name}” replaces the current one, and appears only once.`}
        icon={RefreshIcon}
        confirmLabel="Regenerate Device Key"
        confirmBusyLabel="Regenerating…"
        errorTitle="Couldn’t Regenerate Key"
        errorToastTitle="Regeneration Failed"
        errorFallback="Couldn’t regenerate the device key. Try again in a moment."
        errorNoReply="No reply came back, so the key may already have been replaced. Regenerate it again to be sure."
        onConfirm={regenerate}
      >
        <Callout
          icon={AlertCircleIcon}
          iconClassName="text-warning"
          tone="warning"
          className="text-xs/relaxed"
        >
          The current key stops working right away. This center’s scale stops uploading until it has
          the new key.
        </Callout>
      </ConfirmActionDialog>

      {newKey.value !== null ? (
        <OneTimeSecretDialog
          open={newKey.open}
          onOpenChange={newKey.setOpen}
          title="New Device Key"
          description={
            <>Enter this key on the computer at “{center.name}” that uploads its scale readings.</>
          }
          noun="device key"
          label="x-api-key"
          secret={newKey.value}
          fileName={`${factorySlug(center.name) || `center_${center.id}`}_device_key.txt`}
        />
      ) : null}
    </>
  );
}
