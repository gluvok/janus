"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import axios from "axios";
import { toast } from "@/components/ui/toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, FieldError } from "@/components/ui/field";
import {
  FormRequiredNotice,
  FormErrorBanner,
  DialogIconBadge,
  DialogActionFooter,
} from "@/components/form-primitives";
import { RequiredFieldLabel } from "@/components/required-field-label";
import { Building01Icon } from "@hugeicons/core-free-icons";
import { updateCenterSchema, type UpdateCenterInput, type Center } from "@/app/centers/types";
import { getErrorMessage } from "@/lib/utils";
import { useFilterOptionsStore } from "@/stores/use-filter-options-store";

export interface CenterEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  center: Center;
  onSuccess: () => void;
}

function getCenterInitialValues(center: Center): UpdateCenterInput {
  return {
    id: center.id,
    name: center.name,
  };
}

export function CenterEditDialog({ open, onOpenChange, center, onSuccess }: CenterEditDialogProps) {
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<UpdateCenterInput>({
    resolver: zodResolver(updateCenterSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: getCenterInitialValues(center),
  });

  React.useEffect(() => {
    if (open) {
      setServerError(null);
      reset(getCenterInitialValues(center));
    }
  }, [open, center, reset]);

  const onSubmit = async (values: UpdateCenterInput) => {
    setServerError(null);
    try {
      await axios.patch("/api/centers", values);
      useFilterOptionsStore.getState().invalidateCenters();
      toast.add({
        type: "success",
        title: "Center updated",
        description: `Center "${values.name}" updated successfully.`,
      });
      onOpenChange(false);
      onSuccess();
    } catch (err: unknown) {
      const message = getErrorMessage(err, "Failed to update center");
      setServerError(message);
      toast.add({
        type: "error",
        title: "Failed to update center",
        description: message,
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={Building01Icon} />
            <DialogTitle>Edit Center</DialogTitle>
          </div>
          <DialogDescription>Update the name of this weighment center.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <FormErrorBanner error={serverError} />
          <FormRequiredNotice />

          <Field data-invalid={Boolean(errors.name)}>
            <RequiredFieldLabel htmlFor="center-name">Center Name</RequiredFieldLabel>
            <Input
              id="center-name"
              placeholder="e.g. North Gate Scale"
              {...register("name")}
              aria-invalid={Boolean(errors.name)}
              className="h-8 text-xs"
            />
            {errors.name?.message && <FieldError errors={[{ message: errors.name.message }]} />}
          </Field>

          <DialogActionFooter
            onCancel={() => onOpenChange(false)}
            isSubmitting={isSubmitting}
            isDirty={isDirty}
            submitLabel="Save Changes"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
