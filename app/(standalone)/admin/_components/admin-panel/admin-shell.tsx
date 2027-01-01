"use client";

import { Activity, useCallback, useEffect, useRef, useState } from "react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { ConfirmActionDialog } from "@/components/dialogs/confirm-action-dialog";
import type { AddedCenters, CreatedFactory } from "@/lib/schemas/onboarding";
import { cn } from "@/lib/utils";
import { useLetterheadStore } from "@/stores/use-letterhead-store";
import { ReportUnsavedContext } from "../shared/unsaved-forms";
import { LettersStep } from "../letters/letters-step";
import { QuoteStep } from "../quote/quote-step";
import { AddCentersStep } from "./add-centers-step";
import { AdminNav } from "./admin-nav";
import { ADMIN_TASK_IDS, ADMIN_TASKS, FIRST_TASK, type AdminTaskId } from "./admin-tasks";
import { CreateFactoryStep } from "./create-factory-step";
import { CreatedStep } from "./created-step";
import { FactoryAccessStep } from "./factory-access-step";
import { SupportStep } from "./support-step";
import { useAdminDiscard } from "./use-admin-discard";
import { useIsAdminCreating } from "./use-admin-create";
import { useOneTimeResult } from "./use-one-time-result";
import { useUnsavedFormsGuard } from "./use-unsaved-forms-guard";

const FACTORY_TASKS: AdminTaskId[] = ["new-factory", "add-centers", "factory-access"];

function getContainerWidth(
  taskId: AdminTaskId,
  letterKind: string | null,
  isEditingOrMissingLetterhead: boolean,
): string {
  if (FACTORY_TASKS.includes(taskId)) return "max-w-lg";
  if (
    taskId === "support" ||
    taskId === "relieving" ||
    taskId === "experience" ||
    (letterKind !== null && isEditingOrMissingLetterhead)
  ) {
    return "max-w-2xl";
  }
  return "max-w-5xl";
}
export function AdminShell({ password, onLock }: { password: string; onLock: () => void }) {
  const [taskId, setTaskId] = useQueryState(
    "task",
    parseAsStringLiteral(ADMIN_TASK_IDS).withDefault(FIRST_TASK.id),
  );
  const created = useOneTimeResult<CreatedFactory>();
  const added = useOneTimeResult<AddedCenters>();
  const isCreating = useIsAdminCreating();
  const [isEditingLetterhead, setIsEditingLetterhead] = useState(false);
  const isLetterheadMissing = useLetterheadStore((state) => state.letterhead === null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const task = ADMIN_TASKS.find(({ id }) => id === taskId) ?? FIRST_TASK;
  const letterKind =
    taskId === "new-factory" ||
    taskId === "add-centers" ||
    taskId === "factory-access" ||
    taskId === "support" ||
    taskId === "quote"
      ? null
      : taskId;
  const containerWidth = getContainerWidth(
    taskId,
    letterKind,
    isLetterheadMissing || isEditingLetterhead,
  );

  // A new view starts at its heading, for the eye and for screen readers.
  const startAtHeading = useCallback(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    startAtHeading();
  }, [startAtHeading, taskId]);

  const { reportUnsaved, hasUnsavedForms } = useUnsavedFormsGuard({
    hasUnsavedKeys: created.isUnsaved || added.isUnsaved,
    isCreating,
  });

  const {
    dialog: discardDialog,
    confirmReset,
    confirmLock,
  } = useAdminDiscard({
    hasCreatedUnsaved: created.isUnsaved,
    hasAddedUnsaved: added.isUnsaved,
    hasUnsavedForms,
    onLock,
    onAfterReset: startAtHeading,
  });
  const discard = discardDialog.value;

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-foreground focus:shadow-md focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>
      <AdminNav
        current={taskId}
        onSelect={(next) => void setTaskId(next)}
        canLock={!isCreating}
        onLock={confirmLock}
      />
      <main
        id="admin-main"
        tabIndex={-1}
        className="min-w-0 flex-1 px-4 pt-4 pb-8 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-6 lg:px-6 lg:pt-5 **:scroll-mt-24 **:scroll-mb-20 lg:**:scroll-mt-16"
      >
        <div className={cn("mx-auto flex w-full flex-col gap-4", containerWidth)}>
          <div className="flex flex-col gap-0.5">
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="w-fit rounded-sm font-heading text-xl leading-tight font-bold tracking-tight text-balance outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {letterKind ? `${task.title} Letter` : task.title}
            </h1>
            <p className="max-w-prose text-xs text-pretty text-muted-foreground">
              {task.description}
            </p>
          </div>

          <ReportUnsavedContext value={reportUnsaved}>
            <Activity mode={taskId === "new-factory" ? "visible" : "hidden"}>
              {created.result ? (
                <CreatedStep
                  title={`${created.result.factory.name} Is Ready`}
                  description="Give its admin the username and password below."
                  result={created.result}
                  onDownload={created.markDownloaded}
                  resetLabel="Create Another Factory"
                  onReset={() => confirmReset(created, true)}
                />
              ) : (
                <CreateFactoryStep
                  password={password}
                  onCreated={(result) => {
                    created.show(result);
                    startAtHeading();
                  }}
                />
              )}
            </Activity>
            <Activity mode={taskId === "add-centers" ? "visible" : "hidden"}>
              {added.result ? (
                <CreatedStep
                  title={`Centers Added to ${added.result.factory.name}`}
                  description="Its admin and existing centers are unchanged."
                  result={added.result}
                  onDownload={added.markDownloaded}
                  resetLabel="Add More Centers"
                  onReset={() => confirmReset(added, false)}
                />
              ) : (
                <AddCentersStep
                  password={password}
                  onAdded={(result) => {
                    added.show(result);
                    startAtHeading();
                  }}
                />
              )}
            </Activity>
            <Activity mode={taskId === "factory-access" ? "visible" : "hidden"}>
              <FactoryAccessStep password={password} />
            </Activity>
            <Activity mode={taskId === "support" ? "visible" : "hidden"}>
              <SupportStep password={password} />
            </Activity>
            <Activity mode={taskId === "quote" ? "visible" : "hidden"}>
              <QuoteStep />
            </Activity>
            <Activity mode={letterKind ? "visible" : "hidden"}>
              <LettersStep
                kind={letterKind}
                isEditing={isEditingLetterhead}
                onEditingChange={setIsEditingLetterhead}
                onViewChange={startAtHeading}
              />
            </Activity>
          </ReportUnsavedContext>
        </div>
      </main>

      {discard ? (
        <ConfirmActionDialog
          open={discardDialog.open}
          onOpenChange={discardDialog.setOpen}
          title={discard.title}
          description={discard.description}
          icon={discard.icon}
          confirmLabel={discard.label}
          onConfirm={() => discard.run()}
        />
      ) : null}
    </div>
  );
}
