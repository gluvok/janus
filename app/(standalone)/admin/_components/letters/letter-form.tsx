import { useEffect, type ReactNode } from "react";
import {
  FormProvider,
  useForm,
  type DefaultValues,
  type FieldValues,
  type Path,
  type Resolver,
} from "react-hook-form";
import type * as z from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { FormRequiredNotice, SubmitButton } from "@/components/forms";
import { cn } from "@/lib/utils";
import { FormActions, FormSummaryRail } from "../shared/form-actions";
import { runDownload } from "../shared/run-download";
import { useReportUnsaved } from "../shared/unsaved-forms";

/** The frame every letter’s form shares: FormProvider context, required notice, and download action. */
export function LetterForm<Values extends FieldValues, Letter>({
  schema,
  defaultValues,
  onDownload,
  submitLabel,
  busyLabel = "Preparing Letter…",
  revalidateTargets,
  header,
  summary,
  children,
}: {
  schema: z.ZodType<Letter, FieldValues>;
  defaultValues: DefaultValues<Values>;
  onDownload: (letter: Letter) => Promise<void>;
  submitLabel: string;
  busyLabel?: string;
  /** Maps a changed field name to dependent field paths that share a cross-field rule. */
  revalidateTargets?: Readonly<Record<string, readonly Path<Values>[]>>;
  /** Optional metadata strip rendered inside the top of the form sheet. */
  header?: ReactNode;
  /** What the letter comes to, shown in a sticky summary rail on desktop. */
  summary?: ReactNode;
  children: ReactNode;
}) {
  const form = useForm<Values, unknown, Letter>({
    // A salary form holds both regimes’ fields while its schema takes one regime’s at a time,
    // which the resolver’s types can’t express.
    resolver: zodResolver(schema) as unknown as Resolver<Values, unknown, Letter>,
    defaultValues,
  });

  const {
    handleSubmit,
    subscribe,
    trigger,
    formState: { isSubmitting, isDirty },
  } = form;

  useReportUnsaved(isDirty);

  // Some checks compare two fields but show under one. After a failed submit only the edited
  // field is checked again, so re-validate its dependent targets when a linked field changes.
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ name, isSubmitted }) => {
          if (!isSubmitted) return;
          if (!revalidateTargets) {
            void trigger();
            return;
          }
          if (!name) return;
          const targets = revalidateTargets[name];
          if (targets?.length) void trigger(targets as Path<Values>[]);
        },
      }),
    [revalidateTargets, subscribe, trigger],
  );

  const hasSummary = summary !== undefined;

  return (
    <FormProvider {...form}>
      <form
        noValidate
        onSubmit={handleSubmit((letter) => runDownload(() => onDownload(letter)))}
        className={cn(
          "w-full",
          hasSummary && "grid gap-4 lg:grid-cols-[minmax(0,1fr)_15rem] lg:items-start",
        )}
      >
        <div className="@container min-w-0 rounded-xl border border-border/80 bg-card">
          {header}
          <div className="flex flex-col gap-4 p-4">
            <FormRequiredNotice />
            {children}
          </div>
          {hasSummary ? null : (
            <FormActions>
              <SubmitButton
                isSubmitting={isSubmitting}
                icon={Download01Icon}
                label={submitLabel}
                busyLabel={busyLabel}
                className="sm:w-auto sm:px-3.5"
              />
            </FormActions>
          )}
        </div>
        {hasSummary ? (
          <FormSummaryRail summary={summary}>
            <SubmitButton
              isSubmitting={isSubmitting}
              icon={Download01Icon}
              label={submitLabel}
              busyLabel={busyLabel}
              className="sm:w-auto sm:px-3.5 lg:w-full"
            />
          </FormSummaryRail>
        ) : null}
      </form>
    </FormProvider>
  );
}
