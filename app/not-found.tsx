import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { Home01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 py-16 text-center">
      <h1 className="text-4xl font-bold tracking-tight font-heading">404</h1>
      <p className="text-sm text-muted-foreground">
        This page could not be found or is under construction.
      </p>
      <Button
        variant="outline"
        size="sm"
        nativeButton={false}
        render={<Link href="/" />}
        className="gap-1.5"
      >
        <HugeiconsIcon icon={Home01Icon} className="size-3.5" data-icon="inline-start" />
        Return to Home
      </Button>
    </div>
  );
}
