import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { fetch } from "void/client";
import { toast } from "@/components/ui/toast";
import { Input } from "@/components/ui/input";
import {
  DialogActionFooter,
  FormField,
  FormRequiredNotice,
  FormRootError,
  setFormServerError,
} from "@/components/forms";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import { Building01Icon } from "@hugeicons/core-free-icons";
import { updateCenterSchema, type UpdateCenterInput, type Center } from "@/schemas/centers";
import { useUpdateFilterOptions } from "@/hooks/use-filter-options";
import { queryKeys } from "@/lib/query-keys";

const CENTERS_TABLE_ID = "centers";

interface CenterEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  center: Center;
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

/** Mounted with the dialog, so every opening starts from the center's current name. */
function CenterEditForm({
  center,
  onClose,
}: Pick<CenterEditDialogProps, "center"> & { onClose: () => void }) {
  const queryClient = useQueryClient();
  const centerOptions = useUpdateFilterOptions("centers");
  // Through a mutation, so a 401 reaches the cache's session-expired handler.
  const renameMutation = useMutation({
    mutationFn: (values: UpdateCenterInput) =>
      fetch("/api/centers", { method: "PATCH", body: values, retry: 0 }),
  });
  const { control, handleSubmit, setError } = useForm({
    resolver: zodResolver(updateCenterSchema),
    defaultValues: { id: center.id, name: center.name },
  });

  const onSubmit = async (values: UpdateCenterInput) => {
    try {
      // A duplicate name answers 409 and a bad one 400, each with the server's own text.
      const res = await renameMutation.mutateAsync(values);
      centerOptions.upsert({ id: res.data.id, name: res.data.name });
      toast.add({
        type: "success",
        title: "Center updated",
        description: `Center "${values.name}" updated successfully.`,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dataTable(CENTERS_TABLE_ID) });
      onClose();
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
