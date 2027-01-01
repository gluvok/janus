"use client";

import { OneTimeSecretDialog } from "@/components/dialogs/one-time-secret-dialog";
import { factorySlug } from "@/lib/schemas/onboarding";

/** Shows a factory’s just-regenerated API key, the only time it can be seen. */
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
    <OneTimeSecretDialog
      open={open}
      onOpenChange={onOpenChange}
      title="New API Key"
      description={
        <>
          Send this key to systems reading <code translate="no">/api/v1</code> in the{" "}
          <code translate="no">x-api-key</code> header.
        </>
      }
      noun="API key"
      label="x-api-key"
      secret={apiKey}
      fileName={`${factorySlug(factoryName)}_api_key.txt`}
    />
  );
}
