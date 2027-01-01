"use client";

import * as React from "react";
import { type SortingState, type Updater } from "@tanstack/react-table";
import {
  type Announcements,
  closestCenter,
  DndContext,
  type DragEndEvent,
  type DragStartEvent,
  type UniqueIdentifier,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { HugeiconsIcon } from "@hugeicons/react";
import { Sorting05Icon } from "@hugeicons/core-free-icons";
import { SortableSortChip, SortChipOverlay } from "./sortable-sort-chip";
import type { AppIcon } from "@/lib/icons";
import { DataTableClearButton } from "../clear-button";
import { focusInTable } from "../focus";

interface DataTableCriteriaBarProps {
  sorting: SortingState;
  /** The title and icon of a sorted column, as its header shows them. */
  getColumnMeta: (columnId: string) => { title: string; icon?: AppIcon };
  onSortingChange: (updater: Updater<SortingState>) => void;
}

export function DataTableCriteriaBar({
  sorting,
  getColumnMeta,
  onSortingChange,
}: DataTableCriteriaBarProps) {
  const [activeSortId, setActiveSortId] = React.useState<string | null>(null);
  const removeButtonsRef = React.useRef(new Map<string, HTMLButtonElement>());

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragStart = (event: DragStartEvent) => setActiveSortId(String(event.active.id));

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveSortId(null);
    if (!over || active.id === over.id) return;

    onSortingChange((prev) => {
      const oldIndex = prev.findIndex((s) => s.id === active.id);
      const newIndex = prev.findIndex((s) => s.id === over.id);
      if (oldIndex === -1 || newIndex === -1) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  const removeSort = (id: string, control: Element) => {
    if (sorting.length > 2) {
      const index = sorting.findIndex((s) => s.id === id);
      const neighbor = sorting[index + 1] ?? sorting[index - 1];
      removeButtonsRef.current.get(neighbor.id)?.focus();
    } else {
      // A single sort needs no chips, so this whole bar goes.
      focusInTable(control, "filters");
    }
    onSortingChange((prev) => prev.filter((s) => s.id !== id));
  };

  const handleDragCancel = () => setActiveSortId(null);

  // The library's own messages read out raw column ids.
  const titleOf = (id: UniqueIdentifier) => getColumnMeta(String(id)).title;
  const positionOf = (id: UniqueIdentifier) => {
    const index = sorting.findIndex((s) => s.id === id);
    return index === -1 ? "unknown position" : `position ${index + 1} of ${sorting.length}`;
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${titleOf(active.id)}, ${positionOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${titleOf(active.id)} is over ${positionOf(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      `${titleOf(active.id)} was dropped at ${positionOf((over ?? active).id)}.`,
    onDragCancel: ({ active }) => `Move canceled. ${titleOf(active.id)} is back in place.`,
  };

  const activeSortIndex = sorting.findIndex((s) => s.id === activeSortId);
  const activeSortRule = sorting[activeSortIndex] ?? null;
  const activeMeta = activeSortRule && getColumnMeta(activeSortRule.id);

  return (
    <DndContext
      sensors={sensors}
      accessibility={{ announcements }}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 py-0.5">
        <div className="flex items-center gap-1 text-2xs font-medium text-primary shrink-0">
          <HugeiconsIcon icon={Sorting05Icon} className="size-3 text-primary" aria-hidden="true" />
          <span>Sorts:</span>
        </div>
        <SortableContext items={sorting.map((s) => s.id)} strategy={horizontalListSortingStrategy}>
          {sorting.map((sortRule, index) => {
            const meta = getColumnMeta(sortRule.id);
            return (
              <SortableSortChip
                key={sortRule.id}
                sortRule={sortRule}
                index={index}
                count={sorting.length}
                colTitle={meta.title}
                colIcon={meta.icon}
                onRemove={removeSort}
                removeButtonRef={(button) => {
                  const buttons = removeButtonsRef.current;
                  if (button) buttons.set(sortRule.id, button);
                  return () => void buttons.delete(sortRule.id);
                }}
              />
            );
          })}
        </SortableContext>

        <DataTableClearButton
          label="Clear Sorts"
          onClick={(event) => {
            focusInTable(event.currentTarget, "filters");
            onSortingChange([]);
          }}
        />

        <DragOverlay>
          {activeSortRule && activeMeta ? (
            <SortChipOverlay
              sortRule={activeSortRule}
              index={activeSortIndex}
              colTitle={activeMeta.title}
              colIcon={activeMeta.icon}
            />
          ) : null}
        </DragOverlay>
      </div>
    </DndContext>
  );
}
