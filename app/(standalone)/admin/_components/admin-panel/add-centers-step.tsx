"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { PlusSignIcon } from "@hugeicons/core-free-icons";
import {
  FormField,
  FormRequiredNotice,
  FormRootError,
  reportFormServerError,
  SubmitButton,
} from "@/components/forms";
import { FieldGroup } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import {
  addCentersSchema,
  type AddCentersInput,
  type AddedCenters,
} from "@/lib/schemas/onboarding";
import { FormActions } from "../shared/form-actions";
import { CentersInput } from "./centers-input";
import { FactoryCombobox } from "./factory-combobox";
import { addCentersToCache, useAdminFactories } from "./use-admin-factories";
import { useAdminCreate } from "./use-admin-create";

export function AddCentersStep({
  password,
  onAdded,
}: {
  password: string;
  onAdded: (added: AddedCenters) => void;
}) {
  const queryClient = useQueryClient();
  const addCenters = useAdminCreate<AddCentersInput, AddedCenters>("/factories/centers", password);
  const factories = useAdminFactories(password);
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(addCentersSchema),
    defaultValues: { factory_id: 0, centers: 1 },
  });

  const onSubmit = async (values: AddCentersInput) => {
    try {
      const { data, message } = await addCenters(values);
      toast.add({ type: "success", title: "Centers Added", description: message });
      addCentersToCache(queryClient, values.factory_id, data.centers.length);
      onAdded(data);
    } catch (err: unknown) {
      reportFormServerError(setError, err, {
        title: "Couldn't Add Centers",
        fallback: "Something went wrong.",
      });
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">
      <FormRootError control={control} />
      <FormRequiredNotice />
      <FieldGroup className="grid grid-cols-4 gap-3">
        <FormField control={control} name="factory_id" label="Factory" className="col-span-3">
          {({ value, onChange, onBlur, ref, id, ...field }) => (
            <FactoryCombobox
              id={id}
              ref={ref}
              factories={factories.data ?? []}
              value={value}
              onChange={onChange}
              onBlur={onBlur}
              status={factories.isPending ? "loading" : factories.isError ? "error" : "ready"}
              onRetry={() => void factories.refetch()}
              invalid={field["aria-invalid"]}
              disabled={field.disabled}
            />
          )}
        </FormField>

        <FormField control={control} name="centers" label="Centers" className="col-span-1">
          {(field) => <CentersInput {...field} />}
        </FormField>
      </FieldGroup>

      <FormActions>
        <SubmitButton isSubmitting={isSubmitting} icon={PlusSignIcon} label="Add centers" />
      </FormActions>
    </form>
  );
}
