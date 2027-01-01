"use client";

import type { ReactNode } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { RetryError } from "@/components/data-table/retry-error";
import { DecorativeSpinner } from "@/components/decorative-spinner";
import { FocusKeepingButton } from "@/components/forms/focus-keeping-button";
import { Spinner } from "@/components/ui/spinner";
import { countOf } from "@/lib/count-of";
import { getErrorMessage } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";
import type { SupportRequest } from "@/lib/schemas/support";
import { formatDateTime } from "@/lib/utils";
import { adminGet } from "./admin-api";

const LOAD_ERROR = "Couldn’t load the support messages.";

function useSupportMessages(password: string) {
  return useInfiniteQuery({
    queryKey: queryKeys.adminSupport,
    queryFn: async ({ pageParam, signal }) => {
      const res = await adminGet<{ data: SupportRequest[]; has_more: boolean }>(
        pageParam === null ? "/support" : `/support?before=${pageParam}`,
        password,
        signal,
      );
      return res.data;
    },
    initialPageParam: null as number | null,
    getNextPageParam: (page) => (page.has_more ? page.data.at(-1)?.id : undefined),
    // Admin routes allow only 5 requests a minute, and a refetch would read every page shown
    // again. So nothing is refetched: a minute after the task is left the list is dropped, and
    // the next visit reads the newest page.
    refetchOnMount: false,
    gcTime: 60_000,
  });
}

/** Fills the card while there is no message to show. */
function Placeholder({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-44 items-center justify-center p-4 text-center text-xs text-muted-foreground">
      {children}
    </div>
  );
}

function Message({ message: { message, created_at, sender } }: { message: SupportRequest }) {
  return (
    <li className="flex flex-col gap-2 p-4">
      <div className="flex flex-col gap-0.5 text-xs sm:flex-row sm:items-start sm:justify-between sm:gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="wrap-break-word">
            <span className="font-medium text-foreground">{sender.name}</span>{" "}
            <span translate="no" className="font-mono text-muted-foreground">
              @{sender.username}
            </span>
          </span>
          <span className="wrap-break-word text-muted-foreground">{sender.factory.name}</span>
        </div>
        <time dateTime={created_at} className="shrink-0 text-muted-foreground tabular-nums">
          {formatDateTime(created_at)}
        </time>
      </div>
      <p className="text-sm wrap-break-word whitespace-pre-wrap text-foreground">{message}</p>
    </li>
  );
}

/** What staff sent from the Support dialog. */
export function SupportStep({ password }: { password: string }) {
  const messages = useSupportMessages(password);
  const list = messages.data?.pages.flatMap((page) => page.data);
  const isPaged = (messages.data?.pages.length ?? 0) > 1;
  let olderLabel = messages.hasNextPage ? "Show Older Messages" : "No Older Messages";
  if (messages.isFetchNextPageError) olderLabel = "Try Again";

  return (
    <div
      aria-busy={messages.isFetching}
      className="w-full rounded-xl border border-border/80 bg-card"
    >
      {!list ? (
        messages.isError ? (
          <RetryError
            message={getErrorMessage(messages.error, LOAD_ERROR)}
            onRetry={() => void messages.refetch()}
            isRetrying={messages.isFetching}
            className="min-h-44 p-4"
          />
        ) : (
          <Placeholder>
            <Spinner className="size-5 text-primary" aria-label="Loading support messages…" />
          </Placeholder>
        )
      ) : list.length === 0 ? (
        <Placeholder>No support messages yet.</Placeholder>
      ) : (
        <ul className="divide-y divide-border/80">
          {list.map((message) => (
            <Message key={message.id} message={message} />
          ))}
        </ul>
      )}

      {/* One button throughout, so it keeps the focus when older messages fail or run out. */}
      {messages.hasNextPage || isPaged ? (
        <div className="flex flex-col items-center gap-2 border-t border-border/80 p-3">
          <FocusKeepingButton
            type="button"
            variant="outline"
            size="sm"
            disabled={messages.isFetching || !messages.hasNextPage}
            onClick={() => void messages.fetchNextPage()}
            className="h-8 gap-1.5 text-xs"
          >
            {messages.isFetchingNextPage ? (
              <DecorativeSpinner className="size-3.5" data-icon="inline-start" />
            ) : (
              <HugeiconsIcon
                icon={ArrowDown01Icon}
                className="size-3.5"
                data-icon="inline-start"
                aria-hidden="true"
              />
            )}
            {olderLabel}
          </FocusKeepingButton>
          {messages.isFetchNextPageError ? (
            <p role="alert" className="text-center text-xs text-destructive">
              {getErrorMessage(messages.error, LOAD_ERROR)}
            </p>
          ) : null}
        </div>
      ) : null}
      <p role="status" className="sr-only">
        {isPaged && list ? `${countOf(list.length, "message")} shown` : null}
      </p>
    </div>
  );
}
