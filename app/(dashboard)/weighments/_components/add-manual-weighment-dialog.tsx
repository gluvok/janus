"use client";

import { useState } from "react";
import axios from "axios";
import { getErrorMessage, http, isConflict } from "@/lib/http";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/components/ui/toast";
import {
  DialogActionFooter,
  FormNotice,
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

const FALLBACK_ERROR = "Couldn’t add the manual weighment. Check both readings and try again.";

/** The vehicle's open entry a refused save asks about; sending its id along saves anyway. */
const openEntryId = (err: unknown): number | undefined =>
  axios.isAxiosError<{ open_entry_id?: number } | null>(err)
    ? err.response?.data?.open_entry_id
    : undefined;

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
  // Sent with every attempt of this form, so one that is sent again is recorded once.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  // The open entry the last attempt was refused for. Sending the form again keeps it unpaired.
  const [keptOpenEntryId, setKeptOpenEntryId] = useState<number>();

  const onSubmit = async (values: CreateManualWeighmentInput) => {
    try {
      const { data: response } = await http.post<{
        data: { weighment_id: number; created: boolean };
      }>(
        "/api/weighments/manual",
        toFormData({
          ...values,
          idempotency_key: idempotencyKey,
          ...(keptOpenEntryId && { kept_open_entry_id: keptOpenEntryId }),
        }),
      );
      const { weighment_id: id, created } = response.data;
      toast.add(
        created
          ? {
              type: "success",
              title: "Manual Weighment Added",
              description: `Weighment #${id} recorded for ${values.vehicle_number}.`,
            }
          : {
              type: "info",
              title: "Manual Weighment Already Saved",
              description: `An earlier attempt saved Weighment #${id}, with the photos sent then. Photos changed since weren’t saved.`,
            },
      );
      onClose();
      onSuccess();
    } catch (err: unknown) {
      const entryId = openEntryId(err);
      if (entryId) {
        setKeptOpenEntryId(entryId);
        const message = getErrorMessage(err, FALLBACK_ERROR);
        setError("root.serverError", { type: "server", message });
        toast.add({ type: "info", title: "Open Entry Found", description: message });
        return;
      }
      reportFormServerError(setError, err, {
        title: "Couldn’t Add Weighment",
        fallback: FALLBACK_ERROR,
      });
      // The weighment is already in the table: an earlier attempt, or someone else, saved it.
      if (isConflict(err)) onSuccess();
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FormNotice control={control} />

      <div className="rounded-lg border border-border/75 bg-muted/30 p-3">
        <VehicleNumberField control={control} name="vehicle_number" className="sm:max-w-xs" />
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
