import { Kbd } from "@/components/ui/kbd";
import { isApple } from "@/lib/platform";
import { cn } from "cn";

/** The key hint for the command menu: ⌘K on Apple devices, Ctrl K elsewhere. */
export function CommandShortcutKbd({ className }: { className?: string }) {
  return <Kbd className={cn("hidden md:inline-flex", className)}>{isApple ? "⌘K" : "Ctrl K"}</Kbd>;
}
