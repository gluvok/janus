"use client";

import { useState } from "react";
import { http } from "@/lib/http";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/components/ui/toast";
import {
  DialogActionFooter,
  FormRootError,
  FormRequiredNotice,
  reportFormServerError,
  VehicleNumberField,
} from "@/components/forms";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import type { AddManualDialogProps } from "@/components/records/table/types";
import { useAutoSelectSingleCenter } from "@/components/records/use-auto-select-single-center";
import { toFormData } from "@/lib/form-data";
import { appIcons } from "@/lib/icons";
import {
  createManualWeighmentSchema,
  type CreateManualWeighmentInput,
} from "@/lib/schemas/weighments";
import { ReadingPanel } from "./reading-panel";

export function AddManualWeighmentDialog({
  open,
  onOpenChange,
  ...formProps
}: AddManualDialogProps) {
  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Add Manual Weighment"
      icon={appIcons.weighments}
      className="pb-3 sm:max-w-lg md:max-w-3xl"
      description="Fill in both readings for the vehicle. Mesto calculates gross, tare, and net automatically."
    >
      <AddManualWeighmentForm onClose={() => onOpenChange(false)} {...formProps} />
    </FormDialogShell>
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

const CENTER_FIELDS = ["in_center_id", "out_center_id"] as const;

/** Mounted with the dialog, so every opening starts from an empty form. */
function AddManualWeighmentForm({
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
    resolver: zodResolver(createManualWeighmentSchema),
    defaultValues: INITIAL_VALUES,
  });
  useAutoSelectSingleCenter(CENTER_FIELDS, getValues, resetField);
  // In and out photos compress independently; track each direction idempotently.
  const [compressing, setCompressing] = useState<{ in: boolean; out: boolean }>({
    in: false,
    out: false,
  });
  const isCompressing = compressing.in || compressing.out;

  const onSubmit = async (values: CreateManualWeighmentInput) => {
    try {
      const { data: response } = await http.post<{ data: { weighment_id: number } }>(
        "/api/weighments/manual",
        toFormData(values),
      );
      toast.add({
        type: "success",
        title: "Manual Weighment Added",
        description: `Weighment #${response.data.weighment_id} recorded for ${values.vehicle_number}.`,
      });
      onClose();
      onSuccess();
    } catch (err: unknown) {
      reportFormServerError(setError, err, {
        title: "Couldn’t Add Weighment",
        fallback: "Couldn’t add the manual weighment. Check both readings and try again.",
      });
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
            disabled={isSubmitting}
            onCompressingChange={(busy) =>
              setCompressing((prev) =>
                prev[direction] === busy ? prev : { ...prev, [direction]: busy },
              )
            }
          />
        ))}
      </div>

      {isCompressing ? (
        <p role="status" className="text-2xs text-muted-foreground">
          Optimizing photos…
        </p>
      ) : null}

      <DialogActionFooter
        control={control}
        onCancel={onClose}
        submitLabel="Add Weighment"
        busyLabel="Adding Weighment…"
        submitDisabled={isCompressing}
        requireDirty={false}
      />
    </form>
  );
}
