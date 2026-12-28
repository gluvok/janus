import { useId } from "react";
import { DialogIconBadge } from "@/components/dialogs/dialog-icon-badge";
import type { GuidebookSection } from "./sections";

export function GuidebookTopic({ section }: { section: GuidebookSection }) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain text-xs/relaxed text-muted-foreground"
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
