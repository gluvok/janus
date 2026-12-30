import { zodResolver } from "@hookform/resolvers/zod";
import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { fetch } from "void/client";

import {
  FormField,
  FormRequiredNotice,
  FormRootError,
  SubmitButton,
  setFormServerError,
} from "@/components/forms";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import {
  MAX_CENTERS_PER_FACTORY,
  type AddCentersInput,
  type AddedCenters,
  addCentersSchema,
} from "@/schemas/onboarding";

import { ADMIN_PANEL_PATH } from "./admin-panel-path";
import { FactoryCombobox } from "./factory-combobox";
import { addCentersToCache, useAdminFactories } from "./use-admin-factories";

export function AddCentersStep({
  password,
  onAdded,
}: {
  password: string;
  onAdded: (added: AddedCenters) => void;
}) {
  const queryClient = useQueryClient();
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
      const res: { data: AddedCenters; message: string } = await fetch(
        `/api${ADMIN_PANEL_PATH}/factories/centers`,
        {
          method: "POST",
          body: values,
          headers: { "x-admin-password": password },
          retry: 0,
        },
      );
      toast.add({ type: "success", title: "Centers added", description: res.message });
      addCentersToCache(queryClient, values.factory_id, res.data.centers.length);
      onAdded(res.data);
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Could not add centers",
        description: setFormServerError(setError, err, "Something went wrong."),
      });
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FormRootError control={control} />
      <FormRequiredNotice />
      <FieldGroup className="grid grid-cols-5 gap-3">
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

        <FormField control={control} name="centers" label="New centers" className="col-span-2">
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

      <SubmitButton isSubmitting={isSubmitting} icon={PlusSignIcon} label="Add centers" />
    </form>
  );
}
