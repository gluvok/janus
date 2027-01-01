"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { FormField, FormNotice, reportFormServerError, SubmitButton } from "@/components/forms";
import { FieldGroup } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { isReplyLost, UserFacingError } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";
import {
  addCentersSchema,
  type AddCentersInput,
  type AddCentersRequest,
  type AddedCenters,
} from "@/lib/schemas/onboarding";
import { FormActions } from "../shared/form-actions";
import { useReportUnsaved } from "../shared/unsaved-forms";
import { CentersInput } from "./centers-input";
import { FactoryCombobox } from "./factory-combobox";
import { addCentersToCache, useAdminFactories } from "./use-admin-factories";
import { useAdminCreate } from "./use-admin-create";

const REPLY_LOST_MESSAGE =
  "The centers may already have been added. Try again to find out: they won’t be added twice.";

export function AddCentersStep({
  password,
  onAdded,
}: {
  password: string;
  onAdded: (added: AddedCenters) => void;
}) {
  const queryClient = useQueryClient();
  // No centers come back when an earlier attempt had added them.
  const addCenters = useAdminCreate<AddCentersRequest, AddedCenters | null>(
    "/factories/centers",
    password,
  );
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const factories = useAdminFactories(password);
  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(addCentersSchema),
    defaultValues: { factory_id: 0, centers: 1 },
  });
  const clearUnsaved = useReportUnsaved(isDirty);

  const onSubmit = async (values: AddCentersInput) => {
    try {
      const { data, message } = await addCenters({ ...values, idempotency_key: idempotencyKey });
      if (!data) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.adminFactories });
        setIdempotencyKey(crypto.randomUUID());
        reset();
        clearUnsaved();
        reportFormServerError(setError, new UserFacingError(message), {
          title: "Centers Already Added",
          fallback: message,
        });
        return;
      }
      toast.add({ type: "success", title: "Centers Added", description: message });
      addCentersToCache(queryClient, values.factory_id, data.centers.length);
      clearUnsaved();
      onAdded(data);
    } catch (err: unknown) {
      // The server may have added them and only its reply been lost, so show the new count if so.
      if (isReplyLost(err)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.adminFactories });
      }
      reportFormServerError(setError, err, {
        title: "Couldn’t Add Centers",
        fallback: "Couldn’t add centers. Check your connection and try again.",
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
          <FormField control={control} name="factory_id" label="Factory" className="gap-1.5">
            {(field) => (
              <FactoryCombobox
                {...field}
                factories={factories.data ?? []}
                status={factories.isPending ? "loading" : factories.isError ? "error" : "ready"}
                onRetry={() => void factories.refetch()}
              />
            )}
          </FormField>

          <FormField control={control} name="centers" label="Centers" className="gap-1.5">
            {(field) => <CentersInput {...field} />}
          </FormField>
        </FieldGroup>
      </div>

      <FormActions>
        <SubmitButton
          isSubmitting={isSubmitting}
          icon={PlusSignIcon}
          label="Add Centers"
          busyLabel="Adding Centers…"
          className="sm:w-auto sm:px-3.5"
        />
      </FormActions>
    </form>
  );
}
