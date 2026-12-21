import { formatNumber } from "@/lib/utils";

/** A reading's weight as the large figure of its card. */
export function KgValue({ value }: { value: number }) {
  return (
    <p className="flex items-baseline gap-1">
      <span className="font-mono text-base font-semibold tabular-nums text-foreground">
        {formatNumber(value)}
      </span>
      <span className="text-2xs text-muted-foreground">kg</span>
    </p>
  );
}
