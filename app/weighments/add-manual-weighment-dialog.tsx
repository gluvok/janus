"use client";

import * as React from "react";
import axios from "axios";
import { Controller, useForm, type FieldError as FormFieldError } from "react-hook-form";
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
import { createManualWeighmentSchema, type CreateManualWeighmentInput } from "./types";

export interface CenterOption {
  label: string;
  value: string;
}

export interface AddManualWeighmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  centerOptions: CenterOption[];
  onSuccess: () => void;
}

const INITIAL_VALUES: CreateManualWeighmentInput = {
  vehicle_number: "",
  in_center_id: 0,
  out_center_id: 0,
  in_weight: Number.NaN,
  out_weight: Number.NaN,
  in_images: [],
  out_images: [],
};

function toFormData(values: CreateManualWeighmentInput): FormData {
  const formData = new FormData();
  formData.set("vehicle_number", values.vehicle_number);
  formData.set("in_center_id", String(values.in_center_id));
  formData.set("out_center_id", String(values.out_center_id));
  formData.set("in_weight", String(values.in_weight));
  formData.set("out_weight", String(values.out_weight));
  values.in_images.forEach((file) => formData.append("in_images", file));
  values.out_images.forEach((file) => formData.append("out_images", file));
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

function FieldErrorMessage({ error }: { error?: FormFieldError }) {
  return error?.message ? <FieldError errors={[{ message: error.message }]} /> : null;
}

export function AddManualWeighmentDialog({
  open,
  onOpenChange,
  centerOptions,
  onSuccess,
}: AddManualWeighmentDialogProps) {
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<CreateManualWeighmentInput>({
    resolver: zodResolver(createManualWeighmentSchema),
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

  const onSubmit = async (values: CreateManualWeighmentInput) => {
    setServerError(null);
    try {
      const { data: response } = await axios.post<{ data: { weighment_id: number } }>(
        "/api/weighments/manual",
        toFormData(values),
      );
      toast.add({
        type: "success",
        title: "Manual weighment added",
        description: `Weighment #${response.data.weighment_id} recorded for ${values.vehicle_number}.`,
      });
      onOpenChange(false);
      onSuccess();
    } catch (err: unknown) {
      const message = getErrorMessage(err, "Failed to add manual weighment.");
      setServerError(message);
      toast.add({ type: "error", title: "Failed to add manual weighment", description: message });
    }
  };

  const renderCenterSelect = (name: "in_center_id" | "out_center_id", label: string) => (
    <Field data-invalid={Boolean(errors[name])}>
      <RequiredLabel htmlFor={`manual-${name}`}>{label}</RequiredLabel>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Select
            items={centerOptions}
            value={field.value ? String(field.value) : null}
            onValueChange={(value) => field.onChange(value ? Number(value) : 0)}
          >
            <SelectTrigger
              id={`manual-${name}`}
              aria-invalid={Boolean(errors[name])}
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
      <FieldErrorMessage error={errors[name]} />
    </Field>
  );

  const renderWeightInput = (name: "in_weight" | "out_weight", label: string) => (
    <Field data-invalid={Boolean(errors[name])}>
      <RequiredLabel htmlFor={`manual-${name}`}>{label}</RequiredLabel>
      <Input
        id={`manual-${name}`}
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        placeholder="kg"
        {...register(name, { valueAsNumber: true })}
        aria-invalid={Boolean(errors[name])}
        className="h-8 text-xs"
      />
      <FieldErrorMessage error={errors[name]} />
    </Field>
  );

  const renderImagesField = (name: "in_images" | "out_images", label: string) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <ImageUploadField
          id={`manual-${name}`}
          label={label}
          value={field.value}
          onChange={field.onChange}
          error={errors[name]?.message}
          disabled={isSubmitting}
        />
      )}
    />
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg pb-3 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={appIcons.weighments} />
            <DialogTitle>Add Manual Weighment</DialogTitle>
          </div>
          <DialogDescription>
            Record the in and out readings for a vehicle. Gross, tare, and net are calculated
            automatically.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <FormErrorBanner error={serverError} />
          <FormRequiredNotice />

          <FieldGroup className="gap-3">
            <Field data-invalid={Boolean(errors.vehicle_number)}>
              <RequiredLabel htmlFor="manual-vehicle-number">Vehicle Number</RequiredLabel>
              <Input
                id="manual-vehicle-number"
                placeholder="e.g. MH12AB1234"
                autoComplete="off"
                {...register("vehicle_number")}
                aria-invalid={Boolean(errors.vehicle_number)}
                className="h-8 font-mono text-xs uppercase"
              />
              <FieldErrorMessage error={errors.vehicle_number} />
            </Field>

            <div className="flex flex-col gap-3 rounded-md border border-border/75 p-3">
              <div className="grid grid-cols-2 gap-3">
                {renderCenterSelect("in_center_id", "In Center")}
                {renderWeightInput("in_weight", "In Weight (kg)")}
              </div>
              {renderImagesField("in_images", "In Photos")}
            </div>

            <div className="flex flex-col gap-3 rounded-md border border-border/75 p-3">
              <div className="grid grid-cols-2 gap-3">
                {renderCenterSelect("out_center_id", "Out Center")}
                {renderWeightInput("out_weight", "Out Weight (kg)")}
              </div>
              {renderImagesField("out_images", "Out Photos")}
            </div>
          </FieldGroup>

          <DialogActionFooter
            onCancel={() => onOpenChange(false)}
            isSubmitting={isSubmitting}
            isDirty={isDirty}
            submitLabel="Add Weighment"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
