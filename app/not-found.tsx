import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { Home01Icon } from "@hugeicons/core-free-icons";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <p className="font-mono text-2xs font-medium tracking-wider text-muted-foreground">404</p>
      <h1 className="font-heading text-2xl font-bold tracking-tight text-balance">
        Page Not Found
      </h1>
      <p className="max-w-sm text-sm text-pretty text-muted-foreground">
        Check the URL or return to Home.
      </p>
      <Link
        href="/"
        className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5" })}
      >
        <HugeiconsIcon icon={Home01Icon} data-icon="inline-start" aria-hidden="true" />
        Return to Home
      </Link>
    </main>
  );
}
