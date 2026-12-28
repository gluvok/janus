import { Spinner } from "@/components/ui/spinner";
import { BrandLogo } from "./brand-logo";

/** Full-screen placeholder shown until the session and the browser's saved state are loaded. */
export function BootSplash() {
  return (
    <div
      className="flex h-dvh w-full flex-col items-center justify-center gap-5 bg-background px-4 select-none"
      aria-live="polite"
      aria-busy
    >
      <div className="flex flex-col items-center gap-3">
        <BrandLogo size={44} alt="" priority className="size-11 rounded-lg drop-shadow-xs" />
        <div className="flex flex-col items-center gap-0.5">
          <span
            translate="no"
            className="font-heading text-sm font-semibold tracking-tight text-foreground"
          >
            Mesto
          </span>
          <span className="text-2xs text-muted-foreground">Automations Platform</span>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-full border border-border/75 bg-card/80 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-2xs">
        <Spinner
          className="size-3.5 text-primary"
          aria-hidden="true"
          role={undefined}
          aria-label={undefined}
        />
        <span>Booting up…</span>
      </div>
    </div>
  );
}
