"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { DialogIconBadge } from "@/components/form-primitives";
import { getErrorMessage } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AlertCircleIcon,
  Cancel01Icon,
  CircleMinusIcon,
  InformationCircleIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";

export interface ConfirmVoidDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  onConfirm: () => Promise<void>;
  children?: React.ReactNode;
}

export function ConfirmVoidDialog({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
  children,
}: ConfirmVoidDialogProps) {
  const [isVoiding, setIsVoiding] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setVoidError(null);
    }
  }, [open]);

  const handleConfirm = async () => {
    setVoidError(null);
    setIsVoiding(true);

    try {
      await onConfirm();
      onOpenChange(false);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "Failed to mark record as void.");
      setVoidError(msg);
      toast.add({
        type: "error",
        title: "Void action failed",
        description: msg,
      });
    } finally {
      setIsVoiding(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={CircleMinusIcon} variant="destructive" />
            <DialogTitle>{title}</DialogTitle>
          </div>
          <DialogDescription className="text-xs">{description}</DialogDescription>
        </DialogHeader>

        <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/40 p-2.5 text-xs text-muted-foreground">
          <HugeiconsIcon icon={AlertCircleIcon} className="mt-0.5 size-3.5 shrink-0 text-warning" />
          <span>Voiding is permanent and cannot be undone.</span>
        </div>

        {voidError && (
          <div className="flex items-start gap-2.5 rounded-md border border-destructive/20 bg-destructive/10 p-2.5 text-xs text-destructive">
            <HugeiconsIcon icon={AlertCircleIcon} className="mt-0.5 size-3.5 shrink-0" />
            <div className="flex flex-col gap-0.5">
              <span className="font-medium">Unable to Mark as Void</span>
              <span className="text-2xs/relaxed">{voidError}</span>
            </div>
          </div>
        )}

        {children}

        <DialogFooter className="gap-2 sm:gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={isVoiding}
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
            type="button"
            variant="destructive"
            size="sm"
            onClick={handleConfirm}
            disabled={isVoiding}
            className="h-8 gap-1.5 text-xs"
          >
            {isVoiding ? (
              <Spinner className="size-3.5" data-icon="inline-start" />
            ) : (
              <HugeiconsIcon icon={CircleMinusIcon} className="size-3.5" data-icon="inline-start" />
            )}
            <span>Mark as Void</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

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
