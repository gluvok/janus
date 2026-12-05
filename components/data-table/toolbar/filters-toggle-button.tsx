import { HugeiconsIcon } from "@hugeicons/react";
import { PanelTopCloseIcon, PanelTopOpenIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Shows or hides the filter row; a dot marks hidden filters that are still applied. The label
 * names what a click will do, and both labels share one grid cell so the button keeps the width
 * of the wider one: toggling moves nothing beside it.
 */
export function FiltersToggleButton({
  filtersHidden,
  hasActiveFilters,
  controlsId,
  onToggle,
}: {
  filtersHidden: boolean;
  hasActiveFilters: boolean;
  /** The id of the filter row it shows and hides. */
  controlsId: string;
  onToggle: () => void;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={onToggle}
      aria-expanded={!filtersHidden}
      aria-controls={controlsId}
      className={cn(
        "relative h-7 shrink-0 gap-1 px-2 text-2xs text-muted-foreground hover:text-foreground",
        !filtersHidden && "bg-accent text-foreground",
      )}
    >
      <HugeiconsIcon
        icon={filtersHidden ? PanelTopOpenIcon : PanelTopCloseIcon}
        className="size-3.5 shrink-0"
      />
      <span className="grid">
        <span
          className={cn("[grid-area:1/1]", !filtersHidden && "invisible")}
          aria-hidden={!filtersHidden}
        >
          Show filters
        </span>
        <span
          className={cn("[grid-area:1/1]", filtersHidden && "invisible")}
          aria-hidden={filtersHidden}
        >
          Hide filters
        </span>
      </span>
      {filtersHidden && hasActiveFilters && (
        <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary">
          <span className="sr-only">(filters are applied)</span>
        </span>
      )}
    </Button>
  );
}
