"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Factory01Icon } from "@hugeicons/core-free-icons";
import {
  FormField,
  FormRequiredNotice,
  FormRootError,
  setFormServerError,
} from "@/components/forms";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { ADMIN_PANEL_PATH } from "@/lib/auth/admin-panel-path";
import { http } from "@/lib/http";
import {
  MAX_CENTERS_PER_FACTORY,
  createFactorySchema,
  type CreateFactoryInput,
  type CreatedFactory,
} from "@/lib/schemas/onboarding";
import { SubmitButton } from "@/components/forms";
import { addFactoryToCache } from "./use-admin-factories";

export function CreateFactoryStep({
  password,
  onCreated,
}: {
  password: string;
  onCreated: (created: CreatedFactory) => void;
}) {
  const queryClient = useQueryClient();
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
      const res = await http.post<{ data: CreatedFactory; message: string }>(
        `/api${ADMIN_PANEL_PATH}/factories`,
        values,
        { headers: { "x-admin-password": password } },
      );
      toast.add({ type: "success", title: "Factory created", description: res.data.message });
      const { factory, centers } = res.data.data;
      addFactoryToCache(queryClient, { ...factory, center_count: centers.length });
      onCreated(res.data.data);
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Could not create factory",
        description: setFormServerError(setError, err, "Something went wrong."),
      });
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FormRootError control={control} />
      <FormRequiredNotice />
      <FieldGroup className="grid grid-cols-5 gap-3">
        <FormField control={control} name="name" label="Factory name" className="col-span-3">
          {(field) => (
            <Input
              {...field}
              placeholder="e.g. Acme Sugar"
              autoComplete="off"
              className="h-8 text-xs"
            />
          )}
        </FormField>

        <FormField control={control} name="centers" label="Centers" className="col-span-2">
          {({ value, onChange, ...field }) => (
            <Input
              {...field}
              type="number"
              min={1}
              max={MAX_CENTERS_PER_FACTORY}
              step={1}
              value={Number.isNaN(value) ? "" : value}
              onChange={(event) => onChange(event.target.valueAsNumber)}
              className="h-8 text-xs"
            />
          )}
        </FormField>
      </FieldGroup>

      <SubmitButton isSubmitting={isSubmitting} icon={Factory01Icon} label="Create factory" />
    </form>
  );
}
