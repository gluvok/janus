"use client";

import * as React from "react";
import { http } from "@/lib/http";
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
import { cn } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDownRight01Icon, ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { createManualWeighmentSchema, type CreateManualWeighmentInput } from "./types";

export interface AddManualWeighmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  centerOptions: FacetedFilterOption[];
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

function FieldErrorMessage({ error }: { error?: FormFieldError }) {
  return error?.message ? <FieldError errors={[{ message: error.message }]} /> : null;
}

export function AddManualWeighmentDialog({
  open,
  onOpenChange,
  centerOptions,
  onSuccess,
}: AddManualWeighmentDialogProps) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateManualWeighmentInput>({
    resolver: zodResolver(createManualWeighmentSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: INITIAL_VALUES,
  });
  // In and out photos compress independently, so count the fields that are still busy.
  const [compressingFields, setCompressingFields] = React.useState(0);

  React.useEffect(() => {
    if (open) reset(INITIAL_VALUES);
  }, [open, reset]);

  const onSubmit = async (values: CreateManualWeighmentInput) => {
    try {
      const { data: response } = await http.post<{ data: { weighment_id: number } }>(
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
      const message = setFormServerError(setError, err, "Failed to add manual weighment.");
      toast.add({ type: "error", title: "Failed to add manual weighment", description: message });
    }
  };

  const renderCenterSelect = (name: "in_center_id" | "out_center_id", label: string) => (
    <Field data-invalid={Boolean(errors[name])} className="col-span-2 min-w-0">
      <RequiredFieldLabel htmlFor={`manual-${name}`}>{label}</RequiredFieldLabel>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <CenterCombobox
            id={`manual-${name}`}
            options={centerOptions}
            value={field.value}
            onChange={field.onChange}
            invalid={Boolean(errors[name])}
            disabled={isSubmitting}
          />
        )}
      />
      <FieldErrorMessage error={errors[name]} />
    </Field>
  );

  const renderWeightInput = (name: "in_weight" | "out_weight", label: string) => (
    <Field data-invalid={Boolean(errors[name])} className="min-w-0">
      <RequiredFieldLabel htmlFor={`manual-${name}`}>{label}</RequiredFieldLabel>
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
          error={imagesErrorMessage(errors[name])}
          disabled={isSubmitting}
          onCompressingChange={(isCompressing) =>
            setCompressingFields((count) => count + (isCompressing ? 1 : -1))
          }
        />
      )}
    />
  );

  const renderPanel = (direction: "in" | "out") => {
    const isIn = direction === "in";
    return (
      <section
        aria-labelledby={`manual-${direction}-panel-title`}
        className="flex min-w-0 flex-col rounded-lg border border-border/75 bg-card"
      >
        <header className="flex items-center gap-2.5 border-b border-border/60 px-3 py-2.5">
          <span
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-md border",
              isIn
                ? "border-primary/25 bg-primary/10 text-primary"
                : "border-terracotta/25 bg-terracotta/10 text-terracotta",
            )}
          >
            <HugeiconsIcon
              icon={isIn ? ArrowDownRight01Icon : ArrowUpRight01Icon}
              className="size-4"
            />
          </span>
          <div className="flex min-w-0 flex-col">
            <h3
              id={`manual-${direction}-panel-title`}
              className="text-xs font-semibold text-foreground"
            >
              {isIn ? "In reading" : "Out reading"}
            </h3>
            <p className="text-2xs text-muted-foreground">
              {isIn ? "When the vehicle arrives" : "When the vehicle leaves"}
            </p>
          </div>
        </header>
        <FieldGroup className="gap-3 p-3">
          <div className="grid grid-cols-3 gap-3">
            {renderCenterSelect(`${direction}_center_id`, "Center")}
            {renderWeightInput(`${direction}_weight`, "Weight (kg)")}
          </div>
          {renderImagesField(`${direction}_images`, "Photos")}
        </FieldGroup>
      </section>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="pb-3 sm:max-w-lg md:max-w-3xl">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={appIcons.weighments} />
            <DialogTitle>Add Manual Weighment</DialogTitle>
          </div>
          <DialogDescription>
            Fill in both readings for the vehicle. Gross, tare, and net are calculated
            automatically.
          </DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <FormRootError control={control} />

          <div className="flex flex-col gap-2 rounded-lg border border-border/75 bg-muted/30 p-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <Field data-invalid={Boolean(errors.vehicle_number)} className="sm:max-w-xs">
              <RequiredFieldLabel htmlFor="manual-vehicle-number">
                Vehicle Number
              </RequiredFieldLabel>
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
            <FormRequiredNotice />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {renderPanel("in")}
            {renderPanel("out")}
          </div>

          <DialogActionFooter
            control={control}
            onCancel={() => onOpenChange(false)}
            submitLabel="Add Weighment"
            submitDisabled={compressingFields > 0}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
