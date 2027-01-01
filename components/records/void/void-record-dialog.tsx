"use client";

import { http } from "@/lib/http";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { DialogContent } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { FormNotice, reportFormServerError } from "@/components/forms";
import { Callout } from "@/components/dialogs/callout";
import { FormDialogRoot, useReportDirty } from "@/components/dialogs/form-dialog-root";
import { IconDialogHeader } from "@/components/dialogs/icon-dialog-title";
import { ReasonSubmitSection } from "@/components/records/reason-submit-section";
import { voidRecordSchema } from "@/lib/validation/void";
import { AlertCircleIcon, CircleMinusIcon } from "@hugeicons/core-free-icons";

const voidReasonFormSchema = voidRecordSchema.pick({ reason: true });

interface VoidRecordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** e.g. "Entry #12". */
  recordLabel: string;
  description: string;
  /** POST endpoint that voids the record, e.g. "/api/entries/manual/void". */
  endpoint: string;
  recordId: number;
  successDescription: string;
  onSuccess: () => void;
}

/** Confirms a void and collects the mandatory reason that is recorded in Changes. */
export function VoidRecordDialog({ open, onOpenChange, ...formProps }: VoidRecordDialogProps) {
  return (
    <FormDialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <VoidRecordForm onClose={() => onOpenChange(false)} {...formProps} />
      </DialogContent>
    </FormDialogRoot>
  );
}

/** Mounted with the dialog, so every opening starts with an empty reason. */
function VoidRecordForm({
  recordLabel,
  description,
  endpoint,
  recordId,
  successDescription,
  onSuccess,
  onClose,
}: Omit<VoidRecordDialogProps, "open" | "onOpenChange"> & { onClose: () => void }) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(voidReasonFormSchema),
    defaultValues: { reason: "" },
  });

  useReportDirty(isDirty);

  const onSubmit = async ({ reason }: { reason: string }) => {
    try {
      await http.post(endpoint, { id: recordId, reason });
      toast.add({
        type: "success",
        title: `${recordLabel} Marked as Void`,
        description: successDescription,
      });
      onSuccess();
      onClose();
    } catch (err: unknown) {
      reportFormServerError(setError, err, {
        title: "Couldn’t Mark as Void",
        fallback: "Couldn’t mark this record as void. Try again in a moment.",
      });
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3">
      <IconDialogHeader
        icon={CircleMinusIcon}
        variant="destructive"
        title={`Mark ${recordLabel} as Void`}
        description={description}
      />

      <Callout icon={AlertCircleIcon} iconClassName="text-warning">
        Voiding is permanent and can’t be undone.
      </Callout>

      <FormNotice control={control} />
      <ReasonSubmitSection
        control={control}
        name="reason"
        placeholder="e.g. Duplicate reading of the same truck…"
        isSubmitting={isSubmitting}
        onCancel={onClose}
        submitLabel="Mark as Void"
        busyLabel="Marking as Void…"
        submitIcon={CircleMinusIcon}
        variant="destructive"
        footerClassName="pt-2"
      />
    </form>
  );
}
