import { useEffect, type ReactNode } from "react";
import {
  useForm,
  type Control,
  type DefaultValues,
  type FieldValues,
  type Resolver,
} from "react-hook-form";
import type * as z from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { FormRequiredNotice, SubmitButton } from "@/components/forms";
import { FormActions } from "../shared/form-actions";
import { runDownload } from "../shared/run-download";
import { useReportUnsaved } from "../shared/unsaved-forms";

/** The frame every letter's form shares: its state, the required notice and the button. */
export function LetterForm<Values extends FieldValues, Letter>({
  schema,
  defaultValues,
  onDownload,
  submitLabel,
  summary,
  children,
}: {
  schema: z.ZodType<Letter, FieldValues>;
  defaultValues: DefaultValues<Values>;
  onDownload: (letter: Letter) => Promise<void>;
  submitLabel: string;
  /** What the letter comes to, beside the button. */
  summary?: (control: Control<Values>) => ReactNode;
  children: (control: Control<Values>) => ReactNode;
}) {
  const {
    control,
    handleSubmit,
    subscribe,
    trigger,
    formState: { isSubmitting, isDirty },
  } = useForm<Values, unknown, Letter>({
    // A salary form holds both regimes' fields while its schema takes one regime's at a time,
    // which the resolver's types can't express.
    resolver: zodResolver(schema) as unknown as Resolver<Values, unknown, Letter>,
    defaultValues,
  });

  useReportUnsaved(isDirty);

  // The fields only read and write values, so they needn't know what the schema returns.
  const fieldControl = control as unknown as Control<Values>;

  // Some checks compare two fields but show under one. After a failed submit only the edited
  // field is checked again, so check them all, or fixing the other one would leave the error.
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ isSubmitted }) => {
          if (isSubmitted) void trigger();
        },
      }),
    [subscribe, trigger],
  );

  return (
    <form
      noValidate
      onSubmit={handleSubmit((letter) => runDownload(() => onDownload(letter)))}
      className="flex flex-col gap-6"
    >
      <FormRequiredNotice />
      {children(fieldControl)}
      <FormActions summary={summary?.(fieldControl)}>
        <SubmitButton isSubmitting={isSubmitting} icon={Download01Icon} label={submitLabel} />
      </FormActions>
    </form>
  );
}
