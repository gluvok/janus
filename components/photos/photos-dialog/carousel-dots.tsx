import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** One dot per slide; the current one is wider. Clicking a dot jumps to its slide. */
export function CarouselDots({
  count,
  current,
  onSelect,
}: {
  count: number;
  /** The current slide, from 1. */
  current: number;
  onSelect: (index: number) => void;
}) {
  return (
    <div className="flex items-center justify-center gap-1.5 pt-1">
      {Array.from({ length: count }, (_, idx) => (
        <Button
          key={idx}
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={() => onSelect(idx)}
          className={cn(
            "size-2 rounded-full p-0 transition-[width,background-color]",
            current === idx + 1
              ? "bg-primary w-4"
              : "bg-muted-foreground/30 hover:bg-muted-foreground/60",
          )}
          aria-label={`Jump to slide ${idx + 1}`}
        />
      ))}
    </div>
  );
}
