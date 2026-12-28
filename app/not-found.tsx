import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { Home01Icon } from "@hugeicons/core-free-icons";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <h1 className="text-4xl font-bold tracking-tight font-heading">404</h1>
      <p className="text-sm text-muted-foreground">This page could not be found.</p>
      <Link
        href="/"
        className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5" })}
      >
        <HugeiconsIcon icon={Home01Icon} data-icon="inline-start" aria-hidden="true" />
        Return to Home
      </Link>
    </div>
  );
}
