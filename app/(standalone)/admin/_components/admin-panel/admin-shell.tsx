"use client";

import { Activity, useEffect, useRef, useState } from "react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useQueryClient } from "@tanstack/react-query";
import { Delete02Icon, SquareLock02Icon } from "@hugeicons/core-free-icons";
import { ConfirmActionDialog } from "@/components/dialogs/confirm-action-dialog";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import type { AppIcon } from "@/lib/icons";
import { queryKeys } from "@/lib/query-keys";
import type { AddedCenters, CreatedFactory } from "@/lib/schemas/onboarding";
import { cn } from "@/lib/utils";
import { useLetterheadStore } from "@/stores/use-letterhead-store";
import { ReportUnsavedContext } from "../shared/unsaved-forms";
import { LettersStep } from "../letters/letters-step";
import { QuoteStep } from "../quote/quote-step";
import { AddCentersStep } from "./add-centers-step";
import { AdminNav } from "./admin-nav";
import { ADMIN_TASK_IDS, ADMIN_TASKS, FIRST_TASK } from "./admin-tasks";
import { CreateFactoryStep } from "./create-factory-step";
import { CreatedStep } from "./created-step";
import { useIsAdminCreating } from "./use-admin-create";
import { useOneTimeResult } from "./use-one-time-result";

/** An action that drops something that can't be brought back. */
interface Discard {
  title: string;
  /** What is lost. */
  description: string;
  label: string;
  icon: AppIcon;
  run: () => void;
}

/** A new factory's admin password goes with its keys. */
const keysLost = (hasPassword: boolean) =>
  `The new API keys ${hasPassword ? "and the admin password " : ""}can't be shown again. Download them first.`;

/** The unlocked panel. Every task stays mounted, so moving between them loses nothing typed. */
export function AdminShell({ password, onLock }: { password: string; onLock: () => void }) {
  const queryClient = useQueryClient();
  const [taskId, setTaskId] = useQueryState(
    "task",
    parseAsStringLiteral(ADMIN_TASK_IDS).withDefault(FIRST_TASK.id),
  );
  const created = useOneTimeResult<CreatedFactory>();
  const added = useOneTimeResult<AddedCenters>();
  const isCreating = useIsAdminCreating();
  const [isEditingLetterhead, setIsEditingLetterhead] = useState(false);
  const isLetterheadMissing = useLetterheadStore((state) => state.letterhead === null);
  const discardDialog = useRetainedDialog<Discard>();
  const discard = discardDialog.value;
  // The quote and letter forms that hold typed values.
  const unsavedForms = useRef(new Set<string>());
  const headingRef = useRef<HTMLHeadingElement>(null);

  const task = ADMIN_TASKS.find(({ id }) => id === taskId) ?? FIRST_TASK;
  const letterKind =
    taskId === "new-factory" || taskId === "add-centers" || taskId === "quote" ? null : taskId;
  const containerWidth =
    taskId === "new-factory" || taskId === "add-centers"
      ? "max-w-lg"
      : taskId === "relieving" ||
          taskId === "experience" ||
          (letterKind !== null && (isLetterheadMissing || isEditingLetterhead))
        ? "max-w-2xl"
        : "max-w-5xl";

  // A new view starts at its heading, for the eye and for screen readers.
  const startAtHeading = () => {
    window.scrollTo({ top: 0, behavior: "instant" });
    headingRef.current?.focus({ preventScroll: true });
  };
  useEffect(startAtHeading, [taskId]);

  const reportUnsaved = (formId: string, isUnsaved: boolean) => {
    if (isUnsaved) unsavedForms.current.add(formId);
    else unsavedForms.current.delete(formId);
  };

  // Closing or reloading the page loses keys that were not downloaded, or are on their way.
  const mustStay = created.isUnsaved || added.isUnsaved || isCreating;
  useEffect(() => {
    if (!mustStay) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [mustStay]);

  /** Runs `run`, after a warning when it would lose something. */
  const confirmDiscard = (isLossy: boolean, next: Discard) => {
    if (!isLossy) return next.run();
    discardDialog.show(next);
  };

  const reset = (result: typeof created | typeof added) =>
    confirmDiscard(result.isUnsaved, {
      title: "Discard the API Keys?",
      description: keysLost(result === created),
      label: "Discard keys",
      icon: Delete02Icon,
      run: () => {
        result.clear();
        startAtHeading();
      },
    });

  const lock = () => {
    const losses = [
      (created.isUnsaved || added.isUnsaved) && keysLost(created.isUnsaved),
      unsavedForms.current.size > 0 &&
        "The quote, letter or company details you started will be cleared.",
    ].filter(Boolean);
    confirmDiscard(losses.length > 0, {
      title: "Lock the Panel?",
      description: losses.join(" "),
      label: "Lock panel",
      icon: SquareLock02Icon,
      run: () => {
        queryClient.removeQueries({ queryKey: queryKeys.adminFactories });
        onLock();
      },
    });
  };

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
        onLock={lock}
      />
      <main
        id="admin-main"
        className="min-w-0 flex-1 px-4 pt-4 pb-8 sm:px-6 lg:px-6 lg:pt-5 **:scroll-mt-24 **:scroll-mb-20 lg:**:scroll-mt-16"
      >
        <div className={cn("mx-auto flex w-full flex-col gap-4", containerWidth)}>
          <div className="flex flex-col gap-0.5">
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="font-heading text-xl leading-tight font-bold tracking-tight outline-none"
            >
              {letterKind ? `${task.title} letter` : task.title}
            </h1>
            <p className="max-w-prose text-xs text-pretty text-muted-foreground">
              {task.description}
            </p>
          </div>

          <Activity mode={taskId === "new-factory" ? "visible" : "hidden"}>
            {created.result ? (
              <CreatedStep
                title={`${created.result.factory.name} is ready`}
                description="Give its admin the username and password below."
                result={created.result}
                onDownload={created.markDownloaded}
                resetLabel="Create another factory"
                onReset={() => reset(created)}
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
                title={`Centers added to ${added.result.factory.name}`}
                description="Its admin and existing centers are unchanged."
                result={added.result}
                onDownload={added.markDownloaded}
                resetLabel="Add more centers"
                onReset={() => reset(added)}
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
          <ReportUnsavedContext value={reportUnsaved}>
            <Activity mode={taskId === "quote" ? "visible" : "hidden"}>
              <QuoteStep />
            </Activity>
            <Activity mode={letterKind ? "visible" : "hidden"}>
              <LettersStep
                kind={letterKind}
                onViewChange={startAtHeading}
                onEditingChange={setIsEditingLetterhead}
              />
            </Activity>
          </ReportUnsavedContext>
        </div>
      </main>

      {discard && (
        <ConfirmActionDialog
          open={discardDialog.open}
          onOpenChange={discardDialog.setOpen}
          title={discard.title}
          description={discard.description}
          icon={discard.icon}
          confirmLabel={discard.label}
          errorTitle="Nothing was discarded."
          errorToastTitle="Something Went Wrong"
          errorFallback="Try again."
          onConfirm={async () => discard.run()}
        />
      )}
    </div>
  );
}
