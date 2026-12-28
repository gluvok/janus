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
    <div className="flex items-center justify-center pt-1">
      {Array.from({ length: count }, (_, idx) => {
        const isCurrent = current === idx + 1;
        return (
          // The button is larger than its dot, so it can be tapped.
          <Button
            key={idx}
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onSelect(idx)}
            className="group size-6 p-0 hover:bg-transparent"
            aria-label={`Show photo ${idx + 1}`}
            aria-current={isCurrent ? "true" : undefined}
          >
            <span
              className={cn(
                "h-2 rounded-full transition-colors duration-150 ease-out",
                isCurrent
                  ? "w-4 bg-primary"
                  : "w-2 bg-muted-foreground/75 group-hover:bg-muted-foreground",
              )}
            />
          </Button>
        );
      })}
    </div>
  );
}
