"use client";

import { useState } from "react";
import { http } from "@/lib/http";
import { Controller, useForm, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/components/ui/toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { FacetedFilterOption } from "@/components/data-table";
import { CenterCombobox } from "@/components/forms/center-combobox";
import {
  DialogActionFooter,
  DialogIconBadge,
  FormField,
  FormRootError,
  FormRequiredNotice,
  setFormServerError,
} from "@/components/form-primitives";
import {
  ImageUploadField,
  imagesErrorMessage,
} from "@/components/forms/image-upload/image-upload-field";
import { WeightInput } from "@/components/forms/weight-input";
import { toFormData } from "@/lib/form-data";
import { appIcons } from "@/lib/icons";
import { cn } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDownRight01Icon, ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import {
  createManualWeighmentSchema,
  type CreateManualWeighmentInput,
} from "@/lib/schemas/weighments";

interface AddManualWeighmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  centerOptions: FacetedFilterOption[];
  onSuccess: () => void;
}

export function AddManualWeighmentDialog({
  open,
  onOpenChange,
  ...formProps
}: AddManualWeighmentDialogProps) {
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
        <AddManualWeighmentForm onClose={() => onOpenChange(false)} {...formProps} />
      </DialogContent>
    </Dialog>
  );
}

// No centers picked and no weights typed yet: the schema reports them as missing.
const INITIAL_VALUES: CreateManualWeighmentInput = {
  vehicle_number: "",
  in_center_id: 0,
  out_center_id: 0,
  in_weight: Number.NaN,
  out_weight: Number.NaN,
  in_images: [],
  out_images: [],
};

interface ReadingPanelProps {
  direction: "in" | "out";
  control: Control<CreateManualWeighmentInput>;
  centerOptions: FacetedFilterOption[];
  disabled: boolean;
  onCompressingChange: (isCompressing: boolean) => void;
}

/** Center, weight and photos for one of the weighment's two readings. */
function ReadingPanel({
  direction,
  control,
  centerOptions,
  disabled,
  onCompressingChange,
}: ReadingPanelProps) {
  const isIn = direction === "in";
  const titleId = `manual-${direction}-panel-title`;

  return (
    <section
      aria-labelledby={titleId}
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
          <h3 id={titleId} className="text-xs font-semibold text-foreground">
            {isIn ? "In reading" : "Out reading"}
          </h3>
          <p className="text-2xs text-muted-foreground">
            {isIn ? "When the vehicle arrives" : "When the vehicle leaves"}
          </p>
        </div>
      </header>
      <FieldGroup className="gap-3 p-3">
        <div className="grid grid-cols-3 gap-3">
          <FormField
            control={control}
            name={`${direction}_center_id`}
            label="Center"
            className="col-span-2 min-w-0"
          >
            {(field) => (
              <CenterCombobox
                id={field.id}
                ref={field.ref}
                options={centerOptions}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                invalid={field["aria-invalid"]}
                disabled={disabled}
              />
            )}
          </FormField>
          <FormField
            control={control}
            name={`${direction}_weight`}
            label="Weight (kg)"
            className="min-w-0"
          >
            {(field) => <WeightInput {...field} />}
          </FormField>
        </div>
        <Controller
          control={control}
          name={`${direction}_images`}
          render={({ field, fieldState }) => (
            <ImageUploadField
              id={`manual-${direction}-images`}
              label="Photos"
              value={field.value}
              onChange={field.onChange}
              error={imagesErrorMessage(fieldState.error)}
              disabled={disabled}
              onCompressingChange={onCompressingChange}
            />
          )}
        />
      </FieldGroup>
    </section>
  );
}

/** Mounted with the dialog, so every opening starts from an empty form. */
function AddManualWeighmentForm({
  centerOptions,
  onSuccess,
  onClose,
}: Pick<AddManualWeighmentDialogProps, "centerOptions" | "onSuccess"> & { onClose: () => void }) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(createManualWeighmentSchema),
    defaultValues: INITIAL_VALUES,
  });
  // In and out photos compress independently, so count the fields that are still busy.
  const [compressingFields, setCompressingFields] = useState(0);
  const trackCompressing = (isCompressing: boolean) =>
    setCompressingFields((count) => count + (isCompressing ? 1 : -1));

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
      onClose();
      onSuccess();
    } catch (err: unknown) {
      const message = setFormServerError(setError, err, "Failed to add manual weighment.");
      toast.add({ type: "error", title: "Failed to add manual weighment", description: message });
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FormRootError control={control} />

      <div className="flex flex-col gap-2 rounded-lg border border-border/75 bg-muted/30 p-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <FormField
          control={control}
          name="vehicle_number"
          label="Vehicle Number"
          className="sm:max-w-xs"
        >
          {(field) => (
            <Input
              {...field}
              placeholder="e.g. MH12AB1234"
              autoComplete="off"
              className="h-8 font-mono text-xs uppercase"
            />
          )}
        </FormField>
        <FormRequiredNotice />
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {(["in", "out"] as const).map((direction) => (
          <ReadingPanel
            key={direction}
            direction={direction}
            control={control}
            centerOptions={centerOptions}
            disabled={isSubmitting}
            onCompressingChange={trackCompressing}
          />
        ))}
      </div>

      <DialogActionFooter
        control={control}
        onCancel={onClose}
        submitLabel="Add Weighment"
        submitDisabled={compressingFields > 0}
      />
    </form>
  );
}
