"use client";

import { Activity, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Factory01Icon, PlusSignIcon, SquareLock02Icon } from "@hugeicons/core-free-icons";
import { ConfirmActionDialog } from "@/components/dialogs/confirm-action-dialog";
import type { AppIcon } from "@/lib/icons";
import { queryKeys } from "@/lib/query-keys";
import type { AddedCenters, CreatedFactory } from "@/lib/schemas/onboarding";
import { LettersStep } from "../letters/letters-step";
import { QuoteStep } from "../quote/quote-step";
import { AddCentersStep } from "./add-centers-step";
import { AdminNav } from "./admin-nav";
import { ADMIN_TASK_GROUPS, FIRST_TASK, type AdminTaskId } from "./admin-tasks";
import { CreateFactoryStep } from "./create-factory-step";
import { CreatedStep } from "./created-step";
import { useIsAdminCreating } from "./use-admin-create";
import { useOneTimeResult } from "./use-one-time-result";

const TASKS = ADMIN_TASK_GROUPS.flatMap((group) => group.tasks);

/** An action that drops the API keys on hand. */
interface Discard {
  title: string;
  label: string;
  icon: AppIcon;
  /** A new factory's admin password goes with its keys. */
  losesPassword: boolean;
  run: () => void;
}

/** The unlocked panel. Every task stays mounted, so moving between them loses nothing typed. */
export function AdminShell({ password, onLock }: { password: string; onLock: () => void }) {
  const queryClient = useQueryClient();
  const [taskId, setTaskId] = useState<AdminTaskId>(FIRST_TASK.id);
  const created = useOneTimeResult<CreatedFactory>();
  const added = useOneTimeResult<AddedCenters>();
  const isCreating = useIsAdminCreating();
  const [discard, setDiscard] = useState<Discard | null>(null);
  const [isDiscardOpen, setIsDiscardOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const task = TASKS.find(({ id }) => id === taskId) ?? FIRST_TASK;
  const letterKind =
    taskId === "new-factory" || taskId === "add-centers" || taskId === "quote" ? null : taskId;

  // A new view starts at its heading, for the eye and for screen readers.
  const startAtHeading = () => {
    window.scrollTo({ top: 0, behavior: "instant" });
    headingRef.current?.focus({ preventScroll: true });
  };
  useEffect(startAtHeading, [taskId]);

  /** Runs `run`, after a warning when it would lose keys that were not downloaded. */
  const discardKeys = (isUnsaved: boolean, next: Discard) => {
    if (!isUnsaved) return next.run();
    setDiscard(next);
    setIsDiscardOpen(true);
  };

  const reset = (result: typeof created | typeof added, label: string, icon: AppIcon) =>
    discardKeys(result.isUnsaved, {
      title: "Discard the API Keys?",
      label,
      icon,
      losesPassword: result === created,
      run: () => {
        result.clear();
        startAtHeading();
      },
    });

  const lock = () =>
    discardKeys(created.isUnsaved || added.isUnsaved, {
      title: "Lock the Panel?",
      label: "Lock panel",
      icon: SquareLock02Icon,
      losesPassword: created.isUnsaved,
      run: () => {
        queryClient.removeQueries({ queryKey: queryKeys.adminFactories });
        onLock();
      },
    });

  return (
    <div className="flex min-h-svh flex-col bg-background md:flex-row">
      <AdminNav current={taskId} onSelect={setTaskId} canLock={!isCreating} onLock={lock} />
      <main className="min-w-0 flex-1 px-4 pt-6 pb-8 md:px-8 md:pt-10 **:scroll-mt-28 **:scroll-mb-24 md:**:scroll-mt-6">
        <div className="@container mx-auto flex w-full max-w-5xl flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="outline-none font-heading text-2xl font-bold tracking-tight"
            >
              {letterKind ? `${task.title} letter` : task.title}
            </h1>
            <p className="text-sm text-pretty text-muted-foreground">{task.description}</p>
          </div>

          <Activity mode={taskId === "new-factory" ? "visible" : "hidden"}>
            {created.result ? (
              <CreatedStep
                title={`${created.result.factory.name} is ready`}
                description="Give its admin the username and password below."
                result={created.result}
                onDownload={created.markDownloaded}
                resetLabel="Create another factory"
                onReset={() => reset(created, "Create another factory", Factory01Icon)}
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
                onReset={() => reset(added, "Add more centers", PlusSignIcon)}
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
          <Activity mode={taskId === "quote" ? "visible" : "hidden"}>
            <QuoteStep />
          </Activity>
          <Activity mode={letterKind ? "visible" : "hidden"}>
            <LettersStep kind={letterKind} onViewChange={startAtHeading} />
          </Activity>
        </div>
      </main>

      {discard && (
        <ConfirmActionDialog
          open={isDiscardOpen}
          onOpenChange={setIsDiscardOpen}
          title={discard.title}
          description={
            discard.losesPassword
              ? "The new API keys and the admin password can't be shown again. Download them first."
              : "The new API keys can't be shown again. Download them first."
          }
          icon={discard.icon}
          confirmLabel={discard.label}
          errorTitle="Nothing was discarded."
          errorToastTitle="Couldn't Discard the Keys"
          errorFallback="Something went wrong."
          onConfirm={async () => discard.run()}
        />
      )}
    </div>
  );
}
