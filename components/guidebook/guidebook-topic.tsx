import { useId } from "react";
import { DialogIconBadge } from "@/components/dialogs/dialog-icon-badge";
import type { GuidebookSection } from "./sections";

export function GuidebookTopic({ section }: { section: GuidebookSection }) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      // Safari doesn't let the keyboard reach a scrolling area that holds only text.
      tabIndex={0}
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain rounded-sm text-xs/relaxed text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      <div className="flex items-center gap-3">
        <DialogIconBadge icon={section.icon} />
        <h3
          id={headingId}
          className="font-heading text-base/tight font-semibold tracking-tight text-balance text-foreground"
        >
          {section.title}
        </h3>
      </div>
      {section.content}
    </section>
  );
}
