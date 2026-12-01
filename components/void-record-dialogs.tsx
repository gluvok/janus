"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { DialogIconBadge, FormErrorBanner, FormRequiredNotice } from "@/components/form-primitives";
import { RequiredFieldLabel } from "@/components/required-field-label";
import { getErrorMessage } from "@/lib/utils";
import { CHANGE_REASON_MAX_LENGTH, changeReasonSchema } from "@/lib/validation/helpers";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AlertCircleIcon,
  Cancel01Icon,
  CircleMinusIcon,
  InformationCircleIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";

export type VoidUnavailableReason = "permission" | "linked" | "already-void";

export interface VoidUnavailableDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reason: VoidUnavailableReason;
  recordLabel: string;
  weighmentId?: number | null;
}

const UNAVAILABLE_COPY: Record<
  VoidUnavailableReason,
  { title: string; getDescription: (recordLabel: string, weighmentId?: number | null) => string }
> = {
  permission: {
    title: "Permission Required",
    getDescription: (recordLabel) =>
      `You do not have permission to void ${recordLabel}. Only Managers and Administrators can mark entries or weighments as void.`,
  },
  linked: {
    title: "Entry Linked to Weighment",
    getDescription: (recordLabel, weighmentId) =>
      `${recordLabel} is linked to Weighment #${weighmentId ?? ""} and cannot be voided individually. Mark the weighment as void instead to void both paired entries together.`,
  },
  "already-void": {
    title: "Already Marked as Void",
    getDescription: (recordLabel) =>
      `${recordLabel} has already been marked as void. Voiding is permanent and no further action is needed.`,
  },
};

export function VoidUnavailableDialog({
  open,
  onOpenChange,
  reason,
  recordLabel,
  weighmentId,
}: VoidUnavailableDialogProps) {
  const copy = UNAVAILABLE_COPY[reason];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={InformationCircleIcon} />
            <DialogTitle>{copy.title}</DialogTitle>
          </div>
          <DialogDescription className="text-xs leading-relaxed">
            {copy.getDescription(recordLabel, weighmentId)}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-8 gap-1.5 text-xs"
          >
            <HugeiconsIcon icon={Tick02Icon} className="size-3.5" data-icon="inline-start" />
            <span>Understood</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const voidReasonFormSchema = z.object({ reason: changeReasonSchema });
type VoidReasonForm = z.infer<typeof voidReasonFormSchema>;

export interface VoidRecordDialogProps {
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
export function VoidRecordDialog({
  open,
  onOpenChange,
  recordLabel,
  description,
  endpoint,
  recordId,
  successDescription,
  onSuccess,
}: VoidRecordDialogProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<VoidReasonForm>({
    resolver: zodResolver(voidReasonFormSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: { reason: "" },
  });

  useEffect(() => {
    if (open) {
      reset({ reason: "" });
      setServerError(null);
    }
  }, [open, reset]);

  const onSubmit = async ({ reason }: VoidReasonForm) => {
    if (recordId === null) return;
    setServerError(null);
    try {
      await axios.post(endpoint, { id: recordId, reason });
      toast.add({
        type: "success",
        title: `${recordLabel} marked as void`,
        description: successDescription,
      });
      onSuccess();
      onOpenChange(false);
    } catch (err: unknown) {
      const message = getErrorMessage(err, "Failed to mark record as void.");
      setServerError(message);
      toast.add({ type: "error", title: "Void action failed", description: message });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3">
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <DialogIconBadge icon={CircleMinusIcon} variant="destructive" />
              <DialogTitle>Mark {recordLabel} as Void</DialogTitle>
            </div>
            <DialogDescription className="text-xs">{description}</DialogDescription>
          </DialogHeader>

          <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/40 p-2.5 text-xs text-muted-foreground">
            <HugeiconsIcon
              icon={AlertCircleIcon}
              className="mt-0.5 size-3.5 shrink-0 text-warning"
            />
            <span>Voiding is permanent and cannot be undone.</span>
          </div>

          <FormRequiredNotice />
          <Field data-invalid={Boolean(errors.reason)}>
            <RequiredFieldLabel htmlFor="void-reason">Reason</RequiredFieldLabel>
            <Textarea
              id="void-reason"
              rows={3}
              placeholder="e.g. Duplicate reading of the same truck."
              disabled={isSubmitting}
              {...register("reason")}
              aria-invalid={Boolean(errors.reason)}
              className="text-xs"
            />
            {errors.reason?.message && <FieldError errors={[{ message: errors.reason.message }]} />}
            <FieldDescription className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
              <span>Saved to the changelog with your name.</span>
              <span className="font-mono tabular-nums">
                {watch("reason").length}/{CHANGE_REASON_MAX_LENGTH}
              </span>
            </FieldDescription>
          </Field>

          <FormErrorBanner error={serverError} />

          <DialogFooter className="gap-2 sm:gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="h-8 text-xs"
            >
              <HugeiconsIcon
                icon={Cancel01Icon}
                className="size-3.5 text-muted-foreground"
                data-icon="inline-start"
              />
              <span>Cancel</span>
            </Button>
            <Button
              type="submit"
              variant="destructive"
              size="sm"
              disabled={isSubmitting}
              className="h-8 gap-1.5 text-xs"
            >
              {isSubmitting ? (
                <Spinner className="size-3.5" data-icon="inline-start" />
              ) : (
                <HugeiconsIcon
                  icon={CircleMinusIcon}
                  className="size-3.5"
                  data-icon="inline-start"
                />
              )}
              <span>Mark as Void</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
