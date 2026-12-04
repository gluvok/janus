"use client";

import { useState } from "react";
import { http } from "@/lib/http";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/components/ui/toast";
import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import type { FacetedFilterOption } from "@/components/data-table";
import {
  DialogActionFooter,
  FormRootError,
  FormRequiredNotice,
  setFormServerError,
  VehicleNumberField,
} from "@/components/forms";
import { IconDialogTitle } from "@/components/dialogs/icon-dialog-title";
import { toFormData } from "@/lib/form-data";
import { appIcons } from "@/lib/icons";
import {
  createManualWeighmentSchema,
  type CreateManualWeighmentInput,
} from "@/lib/schemas/weighments";
import { ReadingPanel } from "./reading-panel";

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
          <IconDialogTitle icon={appIcons.weighments}>Add Manual Weighment</IconDialogTitle>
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
        <VehicleNumberField control={control} name="vehicle_number" className="sm:max-w-xs" />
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
