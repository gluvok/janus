"use client";

import { http } from "@/lib/http";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import {
  FormRequiredNotice,
  FormRootError,
  ReasonField,
  setFormServerError,
} from "@/components/forms";
import { Callout } from "@/components/dialogs/callout";
import { DialogSubmitFooter } from "@/components/dialogs/dialog-submit-footer";
import { IconDialogTitle } from "@/components/dialogs/icon-dialog-title";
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
  recordId: number | null;
  successDescription: string;
  onSuccess: () => void;
}

/** Confirms a void and collects the mandatory reason that is written to the changelog. */
export function VoidRecordDialog({ open, onOpenChange, ...formProps }: VoidRecordDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <VoidRecordForm onClose={() => onOpenChange(false)} {...formProps} />
      </DialogContent>
    </Dialog>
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
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(voidReasonFormSchema),
    defaultValues: { reason: "" },
  });

  const onSubmit = async ({ reason }: { reason: string }) => {
    if (recordId === null) return;
    try {
      await http.post(endpoint, { id: recordId, reason });
      toast.add({
        type: "success",
        title: `${recordLabel} marked as void`,
        description: successDescription,
      });
      onSuccess();
      onClose();
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Void action failed",
        description: setFormServerError(setError, err, "Failed to mark record as void."),
      });
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3">
      <DialogHeader>
        <IconDialogTitle icon={CircleMinusIcon} variant="destructive">
          Mark {recordLabel} as Void
        </IconDialogTitle>
        <DialogDescription className="text-xs">{description}</DialogDescription>
      </DialogHeader>

      <Callout icon={AlertCircleIcon} iconClassName="text-warning">
        Voiding is permanent and cannot be undone.
      </Callout>

      <FormRequiredNotice />
      <ReasonField
        control={control}
        name="reason"
        placeholder="e.g. Duplicate reading of the same truck."
        disabled={isSubmitting}
      />

      <FormRootError control={control} />

      <DialogSubmitFooter
        onCancel={onClose}
        isSubmitting={isSubmitting}
        submitLabel="Mark as Void"
        submitIcon={CircleMinusIcon}
        variant="destructive"
        className="pt-2"
      />
    </form>
  );
}
