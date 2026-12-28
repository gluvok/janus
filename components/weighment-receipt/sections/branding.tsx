import { cn } from "@/lib/utils";

const BRANDING_STYLES = {
  default: {
    iconPx: 36,
    gap: "gap-3",
    img: "size-9",
    textLayout: "flex-col gap-0.5",
    factory: "text-xl font-semibold leading-tight whitespace-normal",
    brand: "text-xs font-semibold leading-snug whitespace-normal",
  },
  header: {
    iconPx: 32,
    gap: "gap-2.5",
    img: "size-8",
    textLayout: "flex-col gap-0.5",
    factory: "text-base font-bold leading-tight wrap-break-word",
    brand: "text-2xs font-medium leading-tight",
  },
  compact: {
    iconPx: 24,
    gap: "gap-2",
    img: "size-6",
    textLayout: "items-baseline gap-2",
    factory: "text-xs font-semibold whitespace-normal",
    brand: "text-2xs font-semibold whitespace-normal",
  },
} as const;

/**
 * The logo beside the factory name, with Mesto’s under it, or beside Mesto’s name alone;
 * `compact` for continuation pages.
 */
export function ReceiptBranding({
  factoryName,
  size = "default",
}: {
  factoryName?: string;
  size?: keyof typeof BRANDING_STYLES;
}) {
  const styles = BRANDING_STYLES[size];
  return (
    <div className={cn("flex items-center min-w-0", styles.gap)}>
      {/* oxlint-disable-next-line nextjs/no-img-element -- html2canvas captures plain DOM images; next/image's lazy, optimized output would not render into the PDF */}
      <img
        src="/logo.png"
        alt=""
        width={styles.iconPx}
        height={styles.iconPx}
        crossOrigin="anonymous"
        className={cn("object-contain shrink-0", styles.img)}
      />
      <div className={cn("flex min-w-0", styles.textLayout)}>
        <span
          translate="no"
          className={cn("font-heading tracking-tight text-paper-ink", styles.factory)}
        >
          {factoryName ?? "Mesto Automations"}
        </span>
        {factoryName ? (
          <span translate="no" className={cn("font-heading text-paper-muted", styles.brand)}>
            Mesto Automations
          </span>
        ) : null}
      </div>
    </div>
  );
}
