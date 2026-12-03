"use client";

import { useState } from "react";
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
import {
  createManualEntrySchema,
  type CreateManualEntryInput,
  type EntryType,
} from "@/lib/schemas/entries";

interface AddManualEntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  centerOptions: FacetedFilterOption[];
  onSuccess: () => void;
}

export function AddManualEntryDialog({
  open,
  onOpenChange,
  ...formProps
}: AddManualEntryDialogProps) {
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
        <AddManualEntryForm onClose={() => onOpenChange(false)} {...formProps} />
      </DialogContent>
    </Dialog>
  );
}

// No center picked and no weight typed yet: the schema reports both as missing.
const INITIAL_VALUES: CreateManualEntryInput = {
  vehicle_number: "",
  center_id: 0,
  weight: Number.NaN,
  images: [],
};

/** Mounted with the dialog, so every opening starts from an empty form. */
function AddManualEntryForm({
  centerOptions,
  onSuccess,
  onClose,
}: Pick<AddManualEntryDialogProps, "centerOptions" | "onSuccess"> & { onClose: () => void }) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(createManualEntrySchema),
    defaultValues: INITIAL_VALUES,
  });
  const [isCompressing, setIsCompressing] = useState(false);

  const onSubmit = async (values: CreateManualEntryInput) => {
    let created: { entry_id: number; type: EntryType; weighment_id: number | null };
    try {
      const response = await http.post<{ data: typeof created }>(
        "/api/entries/manual",
        toFormData(values),
      );
      created = response.data.data;
    } catch (err: unknown) {
      const message = setFormServerError(setError, err, "Failed to add manual entry.");
      toast.add({ type: "error", title: "Failed to add manual entry", description: message });
      return;
    }

    toast.add({
      type: "success",
      title: "Manual entry added",
      description: created.weighment_id
        ? `Entry #${created.entry_id} recorded as out and paired into Weighment #${created.weighment_id}.`
        : `Entry #${created.entry_id} recorded as an in entry for ${values.vehicle_number}.`,
    });
    onClose();
    onSuccess();
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FormRootError control={control} />
      <FormRequiredNotice />

      <FieldGroup className="gap-3">
        <FormField control={control} name="vehicle_number" label="Vehicle Number">
          {(field) => (
            <Input
              {...field}
              placeholder="e.g. MH12AB1234"
              autoComplete="off"
              className="h-8 font-mono text-xs uppercase"
            />
          )}
        </FormField>

        <div className="grid grid-cols-3 gap-3">
          <FormField
            control={control}
            name="center_id"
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
                disabled={isSubmitting}
              />
            )}
          </FormField>

          <FormField control={control} name="weight" label="Weight (kg)" className="min-w-0">
            {(field) => <WeightInput {...field} />}
          </FormField>
        </div>

        <Controller
          control={control}
          name="images"
          render={({ field, fieldState }) => (
            <ImageUploadField
              id="manual-entry-images"
              label="Photos"
              value={field.value}
              onChange={field.onChange}
              error={imagesErrorMessage(fieldState.error)}
              disabled={isSubmitting}
              onCompressingChange={setIsCompressing}
            />
          )}
        />
      </FieldGroup>

      <DialogActionFooter
        control={control}
        onCancel={onClose}
        submitLabel="Add Entry"
        submitDisabled={isCompressing}
      />
    </form>
  );
}
