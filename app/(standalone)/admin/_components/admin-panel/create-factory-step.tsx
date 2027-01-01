"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Factory01Icon } from "@hugeicons/core-free-icons";
import { FormField, FormNotice, reportFormServerError, SubmitButton } from "@/components/forms";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { isReplyLost } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";
import {
  createFactorySchema,
  type CreateFactoryInput,
  type CreatedFactory,
} from "@/lib/schemas/onboarding";
import { FormActions } from "../shared/form-actions";
import { useReportUnsaved } from "../shared/unsaved-forms";
import { CentersInput } from "./centers-input";
import { addFactoryToCache } from "./use-admin-factories";
import { useAdminCreate } from "./use-admin-create";

const REPLY_LOST_MESSAGE =
  "The factory may already have been created. Look for it under Factory Access before trying again: a new admin password and API key can be made there.";

export function CreateFactoryStep({
  password,
  onCreated,
}: {
  password: string;
  onCreated: (created: CreatedFactory) => void;
}) {
  const queryClient = useQueryClient();
  const createFactory = useAdminCreate<CreateFactoryInput, CreatedFactory>("/factories", password);
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(createFactorySchema),
    defaultValues: { name: "", email: "", centers: 1 },
  });
  const clearUnsaved = useReportUnsaved(isDirty);

  const onSubmit = async (values: CreateFactoryInput) => {
    try {
      const { data, message } = await createFactory(values);
      toast.add({ type: "success", title: "Factory Created", description: message });
      addFactoryToCache(queryClient, { ...data.factory, center_count: data.centers.length });
      clearUnsaved();
      onCreated(data);
    } catch (err: unknown) {
      // The server may have saved the factory and only its reply been lost, so list it if so.
      if (isReplyLost(err)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.adminFactories });
      }
      reportFormServerError(setError, err, {
        title: "Couldn’t Create Factory",
        fallback: "Couldn’t create the factory. Check your connection and try again.",
        noReply: REPLY_LOST_MESSAGE,
      });
    }
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="w-full rounded-xl border border-border/80 bg-card"
    >
      <div className="flex flex-col gap-3 p-4">
        <FormNotice control={control} />
        <FieldGroup className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_6.5rem]">
          <FormField control={control} name="name" label="Factory Name" className="gap-1.5">
            {(field) => (
              <Input
                {...field}
                placeholder="e.g. Acme Sugar…"
                autoComplete="off"
                className="h-8 text-xs"
              />
            )}
          </FormField>

          <FormField control={control} name="centers" label="Centers" className="gap-1.5">
            {(field) => <CentersInput {...field} />}
          </FormField>
        </FieldGroup>

        <FormField
          control={control}
          name="email"
          label="Email"
          required={false}
          className="gap-1.5"
        >
          {(field) => (
            <Input
              {...field}
              type="email"
              placeholder="e.g. alerts@example.com…"
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              className="h-8 text-xs"
            />
          )}
        </FormField>
      </div>

      <FormActions>
        <SubmitButton
          isSubmitting={isSubmitting}
          icon={Factory01Icon}
          label="Create Factory"
          busyLabel="Creating Factory…"
          className="sm:w-auto sm:px-3.5"
        />
      </FormActions>
    </form>
  );
}
