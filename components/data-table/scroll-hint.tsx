import { ArrowRight02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@/lib/utils";

/**
 * Says that more columns are out of view, and brings them in when pressed. It sits in the pinned
 * actions heading, which is otherwise blank, so it covers no data and moves nothing.
 * The left padding is the row buttons' own, so the word starts where the eye icons below it do.
 * Out of use it stays in place, inert, so that it can fade out as well as in.
 */
export function ScrollHint({ visible, onScroll }: { visible: boolean; onScroll: () => void }) {
  return (
    <button
      type="button"
      inert={!visible}
      onClick={onScroll}
      data-scroll-hint=""
      className={cn(
        "flex h-6 w-full items-center gap-1 rounded-md pl-2 text-2xs font-medium text-muted-foreground outline-none transition-[opacity,color] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        visible
          ? "duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
          : "opacity-0 duration-150 ease-in",
      )}
    >
      <span className="pointer-coarse:hidden">Scroll</span>
      <span className="hidden pointer-coarse:inline">Swipe</span>
      <span className="sr-only"> to show more columns</span>
      <HugeiconsIcon icon={ArrowRight02Icon} className="size-3.5" aria-hidden="true" />
    </button>
  );
}
