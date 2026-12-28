import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@/lib/utils";
import type { GuidebookSection } from "./sections";

/** The topic list: a scrolling row on phones, a column beside the topic on wider screens. */
export function GuidebookNav({
  sections,
  activeId,
  onSelect,
}: {
  sections: GuidebookSection[];
  activeId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <nav
      aria-label="Guidebook topics"
      className="no-scrollbar -mx-1 flex shrink-0 gap-1 overflow-x-auto overscroll-contain mask-r-from-90% px-1 pr-6 sm:mx-0 sm:w-48 sm:flex-col sm:overflow-x-hidden sm:overflow-y-auto sm:mask-none sm:p-0.5"
    >
      {sections.map((section) => {
        const isActive = section.id === activeId;
        return (
          <button
            key={section.id}
            type="button"
            aria-current={isActive ? "true" : undefined}
            onClick={(event) => {
              onSelect(section.id);
              event.currentTarget.scrollIntoView({ inline: "center", block: "nearest" });
            }}
            className={cn(
              "flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs whitespace-nowrap outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0 sm:whitespace-normal",
              isActive
                ? "bg-primary/10 font-semibold text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <HugeiconsIcon icon={section.icon} className="size-3.5 shrink-0" aria-hidden="true" />
            {section.title}
          </button>
        );
      })}
    </nav>
  );
}
