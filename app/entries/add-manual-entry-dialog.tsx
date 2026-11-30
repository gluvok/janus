"use client";

import * as React from "react";
import axios from "axios";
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
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DialogActionFooter,
  DialogIconBadge,
  FormErrorBanner,
  FormRequiredNotice,
} from "@/components/form-primitives";
import { ImageUploadField } from "@/components/image-upload-field";
import { appIcons } from "@/lib/icons";
import { getErrorMessage } from "@/lib/utils";
import { createManualEntrySchema, type CreateManualEntryInput, type EntryType } from "./types";

export interface CenterOption {
  label: string;
  value: string;
}

export interface AddManualEntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  centerOptions: CenterOption[];
  onSuccess: () => void;
}

const INITIAL_VALUES: CreateManualEntryInput = {
  vehicle_number: "",
  center_id: 0,
  weight: Number.NaN,
  images: [],
};

function toFormData(values: CreateManualEntryInput): FormData {
  const formData = new FormData();
  formData.set("vehicle_number", values.vehicle_number);
  formData.set("center_id", String(values.center_id));
  formData.set("weight", String(values.weight));
  values.images.forEach((file) => formData.append("images", file));
  return formData;
}

function RequiredLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <FieldLabel htmlFor={htmlFor}>
      <span>{children}</span>
      <span className="text-destructive font-semibold" aria-hidden="true">
        *
      </span>
    </FieldLabel>
  );
}

export function AddManualEntryDialog({
  open,
  onOpenChange,
  centerOptions,
  onSuccess,
}: AddManualEntryDialogProps) {
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<CreateManualEntryInput>({
    resolver: zodResolver(createManualEntrySchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: INITIAL_VALUES,
  });

  React.useEffect(() => {
    if (open) {
      setServerError(null);
      reset(INITIAL_VALUES);
    }
  }, [open, reset]);

  const onSubmit = async (values: CreateManualEntryInput) => {
    setServerError(null);
    try {
      const { data: response } = await axios.post<{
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
      const message = getErrorMessage(err, "Failed to add manual entry.");
      setServerError(message);
      toast.add({ type: "error", title: "Failed to add manual entry", description: message });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3 max-h-[90vh] overflow-y-auto">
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

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <FormErrorBanner error={serverError} />
          <FormRequiredNotice />

          <FieldGroup className="gap-3">
            <Field data-invalid={Boolean(errors.vehicle_number)}>
              <RequiredLabel htmlFor="manual-entry-vehicle-number">Vehicle Number</RequiredLabel>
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

            <div className="grid grid-cols-2 gap-3">
              <Field data-invalid={Boolean(errors.center_id)}>
                <RequiredLabel htmlFor="manual-entry-center">Center</RequiredLabel>
                <Controller
                  control={control}
                  name="center_id"
                  render={({ field }) => (
                    <Select
                      items={centerOptions}
                      value={field.value ? String(field.value) : null}
                      onValueChange={(value) => field.onChange(value ? Number(value) : 0)}
                    >
                      <SelectTrigger
                        id="manual-entry-center"
                        aria-invalid={Boolean(errors.center_id)}
                        className="h-8 w-full text-xs"
                      >
                        <SelectValue placeholder="Select center" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {centerOptions.map((option) => (
                            <SelectItem key={option.value} value={option.value} className="text-xs">
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.center_id?.message && (
                  <FieldError errors={[{ message: errors.center_id.message }]} />
                )}
              </Field>

              <Field data-invalid={Boolean(errors.weight)}>
                <RequiredLabel htmlFor="manual-entry-weight">Weight (kg)</RequiredLabel>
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
                  error={errors.images?.message}
                  disabled={isSubmitting}
                />
              )}
            />
          </FieldGroup>

          <DialogActionFooter
            onCancel={() => onOpenChange(false)}
            isSubmitting={isSubmitting}
            isDirty={isDirty}
            submitLabel="Add Entry"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
