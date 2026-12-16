import { Home01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link } from "@void/react";

import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 py-16 text-center">
      <h1 className="text-4xl font-bold tracking-tight font-heading">404</h1>
      <p className="text-sm text-muted-foreground">
        This page could not be found or is under construction.
      </p>
      <Link
        href="/"
        className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5" })}
      >
        <HugeiconsIcon icon={Home01Icon} data-icon="inline-start" />
        Return to Home
      </Link>
    </div>
  );
}
