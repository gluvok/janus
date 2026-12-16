import type * as React from "react";

export function Steps({ children }: { children: React.ReactNode }) {
  return (
    <ul className="flex list-disc flex-col gap-2.5 pl-4 text-pretty marker:text-primary">
      {children}
    </ul>
  );
}

export function Term({ children }: { children: React.ReactNode }) {
  return <span className="font-semibold text-foreground">{children}</span>;
}
