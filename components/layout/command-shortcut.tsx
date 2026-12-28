"use client";

import { Kbd } from "@/components/ui/kbd";
import { isApple } from "@/lib/platform";
import { cn } from "@/lib/utils";

/** The key hint for the command menu: ⌘ K on Apple devices, Ctrl K elsewhere. */
export function CommandShortcutKbd({ className }: { className?: string }) {
  return (
    <Kbd className={cn("hidden md:inline-flex", className)}>
      {isApple ? "⌘\u00A0K" : "Ctrl\u00A0K"}
    </Kbd>
  );
}
