"use client";

import * as React from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { IconDialogHeader } from "@/components/dialogs/icon-dialog-title";
import { appIcons } from "@/lib/icons";
import { GuidebookNav } from "./guidebook-nav";
import { GuidebookTopic } from "./guidebook-topic";
import { SECTIONS } from "./sections";

interface GuidebookDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** How to use Mesto, one short topic at a time. */
export function GuidebookDialog({ open, onOpenChange }: GuidebookDialogProps) {
  const [activeId, setActiveId] = React.useState(SECTIONS[0].id);
  const active = SECTIONS.find((section) => section.id === activeId) ?? SECTIONS[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(36rem,calc(100dvh-2rem))] flex-col gap-4 overflow-hidden sm:h-[min(26rem,calc(100dvh-2rem))] sm:max-w-3xl">
        <IconDialogHeader
          icon={appIcons.guidebook}
          title="Guidebook"
          description={
            <>
              How to use <span translate="no">Mesto</span>, one topic at a time.
            </>
          }
          descriptionClassName=""
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:gap-6">
          <GuidebookNav sections={SECTIONS} activeId={active.id} onSelect={setActiveId} />

          {/* Keyed, so that each topic starts at its top. */}
          <GuidebookTopic key={active.id} section={active} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
