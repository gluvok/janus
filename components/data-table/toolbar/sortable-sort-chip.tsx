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
      <span className="size-3 shrink-0 rounded-full bg-primary text-primary-foreground font-semibold flex items-center justify-center text-3xs shadow-2xs select-none">
        {index + 1}
      </span>
      {colIcon ? (
        <HugeiconsIcon
          icon={colIcon}
          className="size-2.5 text-primary shrink-0"
          data-icon="inline-start"
        />
      ) : null}
      <span className="text-muted-foreground">{colTitle}:</span>
      <HugeiconsIcon
        icon={sortRule.desc ? ArrowDown01Icon : ArrowUp01Icon}
        className="size-2.5 text-primary shrink-0"
      />
      <span className="font-medium">{sortRule.desc ? "Desc" : "Asc"}</span>
    </>
  );
}

export function SortableSortChip({
  isDraggable,
  onRemove,
  ...content
}: SortChipContentProps & {
  isDraggable: boolean;
  onRemove: (columnId: string) => void;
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
  } = useSortable({
    id: sortRule.id,
    disabled: !isDraggable,
  });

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
        "border-primary/35 bg-primary/10 pr-0 transition-transform duration-200 ease-out hover:bg-primary/15",
        isDragging && "opacity-30 border-dashed border-primary/40",
      )}
    >
      <span
        ref={setActivatorNodeRef}
        {...(isDraggable ? { ...attributes, ...listeners } : {})}
        className={cn(
          "inline-flex h-full items-center gap-1 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          isDraggable && "cursor-grab touch-none active:cursor-grabbing",
        )}
      >
        {isDraggable && (
          <HugeiconsIcon
            icon={DragDropVerticalIcon}
            className="size-2.5 shrink-0 text-primary/70"
          />
        )}
        <SortChipContent {...content} />
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={() => onRemove(sortRule.id)}
        className="size-6 rounded-full p-0 text-primary hover:bg-primary/20 hover:text-primary"
        aria-label={`Remove ${colTitle} sort`}
      >
        <HugeiconsIcon icon={Cancel01Icon} className="size-2.5" />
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
      <HugeiconsIcon icon={DragDropVerticalIcon} className="size-2.5 text-primary/80 shrink-0" />
      <SortChipContent {...props} />
    </Badge>
  );
}
