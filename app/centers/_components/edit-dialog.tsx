"use client";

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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={Building01Icon} />
            <DialogTitle>Edit Center</DialogTitle>
          </div>
          <DialogDescription>Update the name of this weighment center.</DialogDescription>
        </DialogHeader>
        <CenterEditForm onClose={() => onOpenChange(false)} {...formProps} />
      </DialogContent>
    </Dialog>
  );
}

/** Mounted with the dialog, so every opening starts from the center's current name. */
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
        title: "Center updated",
        description: `Center "${values.name}" updated successfully.`,
      });
      onClose();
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
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FormRootError control={control} />
      <FormRequiredNotice />

      <FormField control={control} name="name" label="Center Name">
        {(field) => (
          <Input {...field} placeholder="e.g. North Gate Scale" className="h-8 text-xs" />
        )}
      </FormField>

      <DialogActionFooter control={control} onCancel={onClose} submitLabel="Save Changes" />
    </form>
  );
}
