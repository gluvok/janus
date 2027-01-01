import type * as React from "react";
import type { ColumnSort } from "@tanstack/react-table";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  DragDropVerticalIcon,
} from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";

const CHIP_CLASS =
  "h-6 inline-flex items-center shrink-0 gap-1 rounded-full border pl-1 pr-1 text-2xs font-normal text-foreground select-none";

interface SortChipContentProps {
  sortRule: ColumnSort;
  index: number;
  colTitle: string;
  colIcon?: AppIcon;
}

/** The sort's position, column and direction, shared by the chip and its drag overlay. */
function SortChipContent({ sortRule, index, colTitle, colIcon }: SortChipContentProps) {
  return (
    <>
      <span className="size-3.5 shrink-0 rounded-full bg-primary text-primary-foreground font-semibold flex items-center justify-center text-2xs tabular-nums shadow-2xs select-none">
        {index + 1}
      </span>
      {colIcon ? (
        <HugeiconsIcon
          icon={colIcon}
          className="size-2.5 text-primary shrink-0"
          data-icon="inline-start"
          aria-hidden="true"
        />
      ) : null}
      <span className="text-muted-foreground">{colTitle}:</span>
      <HugeiconsIcon
        icon={sortRule.desc ? ArrowDown01Icon : ArrowUp01Icon}
        className="size-2.5 text-primary shrink-0"
        aria-hidden="true"
      />
      <span className="font-medium">{sortRule.desc ? "Desc" : "Asc"}</span>
    </>
  );
}

export function SortableSortChip({
  count,
  onRemove,
  removeButtonRef,
  ...content
}: SortChipContentProps & {
  /** How many sorts there are. */
  count: number;
  onRemove: (columnId: string, control: Element) => void;
  removeButtonRef: React.Ref<HTMLButtonElement>;
}) {
  const { sortRule, colTitle } = content;
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: sortRule.id });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  return (
    <Badge
      ref={setNodeRef}
      style={style}
      variant="outline"
      className={cn(
        CHIP_CLASS,
        "border-primary/35 bg-primary/10 pr-0 transition-[color,background-color,border-color,opacity] duration-150 ease-out hover:bg-primary/15",
        isDragging && "opacity-30 border-dashed border-primary/40",
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Reorder ${colTitle} sort, ${sortRule.desc ? "descending" : "ascending"}, position ${content.index + 1} of ${count}`}
        className="inline-flex h-full cursor-grab touch-none items-center gap-1 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:cursor-grabbing"
      >
        <HugeiconsIcon
          icon={DragDropVerticalIcon}
          className="size-2.5 shrink-0 text-primary/70"
          aria-hidden="true"
        />
        <SortChipContent {...content} />
      </button>
      <Button
        ref={removeButtonRef}
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={(event) => onRemove(sortRule.id, event.currentTarget)}
        className="size-6 rounded-full p-0 text-primary hover:bg-primary/20 hover:text-primary"
        aria-label={`Remove ${colTitle} sort`}
      >
        <HugeiconsIcon icon={Cancel01Icon} className="size-2.5" aria-hidden="true" />
      </Button>
    </Badge>
  );
}

export function SortChipOverlay(props: SortChipContentProps) {
  return (
    <Badge
      variant="secondary"
      className={cn(
        CHIP_CLASS,
        "border-primary/50 bg-card/95 cursor-grabbing shadow-md scale-105 touch-none",
      )}
    >
      <HugeiconsIcon
        icon={DragDropVerticalIcon}
        className="size-2.5 text-primary/80 shrink-0"
        aria-hidden="true"
      />
      <SortChipContent {...props} />
    </Badge>
  );
}
