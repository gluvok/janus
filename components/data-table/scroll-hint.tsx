import { ArrowRight02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

/**
 * Says that more columns are out of view, and brings them in when pressed. It sits in the pinned
 * actions heading, which is otherwise blank, so it covers no data and moves nothing.
 * The left padding is the row buttons' own, so the word starts where the eye icons below it do.
 */
export function ScrollHint({ onScroll }: { onScroll: () => void }) {
  return (
    <button
      type="button"
      onClick={onScroll}
      aria-label="Show more columns"
      className="flex h-6 w-full items-center gap-1 rounded-md pl-2 text-2xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="pointer-coarse:hidden">Scroll</span>
      <span className="hidden pointer-coarse:inline">Swipe</span>
      <HugeiconsIcon icon={ArrowRight02Icon} className="size-3.5" />
    </button>
  );
}
