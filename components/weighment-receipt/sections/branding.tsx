import { cn } from "@/lib/utils";

/**
 * The logo beside the factory name, with Mesto's under it, or beside Mesto's name alone;
 * `compact` for continuation pages.
 */
export function ReceiptBranding({
  factoryName,
  compact = false,
}: {
  factoryName?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex items-center min-w-0", compact ? "gap-2" : "gap-3")}>
      {/* oxlint-disable-next-line nextjs/no-img-element -- html2canvas captures plain DOM images; next/image's lazy, optimized output would not render into the PDF */}
      <img
        src="/logo.png"
        alt="Mesto Logo"
        crossOrigin="anonymous"
        className={cn("object-contain shrink-0", compact ? "size-6" : "size-9")}
      />
      <div className={cn("flex min-w-0", compact ? "items-baseline gap-2" : "flex-col gap-0.5")}>
        <span
          className={cn(
            "font-heading font-semibold tracking-tight text-paper-ink whitespace-normal",
            compact ? "text-xs" : "text-xl leading-tight",
          )}
        >
          {factoryName ?? "Mesto Automations"}
        </span>
        {factoryName && (
          <span
            className={cn(
              "font-heading font-semibold text-paper-muted whitespace-normal",
              compact ? "text-2xs" : "text-xs leading-snug",
            )}
          >
            Mesto Automations
          </span>
        )}
      </div>
    </div>
  );
}
