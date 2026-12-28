import { cn } from "@/lib/utils";

/**
 * The logo beside the factory name, with Mesto's under it, or beside Mesto's name alone;
 * `compact` for continuation pages.
 */
export function ReceiptBranding({
  factoryName,
  size = "default",
}: {
  factoryName?: string;
  size?: "default" | "header" | "compact";
}) {
  const compact = size === "compact";
  const header = size === "header";
  const iconPx = compact ? 24 : header ? 32 : 36;
  return (
    <div
      className={cn("flex items-center min-w-0", compact ? "gap-2" : header ? "gap-2.5" : "gap-3")}
    >
      {/* oxlint-disable-next-line nextjs/no-img-element -- html2canvas captures plain DOM images; next/image's lazy, optimized output would not render into the PDF */}
      <img
        src="/logo.png"
        alt="Mesto Logo"
        width={iconPx}
        height={iconPx}
        crossOrigin="anonymous"
        className={cn("object-contain shrink-0", compact ? "size-6" : header ? "size-8" : "size-9")}
      />
      <div className={cn("flex min-w-0", compact ? "items-baseline gap-2" : "flex-col gap-0.5")}>
        <span
          className={cn(
            "font-heading tracking-tight text-paper-ink",
            compact
              ? "text-xs font-semibold whitespace-normal"
              : header
                ? "text-base font-bold leading-tight wrap-break-word"
                : "text-xl font-semibold leading-tight whitespace-normal",
          )}
        >
          {factoryName ?? "Mesto Automations"}
        </span>
        {factoryName && (
          <span
            className={cn(
              "font-heading text-paper-muted",
              compact
                ? "text-2xs font-semibold whitespace-normal"
                : header
                  ? "text-2xs font-medium leading-tight"
                  : "text-xs font-semibold leading-snug whitespace-normal",
            )}
          >
            Mesto Automations
          </span>
        )}
      </div>
    </div>
  );
}
