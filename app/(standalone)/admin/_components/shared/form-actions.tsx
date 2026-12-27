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
    <div className="flex flex-col gap-3 rounded-b-xl border-t border-border/80 bg-muted/35 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
      {summary && <div className="min-w-0">{summary}</div>}
      <div className="flex shrink-0 flex-col-reverse gap-2 sm:ml-auto sm:flex-row sm:items-center">
        {children}
      </div>
    </div>
  );
}

/**
 * Sibling summary surface for long document forms: sticky right rail on desktop (`lg+`),
 * sticky bottom action bar below `lg`.
 */
export function FormSummaryRail({
  summary,
  children,
}: {
  summary: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <aside className="sticky bottom-0 z-20 -mx-4 flex flex-col gap-3 border-t border-border/80 bg-card/95 px-4 py-3 backdrop-blur-xs chrome-translucent sm:-mx-6 sm:px-6 lg:top-20 lg:bottom-auto lg:mx-0 lg:gap-4 lg:rounded-xl lg:border lg:bg-card lg:p-5 lg:backdrop-blur-none">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 lg:flex-col lg:items-stretch lg:gap-4">
        <div className="min-w-0 flex-1">{summary}</div>
        <div className="w-full shrink-0 sm:w-auto lg:w-full lg:border-t lg:border-border/80 lg:pt-4">
          {children}
        </div>
      </div>
    </aside>
  );
}
