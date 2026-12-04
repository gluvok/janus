"use client";

import { useState } from "react";
import { http } from "@/lib/http";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/components/ui/toast";
import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import type { FacetedFilterOption } from "@/components/data-table";
import {
  DialogActionFooter,
  FormRootError,
  FormRequiredNotice,
  setFormServerError,
  VehicleNumberField,
} from "@/components/forms";
import { IconDialogTitle } from "@/components/dialogs/icon-dialog-title";
import { ReadingFields } from "@/components/records/reading-fields";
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
          <IconDialogTitle icon={appIcons.entries}>Add Manual Entry</IconDialogTitle>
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
        <VehicleNumberField control={control} name="vehicle_number" />
        <ReadingFields
          control={control}
          names={{ center: "center_id", weight: "weight", images: "images" }}
          imagesId="manual-entry-images"
          centerOptions={centerOptions}
          disabled={isSubmitting}
          onCompressingChange={setIsCompressing}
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
