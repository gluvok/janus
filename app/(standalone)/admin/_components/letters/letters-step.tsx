"use client";

import { Activity, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Letterhead } from "@/lib/schemas/letters";
import { useLetterheadStore } from "@/stores/use-letterhead-store";
import { ExperienceForm } from "./experience-form";
import { HikeForm } from "./hike-form";
import { LetterheadForm } from "./letterhead-form";
import { OfferForm } from "./offer-form";
import { RelievingForm } from "./relieving-form";

const LETTERS = [
  { kind: "offer", Form: OfferForm },
  { kind: "hike", Form: HikeForm },
  { kind: "relieving", Form: RelievingForm },
  { kind: "experience", Form: ExperienceForm },
] as const;

export type LetterKind = (typeof LETTERS)[number]["kind"];

/** The form of the chosen letter, or none while the panel shows something else. */
export function LettersStep({
  kind,
  onViewChange,
}: {
  kind: LetterKind | null;
  /** Called when the company details take the letter's place, or the other way round. */
  onViewChange: () => void;
}) {
  const { letterhead, setLetterhead } = useLetterheadStore();
  const [isEditing, setIsEditing] = useState(false);

  const editDetails = (next: boolean) => {
    setIsEditing(next);
    onViewChange();
  };
  const save = (saved: Letterhead) => {
    setLetterhead(saved);
    editDetails(false);
  };

  if (!letterhead) return <LetterheadForm letterhead={null} onSave={save} />;

  const letterheadBar = (
    <div className="flex items-center justify-between gap-3 rounded-t-xl border-b border-border/80 bg-muted/35 px-5 py-3 text-xs sm:px-6">
      <p className="min-w-0 wrap-anywhere text-muted-foreground">
        From <span className="font-medium text-foreground">{letterhead.company_name}</span>, signed
        by <span className="font-medium text-foreground">{letterhead.signatory_name}</span>
      </p>
      <Button
        type="button"
        variant="outline"
        size="lg"
        onClick={() => editDetails(true)}
        className="h-8 shrink-0 px-2.5 text-xs font-medium cursor-pointer"
      >
        Edit details
      </Button>
    </div>
  );

  return (
    <>
      {isEditing && (
        <LetterheadForm letterhead={letterhead} onSave={save} onCancel={() => editDetails(false)} />
      )}
      {/* Hidden and not unmounted, so a half-filled letter survives an edit of the details. */}
      <Activity mode={isEditing ? "hidden" : "visible"}>
        {/* Every form stays mounted, so looking at another letter doesn't clear this one. */}
        {LETTERS.map((letter) => (
          <Activity key={letter.kind} mode={letter.kind === kind ? "visible" : "hidden"}>
            <letter.Form letterhead={letterhead} header={letterheadBar} />
          </Activity>
        ))}
      </Activity>
    </>
  );
}
