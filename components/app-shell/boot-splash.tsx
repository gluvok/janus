import Image from "next/image";
import { Spinner } from "@/components/ui/spinner";

/** Full-screen placeholder shown until the session and the browser's saved state are loaded. */
export function BootSplash() {
  return (
    <div
      className="flex h-screen w-screen flex-col items-center justify-center gap-5 bg-background px-4 select-none"
      aria-live="polite"
      aria-busy
    >
      <div className="flex flex-col items-center gap-3">
        <Image
          src="/logo.png"
          alt="Mesto Logo"
          width={44}
          height={44}
          loading="eager"
          fetchPriority="high"
          className="size-11 rounded-lg object-contain drop-shadow-xs dark:bg-[#f4efe4]/90 dark:p-1"
        />
        <div className="flex flex-col items-center gap-0.5">
          <span className="font-heading text-sm font-semibold tracking-tight text-foreground">
            Mesto
          </span>
          <span className="text-2xs text-muted-foreground">Automations Platform</span>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-full border border-border/75 bg-card/80 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-2xs">
        <Spinner className="size-3.5 text-primary" />
        <span className="animate-pulse">Booting up...</span>
      </div>
    </div>
  );
}
