"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { http } from "@/lib/http";
import { toast } from "@/components/ui/toast";
import { Input } from "@/components/ui/input";
import {
  DialogActionFooter,
  FormField,
  FormRequiredNotice,
  FormRootError,
  reportFormServerError,
} from "@/components/forms";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import { Building01Icon } from "@hugeicons/core-free-icons";
import { updateCenterSchema, type UpdateCenterInput, type Center } from "@/lib/schemas/centers";
import { useUpdateFilterOptions } from "@/hooks/use-filter-options";

interface CenterEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  center: Center;
  onSuccess: () => void;
}

export function CenterEditDialog({ open, onOpenChange, ...formProps }: CenterEditDialogProps) {
  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Edit Center"
      icon={Building01Icon}
      description="Update the name of this weighment center."
    >
      <CenterEditForm onClose={() => onOpenChange(false)} {...formProps} />
    </FormDialogShell>
  );
}

/** Mounted with the dialog, so every opening starts from the center’s current name. */
function CenterEditForm({
  center,
  onSuccess,
  onClose,
}: Pick<CenterEditDialogProps, "center" | "onSuccess"> & { onClose: () => void }) {
  const centerOptions = useUpdateFilterOptions("centers");
  const { control, handleSubmit, setError } = useForm({
    resolver: zodResolver(updateCenterSchema),
    defaultValues: { id: center.id, name: center.name },
  });

  const onSubmit = async (values: UpdateCenterInput) => {
    try {
      const res = await http.patch<{ data: { id: number; name: string } }>("/api/centers", values);
      centerOptions.upsert(res.data.data);
      toast.add({
        type: "success",
        title: "Center Updated",
        description: `Updated center “${values.name}”.`,
      });
      onClose();
      onSuccess();
    } catch (err: unknown) {
      reportFormServerError(setError, err, {
        title: "Couldn’t Update Center",
        fallback: "Couldn’t update this center. Try again in a moment.",
      });
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FormRootError control={control} />
      <FormRequiredNotice />

      <FormField control={control} name="name" label="Center Name">
        {(field) => (
          <Input
            {...field}
            placeholder="e.g. North Gate Scale…"
            autoComplete="off"
            className="h-8 text-xs"
          />
        )}
      </FormField>

      <DialogActionFooter
        control={control}
        onCancel={onClose}
        submitLabel="Save Changes"
        busyLabel="Saving…"
      />
    </form>
  );
}
