"use client";

import { http } from "@/lib/http";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { Factory01Icon } from "@hugeicons/core-free-icons";
import {
  DialogActionFooter,
  DialogIconBadge,
  FormRequiredNotice,
  FormRootError,
  setFormServerError,
} from "@/components/form-primitives";
import { type Factory, factoryFormSchema, type FactoryFormInput } from "@/lib/schemas/factory";
import { FactoryForm } from "@/components/layout/dialogs/settings/factory-form";
import { useFactoryStore, factoryStore } from "@/stores/use-factory-store";
import { useUserStore } from "@/stores/use-user-store";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const factory = useFactoryStore((state) => state.factory);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg pb-3">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={Factory01Icon} />
            <DialogTitle>Factory Settings</DialogTitle>
          </div>
          <DialogDescription>Facility identity and receipt layout.</DialogDescription>
        </DialogHeader>
        {factory && <SettingsForm factory={factory} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

/** Mounted with the dialog, so every opening starts from the saved factory. */
function SettingsForm({ factory, onClose }: { factory: Factory; onClose: () => void }) {
  const role = useUserStore((state) => state.user?.role);
  const isAdmin = hasRoleAccess(role, RBAC_MATRIX.factories.update);

  const { control, handleSubmit, setError } = useForm({
    resolver: zodResolver(factoryFormSchema),
    defaultValues: {
      name: factory.name,
      receipt_images_per_row: factory.receipt_images_per_row,
    },
  });

  const onSubmit = async (values: FactoryFormInput) => {
    // Pressing Enter in the read-only name field still submits the form.
    if (!isAdmin) return;
    try {
      const response = await http.patch<{ data: Factory }>("/api/factories", values);
      factoryStore.getState().setFactory(response.data.data);

      toast.add({
        type: "success",
        title: "Settings Saved",
        description: "Factory configuration has been updated successfully.",
      });

      onClose();
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Save Failed",
        description: setFormServerError(setError, err, "Failed to update factory settings."),
      });
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 pt-1 pb-0">
      <FormRootError control={control} />
      {isAdmin ? (
        <FormRequiredNotice />
      ) : (
        <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          View-only mode. Only administrators can modify factory settings.
        </div>
      )}

      <FactoryForm factory={factory} control={control} readOnly={!isAdmin} />

      {isAdmin && (
        <DialogActionFooter control={control} onCancel={onClose} submitLabel="Save Changes" />
      )}
    </form>
  );
}
