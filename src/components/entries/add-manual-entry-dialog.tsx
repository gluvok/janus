import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/components/ui/toast";
import { FieldGroup } from "@/components/ui/field";
import type { FacetedFilterOption } from "@/components/data-table";
import {
  DialogActionFooter,
  FormRootError,
  FormRequiredNotice,
  setFormServerError,
  VehicleNumberField,
} from "@/components/forms";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import { ReadingFields } from "@/components/records/reading-fields";
import { recordTableId } from "@/components/records/table/types";
import { postForm, toFormData } from "@/lib/form-data";
import { appIcons } from "@/lib/icons";
import { queryKeys } from "@/lib/query-keys";
import {
  createManualEntrySchema,
  type CreateManualEntryInput,
  type EntryType,
} from "@/schemas/entries";

interface AddManualEntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  centerOptions: FacetedFilterOption[];
}

interface ManualEntryCreated {
  entry_id: number;
  type: EntryType;
  weighment_id: number | null;
}

export function AddManualEntryDialog({
  open,
  onOpenChange,
  ...formProps
}: AddManualEntryDialogProps) {
  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Add Manual Entry"
      icon={appIcons.entries}
      description="Record a single scale reading. If this vehicle has an open in entry, this reading completes the weighment automatically."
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

/** Mounted with the dialog, so every opening starts from an empty form. */
function AddManualEntryForm({
  centerOptions,
  onClose,
}: Pick<AddManualEntryDialogProps, "centerOptions"> & { onClose: () => void }) {
  const queryClient = useQueryClient();
  // Through a mutation, so a 401 reaches the cache's session-expired handler.
  const createMutation = useMutation({
    mutationFn: (values: CreateManualEntryInput) =>
      postForm<{ data: ManualEntryCreated }>("/api/entries/manual", toFormData(values)),
  });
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
    let created: ManualEntryCreated;
    try {
      created = (await createMutation.mutateAsync(values)).data;
    } catch (err: unknown) {
      // 400, 409 and 413 carry the server's own text; the dialog stays open for a retry.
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
    void queryClient.invalidateQueries({
      queryKey: queryKeys.dataTable(recordTableId("entry", "manual")),
    });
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
