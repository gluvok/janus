"use client";

import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { RefreshIcon } from "@hugeicons/core-free-icons";
import { LoadingState } from "@/components/data-table/loading-state";
import { FocusKeepingButton } from "@/components/forms/focus-keeping-button";
import { ErrorBanner } from "@/components/forms/form-errors";
import { useHeldError } from "@/hooks/use-held-error";
import { getErrorMessage } from "@/lib/http";
import { cn } from "@/lib/utils";
import type { ClientSession } from "@/stores/session";
import type { useMyProfile } from "./use-my-profile";

/**
 * The Account and Settings dialog body: a spinner while the fresh profile loads, the error with
 * a Retry button if it fails, then the form. `className` holds the dialog's fixed body size.
 */
export function ProfileDialogBody({
  className,
  profile,
  errorFallback,
  children,
}: {
  className: string;
  profile: ReturnType<typeof useMyProfile>;
  errorFallback: string;
  children: (data: ClientSession) => React.ReactNode;
}) {
  const { query, isLoading, data } = profile;
  const { error, refetch } = useHeldError(
    query,
    "profile",
    query.isError && !isLoading ? getErrorMessage(query.error, errorFallback) : null,
  );
  return (
    <div className={className}>
      {error ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <ErrorBanner className="px-3 py-2">{error}</ErrorBanner>
          <FocusKeepingButton
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isLoading}
            className="h-8 gap-1.5 text-xs"
          >
            <HugeiconsIcon
              icon={RefreshIcon}
              className={cn("size-3.5", isLoading && "animate-spin")}
              data-icon="inline-start"
              aria-hidden="true"
            />
            Retry
          </FocusKeepingButton>
        </div>
      ) : data ? (
        children(data)
      ) : (
        <LoadingState />
      )}
    </div>
  );
}
