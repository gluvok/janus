"use client";

import { useState } from "react";
import { http, isConflict } from "@/lib/http";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/components/ui/toast";
import { FieldGroup } from "@/components/ui/field";
import {
  DialogActionFooter,
  FormNotice,
  reportFormServerError,
  VehicleNumberField,
} from "@/components/forms";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import type { AddManualDialogProps } from "@/components/records/table/types";
import { ReadingFields } from "@/components/records/reading-fields";
import { useAutoSelectSingleCenter } from "@/components/records/use-auto-select-single-center";
import { toFormData } from "@/lib/form-data";
import { appIcons } from "@/lib/icons";
import {
  createManualEntrySchema,
  type CreateManualEntryInput,
  type EntryType,
} from "@/lib/schemas/entries";

export function AddManualEntryDialog({ open, onOpenChange, ...formProps }: AddManualDialogProps) {
  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Add Manual Entry"
      icon={appIcons.entries}
      description="Record a single scale reading. If this vehicle has an open “in” entry, within the factory’s pairing wait if it has one, this reading completes the weighment automatically."
    >
      <AddManualEntryForm onClose={() => onOpenChange(false)} {...formProps} />
    </FormDialogShell>
  );
}

// No center picked and no weight typed yet: the schema reports both as missing.
const INITIAL_VALUES: CreateManualEntryInput = {
  vehicle_number: "",
  center_id: 0,
  weight: Number.NaN,
  images: [],
};

const CENTER_FIELDS = ["center_id"] as const;

/** Mounted with the dialog, so every opening starts from an empty form. */
function AddManualEntryForm({
  onSuccess,
  onClose,
}: Pick<AddManualDialogProps, "onSuccess"> & { onClose: () => void }) {
  const {
    control,
    getValues,
    handleSubmit,
    resetField,
    setError,
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(createManualEntrySchema),
    defaultValues: INITIAL_VALUES,
  });
  useAutoSelectSingleCenter(CENTER_FIELDS, getValues, resetField);
  const [isCompressing, setIsCompressing] = useState(false);
  // Sent with every attempt of this form, so one that is sent again is recorded once.
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const onSubmit = async (values: CreateManualEntryInput) => {
    try {
      const { data: response } = await http.post<{
        data: {
          entry_id: number;
          type: EntryType;
          weighment_id: number | null;
          created: boolean;
        };
      }>("/api/entries/manual", toFormData({ ...values, idempotency_key: idempotencyKey }));
      const entry = response.data;
      if (!entry.created) {
        toast.add({
          type: "info",
          title: "Manual Entry Already Saved",
          description: `An earlier attempt saved Entry #${entry.entry_id}${entry.type === "void" ? ", which is now void" : ""}, with the photos sent then. Photos changed since weren’t saved.`,
        });
      } else if (entry.type === "void") {
        toast.add({
          type: "info",
          title: "Manual Entry Voided",
          description: `Entry #${entry.entry_id} weighs the same as this vehicle’s “in” entry, so both entries and Weighment #${entry.weighment_id} were marked void.`,
        });
      } else {
        toast.add({
          type: "success",
          title: "Manual Entry Added",
          description: entry.weighment_id
            ? `Entry #${entry.entry_id} recorded as “out” and paired into Weighment #${entry.weighment_id}.`
            : `Entry #${entry.entry_id} recorded as an “in” entry for ${values.vehicle_number}.`,
        });
      }
      onClose();
      onSuccess();
    } catch (err: unknown) {
      reportFormServerError(setError, err, {
        title: "Couldn’t Add Entry",
        fallback: "Couldn’t add this manual entry. Check your inputs and try again.",
      });
      // The entry is already in the table: an earlier attempt, or someone else, saved it.
      if (isConflict(err)) onSuccess();
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FormNotice control={control} />

      <FieldGroup className="gap-3">
        <VehicleNumberField control={control} name="vehicle_number" />
        <ReadingFields
          control={control}
          names={{ center: "center_id", weight: "weight", images: "images" }}
          imagesId="manual-entry-images"
          disabled={isSubmitting}
          onCompressingChange={setIsCompressing}
        />
      </FieldGroup>

      <DialogActionFooter
        control={control}
        onCancel={onClose}
        submitLabel="Add Entry"
        requireDirty={false}
        submitDisabled={isCompressing}
      />
    </form>
  );
}
