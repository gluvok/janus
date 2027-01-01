import type * as React from "react";

/** Footer bar inside a single-sheet admin form: summary note on the left, actions on the right. */
export function FormActions({
  summary,
  children,
}: {
  summary?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-b-xl border-t border-border/80 bg-muted/35 px-4 py-2.5 sm:flex-row sm:items-center">
      {summary ? <div className="min-w-0">{summary}</div> : null}
      <div className="flex shrink-0 flex-col-reverse gap-2 sm:ml-auto sm:flex-row sm:items-center">
        {children}
      </div>
    </div>
  );
}

/**
 * Sibling summary surface for long document forms: sticky right rail on desktop (`lg+`),
 * sticky bottom action bar below `lg`. It doesn't stick on a short viewport, as it would cover
 * the form.
 */
export function FormSummaryRail({
  summary,
  children,
}: {
  summary: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <aside className="sticky bottom-0 z-20 -mx-4 flex flex-col gap-2.5 border-t border-border/80 bg-card/95 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-xs chrome-translucent [--chrome-solid:var(--card)] sm:-mx-6 sm:px-6 lg:top-16 lg:bottom-auto lg:mx-0 lg:gap-3 lg:rounded-xl lg:border lg:bg-card lg:p-3.5 lg:backdrop-blur-none [@media(max-height:30rem)]:static">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 lg:flex-col lg:items-stretch lg:gap-3">
        <div className="min-w-0 flex-1">{summary}</div>
        <div className="w-full shrink-0 sm:w-auto lg:w-full lg:border-t lg:border-border/80 lg:pt-3">
          {children}
        </div>
      </div>
    </aside>
  );
}
