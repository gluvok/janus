"use client";

import type * as React from "react";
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
import { copyToClipboard } from "@/lib/copy-to-clipboard";
import { downloadFile } from "@/lib/download-file";
import { Callout } from "./callout";
import { ConfirmActionDialog } from "./confirm-action-dialog";
import { IconDialogHeader } from "./icon-dialog-title";

/** Shows a just-made key or password, the only time it can be seen. */
export function OneTimeSecretDialog({
  open,
  onOpenChange,
  title,
  description,
  noun,
  label,
  secret,
  fileName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  /** What the secret is called mid-sentence, e.g. "API key". */
  noun: string;
  /** Heads the box that holds the secret, e.g. the header a key is sent in. */
  label: string;
  secret: string;
  /** The text file the secret downloads as. */
  fileName: string;
}) {
  const [hasSaved, setHasSaved] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);

  const closeDialog = () => {
    setHasSaved(false);
    onOpenChange(false);
  };

  const handleDone = () => {
    if (hasSaved) closeDialog();
    else setConfirmCloseOpen(true);
  };

  return (
    <>
      {/* Only Done closes it: a stray Escape or click outside would lose a secret that can’t be
          shown again. Without onOpenChange, Base UI can’t close it on its own. */}
      <Dialog open={open}>
        <DialogContent className="sm:max-w-md pb-3" showCloseButton={false}>
          <IconDialogHeader icon={Key01Icon} title={title} description={description} />

          <CodeBlock>
            <CodeBlockHeader>
              <CodeBlockTitle translate="no">{label}</CodeBlockTitle>
              <CodeBlockActions>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Download ${noun}`}
                  onClick={() => {
                    downloadFile(`${secret}\n`, fileName, "text/plain");
                    setHasSaved(true);
                  }}
                >
                  <HugeiconsIcon icon={Download01Icon} strokeWidth={2} aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Copy ${noun}`}
                  onClick={async () => {
                    if (await copyToClipboard(secret, `${noun[0].toUpperCase()}${noun.slice(1)}`)) {
                      setHasSaved(true);
                    }
                  }}
                >
                  <HugeiconsIcon icon={Copy01Icon} strokeWidth={2} aria-hidden="true" />
                </Button>
              </CodeBlockActions>
            </CodeBlockHeader>
            <CodeBlockContent wrap translate="no">
              {secret}
            </CodeBlockContent>
          </CodeBlock>

          <Callout
            icon={AlertCircleIcon}
            iconClassName="text-warning"
            tone="warning"
            className="text-xs/relaxed"
          >
            This is the only time you’ll see this {noun}. Copy or download it before closing.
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
        description={`You haven’t copied or downloaded this ${noun} yet. Once closed, it can’t be shown again.`}
        confirmLabel="Close Anyway"
        onConfirm={closeDialog}
      />
    </>
  );
}
