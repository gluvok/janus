"use client";

import * as React from "react";
import { http } from "@/lib/http";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/components/ui/toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { FacetedFilterOption } from "@/components/data-table";
import { CenterCombobox } from "@/components/center-combobox";
import {
  DialogActionFooter,
  DialogIconBadge,
  FormRootError,
  FormRequiredNotice,
  setFormServerError,
} from "@/components/form-primitives";
import { ImageUploadField, imagesErrorMessage } from "@/components/image-upload-field";
import { RequiredFieldLabel } from "@/components/required-field-label";
import { toFormData } from "@/lib/form-data";
import { appIcons } from "@/lib/icons";
import { createManualEntrySchema, type CreateManualEntryInput, type EntryType } from "./types";

export interface AddManualEntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  centerOptions: FacetedFilterOption[];
  onSuccess: () => void;
}

const INITIAL_VALUES: CreateManualEntryInput = {
  vehicle_number: "",
  center_id: 0,
  weight: Number.NaN,
  images: [],
};

export function AddManualEntryDialog({
  open,
  onOpenChange,
  centerOptions,
  onSuccess,
}: AddManualEntryDialogProps) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateManualEntryInput>({
    resolver: zodResolver(createManualEntrySchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: INITIAL_VALUES,
  });
  const [isCompressing, setIsCompressing] = React.useState(false);

  React.useEffect(() => {
    if (open) reset(INITIAL_VALUES);
  }, [open, reset]);

  const onSubmit = async (values: CreateManualEntryInput) => {
    try {
      const { data: response } = await http.post<{
        data: { entry_id: number; type: EntryType; weighment_id: number | null };
      }>("/api/entries/manual", toFormData(values));
      const { entry_id, weighment_id } = response.data;
      toast.add({
        type: "success",
        title: "Manual entry added",
        description: weighment_id
          ? `Entry #${entry_id} recorded as out and paired into Weighment #${weighment_id}.`
          : `Entry #${entry_id} recorded as an in entry for ${values.vehicle_number}.`,
      });
      onOpenChange(false);
      onSuccess();
    } catch (err: unknown) {
      const message = setFormServerError(setError, err, "Failed to add manual entry.");
      toast.add({ type: "error", title: "Failed to add manual entry", description: message });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={appIcons.entries} />
            <DialogTitle>Add Manual Entry</DialogTitle>
          </div>
          <DialogDescription>
            Record a single scale reading. If this vehicle has an open in entry, this reading
            completes the weighment automatically.
          </DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <FormRootError control={control} />
          <FormRequiredNotice />

          <FieldGroup className="gap-3">
            <Field data-invalid={Boolean(errors.vehicle_number)}>
              <RequiredFieldLabel htmlFor="manual-entry-vehicle-number">
                Vehicle Number
              </RequiredFieldLabel>
              <Input
                id="manual-entry-vehicle-number"
                placeholder="e.g. MH12AB1234"
                autoComplete="off"
                {...register("vehicle_number")}
                aria-invalid={Boolean(errors.vehicle_number)}
                className="h-8 font-mono text-xs uppercase"
              />
              {errors.vehicle_number?.message && (
                <FieldError errors={[{ message: errors.vehicle_number.message }]} />
              )}
            </Field>

            <div className="grid grid-cols-3 gap-3">
              <Field data-invalid={Boolean(errors.center_id)} className="col-span-2 min-w-0">
                <RequiredFieldLabel htmlFor="manual-entry-center">Center</RequiredFieldLabel>
                <Controller
                  control={control}
                  name="center_id"
                  render={({ field }) => (
                    <CenterCombobox
                      id="manual-entry-center"
                      options={centerOptions}
                      value={field.value}
                      onChange={field.onChange}
                      invalid={Boolean(errors.center_id)}
                      disabled={isSubmitting}
                    />
                  )}
                />
                {errors.center_id?.message && (
                  <FieldError errors={[{ message: errors.center_id.message }]} />
                )}
              </Field>

              <Field data-invalid={Boolean(errors.weight)} className="min-w-0">
                <RequiredFieldLabel htmlFor="manual-entry-weight">Weight (kg)</RequiredFieldLabel>
                <Input
                  id="manual-entry-weight"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  placeholder="kg"
                  {...register("weight", { valueAsNumber: true })}
                  aria-invalid={Boolean(errors.weight)}
                  className="h-8 text-xs"
                />
                {errors.weight?.message && (
                  <FieldError errors={[{ message: errors.weight.message }]} />
                )}
              </Field>
            </div>

            <Controller
              control={control}
              name="images"
              render={({ field }) => (
                <ImageUploadField
                  id="manual-entry-images"
                  label="Photos"
                  value={field.value}
                  onChange={field.onChange}
                  error={imagesErrorMessage(errors.images)}
                  disabled={isSubmitting}
                  onCompressingChange={setIsCompressing}
                />
              )}
            />
          </FieldGroup>

          <DialogActionFooter
            control={control}
            onCancel={() => onOpenChange(false)}
            submitLabel="Add Entry"
            submitDisabled={isCompressing}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
