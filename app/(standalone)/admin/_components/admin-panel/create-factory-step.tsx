"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Factory01Icon } from "@hugeicons/core-free-icons";
import {
  FormField,
  FormRequiredNotice,
  FormRootError,
  reportFormServerError,
  SubmitButton,
} from "@/components/forms";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import {
  createFactorySchema,
  type CreateFactoryInput,
  type CreatedFactory,
} from "@/lib/schemas/onboarding";
import { FormActions } from "../shared/form-actions";
import { CentersInput } from "./centers-input";
import { addFactoryToCache } from "./use-admin-factories";
import { useAdminCreate } from "./use-admin-create";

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
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(createFactorySchema),
    defaultValues: { name: "", centers: 1 },
  });

  const onSubmit = async (values: CreateFactoryInput) => {
    try {
      const { data, message } = await createFactory(values);
      toast.add({ type: "success", title: "Factory Created", description: message });
      addFactoryToCache(queryClient, { ...data.factory, center_count: data.centers.length });
      onCreated(data);
    } catch (err: unknown) {
      reportFormServerError(setError, err, {
        title: "Couldn't Create Factory",
        fallback: "Something went wrong.",
      });
    }
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="rounded-xl border border-border/80 bg-card"
    >
      <div className="flex flex-col gap-6 p-5 sm:p-6">
        <FormRootError control={control} />
        <FormRequiredNotice />
        <FieldGroup className="grid gap-4 sm:grid-cols-4">
          <FormField control={control} name="name" label="Factory name" className="sm:col-span-3">
            {(field) => (
              <Input
                {...field}
                placeholder="e.g. Acme Sugar"
                autoComplete="off"
                className="h-9 text-xs"
              />
            )}
          </FormField>

          <FormField control={control} name="centers" label="Centers" className="sm:col-span-1">
            {(field) => <CentersInput {...field} />}
          </FormField>
        </FieldGroup>
      </div>

      <FormActions>
        <SubmitButton
          isSubmitting={isSubmitting}
          icon={Factory01Icon}
          label="Create factory"
          className="h-9 sm:w-auto sm:px-4"
        />
      </FormActions>
    </form>
  );
}
