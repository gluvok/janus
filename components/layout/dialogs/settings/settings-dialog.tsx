"use client";

import { http } from "@/lib/http";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, Factory01Icon, RefreshIcon } from "@hugeicons/core-free-icons";
import {
  DialogActionFooter,
  FormRequiredNotice,
  FormRootError,
  setFormServerError,
} from "@/components/forms";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import { getErrorMessage } from "@/lib/utils";
import { type Factory, factoryFormSchema, type FactoryFormInput } from "@/lib/schemas/factory";
import type { UserRole } from "@/lib/schemas/users";
import { FactoryForm } from "@/components/layout/dialogs/settings/factory-form";
import { useMyProfile } from "@/components/layout/dialogs/account/use-my-profile";
import { factoryStore } from "@/stores/use-factory-store";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const profile = useMyProfile(open);
  const isLoading = profile.isPending || profile.isFetching;
  const data = !isLoading && !profile.isError ? profile.data : undefined;

  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Factory Settings"
      icon={Factory01Icon}
      className="sm:max-w-lg pb-3"
      description="Facility identity and receipt layout."
    >
      {isLoading ? (
        <div className="flex min-h-40 items-center justify-center">
          <Spinner className="size-6 text-primary" />
        </div>
      ) : profile.isError || !data ? (
        <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
          <div className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <HugeiconsIcon icon={AlertCircleIcon} className="size-4 shrink-0" />
            <span>{getErrorMessage(profile.error, "Failed to load factory settings.")}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => profile.refetch()}
            className="h-8 gap-1.5 text-xs"
          >
            <HugeiconsIcon icon={RefreshIcon} className="size-3.5" data-icon="inline-start" />
            Retry
          </Button>
        </div>
      ) : (
        <SettingsForm
          factory={data.factory}
          userRole={data.user.role}
          onClose={() => onOpenChange(false)}
        />
      )}
    </FormDialogShell>
  );
}

/** Mounted after the fresh session loads, so every opening starts from the latest factory. */
function SettingsForm({
  factory,
  userRole,
  onClose,
}: {
  factory: Factory;
  userRole: UserRole;
  onClose: () => void;
}) {
  const isAdmin = hasRoleAccess(userRole, RBAC_MATRIX.factories.update);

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
