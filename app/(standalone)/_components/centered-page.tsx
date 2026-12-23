import type * as React from "react";

/** A page that is one small form in the middle of the screen: login and the admin password. */
export function CenteredPage({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-svh w-full flex-col items-center justify-center bg-background p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-6">{children}</div>
    </main>
  );
}
