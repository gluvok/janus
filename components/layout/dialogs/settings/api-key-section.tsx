"use client";

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AlertCircleIcon,
  Copy01Icon,
  Download01Icon,
  Key01Icon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockHeader,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { Callout } from "@/components/dialogs/callout";
import { ConfirmActionDialog } from "@/components/dialogs/confirm-action-dialog";
import { IconDialogHeader } from "@/components/dialogs/icon-dialog-title";
import { copyToClipboard } from "@/components/data-table/row-actions/copy-to-clipboard";
import { useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";
import { downloadFile } from "@/lib/download-file";
import { factorySlug } from "@/lib/schemas/onboarding";
import type { Factory, RegeneratedApiKey } from "@/lib/schemas/factory";
import type { User } from "@/lib/schemas/users";
import { factoryStore } from "@/stores/use-factory-store";

/**
 * The factory's key for /api/v1. Only its digest is stored, so a lost key can't be shown again:
 * an admin regenerates it, and the new key is shown once.
 */
export function ApiKeySection({ factory }: { factory: Factory }) {
  const queryClient = useQueryClient();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isKeyOpen, setIsKeyOpen] = useState(false);
  // Kept after closing, so the key stays on screen while the dialog animates out.
  const [apiKey, setApiKey] = useState("");

  const regenerate = async () => {
    const response = await http.post<{ data: RegeneratedApiKey }>("/api/factories/api-key");
    const { api_key, factory: updated } = response.data.data;
    factoryStore.getState().setFactory(updated);
    // The open Settings form reads the factory from the profile, so its Last Modified updates too.
    queryClient.setQueryData<{ user: User; factory: Factory }>(
      queryKeys.me,
      (profile) => profile && { ...profile, factory: updated },
    );
    setApiKey(api_key);
    setIsKeyOpen(true);
  };

  return (
    <>
      <div className="flex items-center gap-2.5 rounded-lg border border-border/60 p-3.5 text-xs">
        <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary">
          <HugeiconsIcon icon={Key01Icon} className="size-3.5" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-medium text-foreground">API Key</span>
          <span className="text-2xs text-muted-foreground">
            For systems reading /api/v1. Lost it? Regenerate it.
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 shrink-0 gap-1.5 text-xs"
          onClick={() => setIsConfirmOpen(true)}
        >
          <HugeiconsIcon icon={RefreshIcon} className="size-3.5" data-icon="inline-start" />
          Regenerate
        </Button>
      </div>

      <ConfirmActionDialog
        open={isConfirmOpen}
        onOpenChange={setIsConfirmOpen}
        title="Regenerate API Key"
        description="A new key replaces the current one, and is shown only once."
        icon={RefreshIcon}
        confirmLabel="Regenerate"
        errorTitle="Couldn't Regenerate Key"
        errorToastTitle="Regeneration Failed"
        errorFallback="Failed to regenerate the API key."
        onConfirm={regenerate}
      >
        <Callout
          icon={AlertCircleIcon}
          iconClassName="text-warning"
          tone="warning"
          className="text-2xs/relaxed"
        >
          The current key stops working at once. Systems still sending it get 401 errors until they
          are given the new key.
        </Callout>
      </ConfirmActionDialog>

      <NewApiKeyDialog
        open={isKeyOpen}
        onOpenChange={setIsKeyOpen}
        apiKey={apiKey}
        factoryName={factory.name}
      />
    </>
  );
}

function NewApiKeyDialog({
  open,
  onOpenChange,
  apiKey,
  factoryName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  apiKey: string;
  factoryName: string;
}) {
  return (
    // Only Done closes it: a stray Escape or click outside would lose a key that can't be shown
    // again. Without onOpenChange, Base UI can't close it on its own.
    <Dialog open={open}>
      <DialogContent className="sm:max-w-md pb-3" showCloseButton={false}>
        <IconDialogHeader
          icon={Key01Icon}
          title="New API Key"
          description="Give it to the systems that read /api/v1, in the x-api-key header."
        />

        <CodeBlock>
          <CodeBlockHeader>
            <CodeBlockTitle>x-api-key</CodeBlockTitle>
            <CodeBlockActions>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Download API key"
                onClick={() =>
                  downloadFile(
                    `${apiKey}\n`,
                    `${factorySlug(factoryName)}_api_key.txt`,
                    "text/plain",
                  )
                }
              >
                <HugeiconsIcon icon={Download01Icon} strokeWidth={2} />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Copy API key"
                onClick={() => copyToClipboard(apiKey, "API key")}
              >
                <HugeiconsIcon icon={Copy01Icon} strokeWidth={2} />
              </Button>
            </CodeBlockActions>
          </CodeBlockHeader>
          <CodeBlockContent wrap>{apiKey}</CodeBlockContent>
        </CodeBlock>

        <Callout
          icon={AlertCircleIcon}
          iconClassName="text-warning"
          tone="warning"
          className="text-2xs/relaxed"
        >
          This is the only time the key is shown. Copy or download it before closing.
        </Callout>

        <DialogFooter className="pt-2">
          <Button size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
