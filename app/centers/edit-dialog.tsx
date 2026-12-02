"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { http } from "@/lib/http";
import { toast } from "@/components/ui/toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  DialogActionFooter,
  DialogIconBadge,
  FormField,
  FormRequiredNotice,
  FormRootError,
  setFormServerError,
} from "@/components/form-primitives";
import { Building01Icon } from "@hugeicons/core-free-icons";
import { updateCenterSchema, type UpdateCenterInput, type Center } from "@/app/centers/types";
import { useInvalidateFilterOptions } from "@/hooks/use-filter-options";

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
  const invalidateCenters = useInvalidateFilterOptions("centers");
  const { control, handleSubmit, reset, setError } = useForm<UpdateCenterInput>({
    resolver: zodResolver(updateCenterSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: getCenterInitialValues(center),
  });

  React.useEffect(() => {
    if (open) reset(getCenterInitialValues(center));
  }, [open, center, reset]);

  const onSubmit = async (values: UpdateCenterInput) => {
    try {
      await http.patch("/api/centers", values);
      invalidateCenters();
      toast.add({
        type: "success",
        title: "Center updated",
        description: `Center "${values.name}" updated successfully.`,
      });
      onOpenChange(false);
      onSuccess();
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Failed to update center",
        description: setFormServerError(setError, err, "Failed to update center"),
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

        <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <FormRootError control={control} />
          <FormRequiredNotice />

          <FormField control={control} name="name" label="Center Name">
            {(field) => (
              <Input {...field} placeholder="e.g. North Gate Scale" className="h-8 text-xs" />
            )}
          </FormField>

          <DialogActionFooter
            control={control}
            onCancel={() => onOpenChange(false)}
            submitLabel="Save Changes"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
