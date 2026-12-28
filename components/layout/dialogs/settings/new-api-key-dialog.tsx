"use client";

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
                <HugeiconsIcon icon={Download01Icon} strokeWidth={2} aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Copy API key"
                onClick={() => copyToClipboard(apiKey, "API key")}
              >
                <HugeiconsIcon icon={Copy01Icon} strokeWidth={2} aria-hidden="true" />
              </Button>
            </CodeBlockActions>
          </CodeBlockHeader>
          <CodeBlockContent wrap>{apiKey}</CodeBlockContent>
        </CodeBlock>

        <Callout
          icon={AlertCircleIcon}
          iconClassName="text-warning"
          tone="warning"
          className="text-xs/relaxed"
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
