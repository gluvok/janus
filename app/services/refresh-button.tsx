"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { RefreshIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function RefreshStatusButton() {
  const router = useRouter();
  const [isChecking, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isChecking}
      onClick={() => startTransition(() => router.refresh())}
      className="h-8 gap-1.5 text-xs"
    >
      {isChecking ? (
        <Spinner className="size-3.5" data-icon="inline-start" />
      ) : (
        <HugeiconsIcon icon={RefreshIcon} className="size-3.5" data-icon="inline-start" />
      )}
      <span>{isChecking ? "Checking…" : "Check again"}</span>
    </Button>
  );
}
