import { AlertCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter, type ErrorPageProps } from "@void/react";

import { Button } from "@/components/ui/button";

/** The root error page; it also stands in for the migration's global-error. */
export default function ErrorPage({ error }: ErrorPageProps) {
  const router = useRouter();

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
      <HugeiconsIcon icon={AlertCircleIcon} className="size-6 text-destructive" />
      <h1 className="font-heading text-lg font-semibold tracking-tight">Something went wrong</h1>
      <p className="text-sm text-muted-foreground">
        This page hit an unexpected error. Your data is safe.
      </p>
      <p className="font-mono text-2xs text-muted-foreground">Error {error.status}</p>
      {/* Fetches the page's loader again, so a failed load can recover without a reload. */}
      <Button variant="outline" size="sm" onClick={() => void router.refresh()} className="gap-1.5">
        <HugeiconsIcon icon={RefreshIcon} data-icon="inline-start" />
        Try again
      </Button>
    </div>
  );
}
