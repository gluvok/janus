"use client";

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, Key01Icon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/dialogs/callout";
import { ConfirmActionDialog } from "@/components/dialogs/confirm-action-dialog";
import { DialogIconBadge } from "@/components/dialogs/dialog-icon-badge";
import { useQueryClient } from "@tanstack/react-query";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import { http } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";
import type { Factory, RegeneratedApiKey } from "@/lib/schemas/factory";
import type { ClientSession } from "@/stores/session";
import { useFactoryStore } from "@/stores/use-factory-store";
// Not loaded on demand: by the time it is needed the old key is gone, and a failed download would
// lose the new one.
import { NewApiKeyDialog } from "./new-api-key-dialog";

/**
 * The factory’s key for /api/v1. Only its digest is stored, so a lost key can’t be shown again:
 * an admin regenerates it, and the new key is shown once.
 */
export function ApiKeySection({
  factory,
  disabled = false,
}: {
  factory: Factory;
  /** While the settings save: once saved they close, and would take a new key with them unseen. */
  disabled?: boolean;
}) {
  const queryClient = useQueryClient();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const newKey = useRetainedDialog<string>();

  const regenerate = async () => {
    const response = await http.post<{ data: RegeneratedApiKey }>("/api/factories/api-key");
    const { api_key, factory: updated } = response.data.data;
    useFactoryStore.getState().setFactory(updated);
    // The open Settings form reads the factory from the profile, so its Last Modified updates too.
    queryClient.setQueryData<ClientSession>(
      queryKeys.myProfile("settings"),
      (profile) => profile && { ...profile, factory: updated },
    );
    newKey.show(api_key);
  };

  return (
    <>
      <div className="flex items-center gap-2.5 rounded-lg border border-border/60 p-3.5 text-xs">
        <DialogIconBadge icon={Key01Icon} iconClassName="size-3.5" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-medium text-foreground">API Key</span>
          <span className="text-2xs text-muted-foreground">
            For systems reading <code translate="no">/api/v1</code>. Regenerate if you’ve lost it.
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 shrink-0 gap-1.5 text-xs"
          disabled={disabled}
          onClick={() => setIsConfirmOpen(true)}
        >
          <HugeiconsIcon
            icon={RefreshIcon}
            className="size-3.5"
            data-icon="inline-start"
            aria-hidden="true"
          />
          Regenerate
        </Button>
      </div>

      <ConfirmActionDialog
        open={isConfirmOpen}
        onOpenChange={setIsConfirmOpen}
        title="Regenerate API Key"
        description="A new key replaces the current one, and appears only once."
        icon={RefreshIcon}
        confirmLabel="Regenerate API Key"
        confirmBusyLabel="Regenerating…"
        errorTitle="Couldn’t Regenerate Key"
        errorToastTitle="Regeneration Failed"
        errorFallback="Couldn’t regenerate the API key. Try again in a moment."
        errorNoReply="No reply came back, so the key may already have been replaced. Regenerate it again to be sure."
        onConfirm={regenerate}
      >
        <Callout
          icon={AlertCircleIcon}
          iconClassName="text-warning"
          tone="warning"
          className="text-xs/relaxed"
        >
          The current key stops working right away. Systems still sending it receive{" "}
          <span translate="no">401</span> errors until you update them.
        </Callout>
      </ConfirmActionDialog>

      {newKey.value !== null ? (
        <NewApiKeyDialog
          open={newKey.open}
          onOpenChange={newKey.setOpen}
          apiKey={newKey.value}
          factoryName={factory.name}
        />
      ) : null}
    </>
  );
}
