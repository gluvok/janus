"use client";

import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { RefreshIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/data-table/loading-state";
import { ErrorBanner } from "@/components/forms/form-errors";
import { getErrorMessage } from "@/lib/utils";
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
  return (
    <div className={className}>
      {isLoading ? (
        <LoadingState />
      ) : !data ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <ErrorBanner className="px-3 py-2">
            {getErrorMessage(query.error, errorFallback)}
          </ErrorBanner>
          <Button
            variant="outline"
            size="sm"
            onClick={() => query.refetch()}
            className="h-8 gap-1.5 text-xs"
          >
            <HugeiconsIcon
              icon={RefreshIcon}
              className="size-3.5"
              data-icon="inline-start"
              aria-hidden="true"
            />
            Retry
          </Button>
        </div>
      ) : (
        children(data)
      )}
    </div>
  );
}
