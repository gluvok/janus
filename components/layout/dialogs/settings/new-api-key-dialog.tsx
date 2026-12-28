"use client";

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, Copy01Icon, Download01Icon, Key01Icon } from "@hugeicons/core-free-icons";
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
import { copyToClipboard } from "@/lib/copy-to-clipboard";
import { downloadFile } from "@/lib/download-file";
import { factorySlug } from "@/lib/schemas/onboarding";

/** Shows a just-regenerated API key, the only time it can be seen. */
export function NewApiKeyDialog({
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
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);

  const closeDialog = () => {
    setHasSavedKey(false);
    setConfirmCloseOpen(false);
    onOpenChange(false);
  };

  const handleDone = () => {
    if (hasSavedKey) closeDialog();
    else setConfirmCloseOpen(true);
  };

  return (
    <>
      {/* Only Done closes it: a stray Escape or click outside would lose a key that can’t be
          shown again. Without onOpenChange, Base UI can’t close it on its own. */}
      <Dialog open={open}>
        <DialogContent className="sm:max-w-md pb-3" showCloseButton={false}>
          <IconDialogHeader
            icon={Key01Icon}
            title="New API Key"
            description={
              <>
                Send this key to systems reading <code translate="no">/api/v1</code> in the{" "}
                <code translate="no">x-api-key</code> header.
              </>
            }
          />

          <CodeBlock>
            <CodeBlockHeader>
              <CodeBlockTitle translate="no">x-api-key</CodeBlockTitle>
              <CodeBlockActions>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Download API key"
                  onClick={() => {
                    downloadFile(
                      `${apiKey}\n`,
                      `${factorySlug(factoryName)}_api_key.txt`,
                      "text/plain",
                    );
                    setHasSavedKey(true);
                  }}
                >
                  <HugeiconsIcon icon={Download01Icon} strokeWidth={2} aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Copy API key"
                  onClick={() => {
                    void copyToClipboard(apiKey, "API key");
                    setHasSavedKey(true);
                  }}
                >
                  <HugeiconsIcon icon={Copy01Icon} strokeWidth={2} aria-hidden="true" />
                </Button>
              </CodeBlockActions>
            </CodeBlockHeader>
            <CodeBlockContent wrap translate="no">
              {apiKey}
            </CodeBlockContent>
          </CodeBlock>

          <Callout
            icon={AlertCircleIcon}
            iconClassName="text-warning"
            tone="warning"
            className="text-xs/relaxed"
          >
            This is the only time you’ll see this key. Copy or download it before closing.
          </Callout>

          <DialogFooter className="pt-2">
            <Button size="sm" className="h-8 text-xs" onClick={handleDone}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={confirmCloseOpen}
        onOpenChange={setConfirmCloseOpen}
        icon={AlertCircleIcon}
        title="Close Without Saving?"
        description="You haven’t copied or downloaded this API key yet. Once closed, it can’t be shown again."
        confirmLabel="Close Anyway"
        confirmBusyLabel="Closing…"
        errorTitle="Couldn’t Close"
        errorToastTitle="Couldn’t Close"
        errorFallback="Try closing the dialog again."
        onConfirm={async () => {
          closeDialog();
        }}
      />
    </>
  );
}
