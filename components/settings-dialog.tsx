"use client";

import { useEffect, useState } from "react";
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
import {
  type Factory,
  type FactoryApiResponse,
  factoryFormSchema,
  type FactoryFormInput,
} from "@/app/settings/types";
import { FactoryForm } from "@/app/settings/factory-form";
import { useFactoryStore, factoryStore } from "@/stores/use-factory-store";
import { useUserStore } from "@/stores/use-user-store";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function getFactoryFormValues(f: Factory): FactoryFormInput {
  return {
    name: f.name,
    receipt_images_per_row: f.receipt_images_per_row,
  };
}

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const storeFactory = useFactoryStore((state) => state.factory);
  const currentUser = useUserStore((state) => state.user);
  const isAdmin = hasRoleAccess(currentUser?.role, RBAC_MATRIX.factories.update);
  const [factory, setFactory] = useState<Factory | null>(storeFactory);

  const { control, handleSubmit, reset, setError } = useForm<FactoryFormInput>({
    resolver: zodResolver(factoryFormSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: storeFactory
      ? getFactoryFormValues(storeFactory)
      : {
          name: "",
          receipt_images_per_row: 2,
        },
  });

  // Each time the dialog opens, start from the saved factory (fetching it if not loaded yet).
  useEffect(() => {
    if (!open) return;
    const current = factoryStore.getState().factory;
    if (current) {
      setFactory(current);
      reset(getFactoryFormValues(current));
      return;
    }
    http
      .get<FactoryApiResponse>("/api/factories")
      .then((res) => {
        const data = res.data.data;
        setFactory(data);
        factoryStore.getState().setFactory(data);
        reset(getFactoryFormValues(data));
      })
      .catch((err: unknown) => {
        setFormServerError(setError, err, "Failed to load factory preferences.");
      });
  }, [open, reset, setError]);

  const onSubmit = async (values: FactoryFormInput) => {
    if (!isAdmin) return;
    try {
      const response = await http.patch<FactoryApiResponse>("/api/factories", values);
      const updated = response.data.data;
      setFactory(updated);
      factoryStore.getState().setFactory(updated);

      toast.add({
        type: "success",
        title: "Settings Saved",
        description: "Factory configuration has been updated successfully.",
      });

      onOpenChange(false);
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Save Failed",
        description: setFormServerError(setError, err, "Failed to update factory settings."),
      });
    }
  };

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

        <FormRootError control={control} />

        <div className="relative">
          <form
            noValidate
            onSubmit={handleSubmit(onSubmit)}
            className="flex flex-col gap-4 pt-1 pb-0"
          >
            {isAdmin ? (
              <FormRequiredNotice />
            ) : (
              <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                View-only mode. Only administrators can modify factory settings.
              </div>
            )}

            {factory ? (
              <FactoryForm factory={factory} control={control} readOnly={!isAdmin} />
            ) : null}

            {isAdmin && (
              <DialogActionFooter
                control={control}
                onCancel={() => onOpenChange(false)}
                submitLabel="Save Changes"
              />
            )}
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
