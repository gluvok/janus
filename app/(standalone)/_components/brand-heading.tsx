import { BrandLogo } from "@/components/app-shell/brand-logo";

/** The Mesto mark over a single form, with what is being opened under it. */
export function BrandHeading({ subtitle }: { subtitle: string }) {
  return (
    <div className="flex flex-col items-center gap-2 self-center text-center">
      <BrandLogo size={48} alt="" priority className="size-12 rounded-lg drop-shadow-xs" />
      <div className="flex flex-col">
        <span
          translate="no"
          className="font-heading font-bold text-base tracking-tight text-foreground"
        >
          Mesto
        </span>
        <span className="text-2xs text-muted-foreground">{subtitle}</span>
      </div>
    </div>
  );
}
