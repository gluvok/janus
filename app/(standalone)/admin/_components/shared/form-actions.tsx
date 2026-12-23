import type * as React from "react";

/**
 * The end of a panel form: what it comes to, then its buttons, the main one last. Where there is
 * room it stays at the bottom of the screen, so a long form shows both while it is filled in.
 */
export function FormActions({
  summary,
  children,
}: {
  summary?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-border bg-background py-4 @2xl:tall:sticky @2xl:bottom-0 @2xl:z-10 @2xl:flex-row @2xl:items-center">
      {summary && <div className="min-w-0">{summary}</div>}
      <div className="flex shrink-0 flex-col-reverse gap-2 @2xl:ml-auto @2xl:grid @2xl:min-w-52 @2xl:auto-cols-fr @2xl:grid-flow-col">
        {children}
      </div>
    </div>
  );
}
