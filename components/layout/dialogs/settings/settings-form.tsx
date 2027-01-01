"use client";

import { http } from "@/lib/http";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/components/ui/toast";
import { DialogActionFooter, FormNotice, reportFormServerError } from "@/components/forms";
import { DetailsTimestamps } from "@/components/record-details";
import { type Factory, factoryFormSchema, type FactoryFormInput } from "@/lib/schemas/factory";
import type { UserRole } from "@/lib/schemas/users";
import { useFactoryStore } from "@/stores/use-factory-store";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";
import { ApiKeySection } from "./api-key-section";
import { FactoryForm } from "./factory-form";

/** Mounted after the fresh session loads, so every opening starts from the latest factory. */
export function SettingsForm({
  factory,
  userRole,
  onClose,
}: {
  factory: Factory;
  userRole: UserRole;
  onClose: () => void;
}) {
  const isAdmin = hasRoleAccess(userRole, RBAC_MATRIX.factories.update);

  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting, dirtyFields },
  } = useForm({
    resolver: zodResolver(factoryFormSchema),
    defaultValues: {
      name: factory.name,
      email: factory.email ?? "",
      receipt_images_per_row: factory.receipt_images_per_row,
      pairing_wait_hours: factory.pairing_wait_hours,
    },
  });

  const onSubmit = async (values: FactoryFormInput) => {
    // Pressing Enter in the read-only name field still submits the form.
    if (!isAdmin) return;
    // Sending an unedited field would undo another admin's change to it.
    const changes: Partial<FactoryFormInput> = {
      name: dirtyFields.name ? values.name : undefined,
      email: dirtyFields.email ? values.email : undefined,
      receipt_images_per_row: dirtyFields.receipt_images_per_row
        ? values.receipt_images_per_row
        : undefined,
      pairing_wait_hours: dirtyFields.pairing_wait_hours ? values.pairing_wait_hours : undefined,
    };
    try {
      const response = await http.patch<{ data: Factory }>("/api/factories", changes);
      useFactoryStore.getState().setFactory(response.data.data);

      toast.add({
        type: "success",
        title: "Settings Saved",
        description: "Saved your factory settings.",
      });

      onClose();
    } catch (err: unknown) {
      reportFormServerError(setError, err, {
        title: "Save Failed",
        fallback: "Couldn’t save factory settings. Try again in a moment.",
      });
    }
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-1 flex-col gap-4 pt-1 pb-0"
    >
      {isAdmin ? (
        <FormNotice control={control} />
      ) : (
        <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          View-only mode. Only administrators can modify factory settings.
        </div>
      )}

      <FactoryForm control={control} readOnly={!isAdmin} />

      {isAdmin ? <ApiKeySection factory={factory} disabled={isSubmitting} /> : null}

      <DetailsTimestamps createdAt={factory.created_at} updatedAt={factory.updated_at} />

      {isAdmin ? (
        <DialogActionFooter
          control={control}
          onCancel={onClose}
          submitLabel="Save Changes"
          className="mt-auto"
        />
      ) : null}
    </form>
  );
}
