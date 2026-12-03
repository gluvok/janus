import { DialogIconBadge } from "@/components/dialogs/dialog-icon-badge";
import { InkStroke } from "@/components/app-shell/ink";
import type { GuidebookSection } from "./sections";

export function GuidebookTopic({ section }: { section: GuidebookSection }) {
  return (
    <section
      aria-labelledby="guidebook-topic"
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto text-xs/relaxed text-muted-foreground sm:min-h-80"
    >
      <div className="flex items-center gap-3">
        <DialogIconBadge icon={section.icon} />
        <div className="flex flex-col gap-1">
          <h3
            id="guidebook-topic"
            className="font-heading text-base/tight font-semibold tracking-tight text-balance text-foreground"
          >
            {section.title}
          </h3>
          <InkStroke className="w-16" />
        </div>
      </div>
      {section.content}
    </section>
  );
}
