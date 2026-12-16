import type * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { fetch } from "void/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import {
  FormField,
  FormRequiredNotice,
  FormRootError,
  ReasonField,
  setFormServerError,
} from "@/components/forms";
import { Callout } from "@/components/dialogs/callout";
import { DialogSubmitFooter } from "@/components/dialogs/dialog-submit-footer";
import { IconDialogTitle } from "@/components/dialogs/icon-dialog-title";
import { queryKeys } from "@/lib/query-keys";
import { NO_PLATE_DETECTED } from "@/schemas/entries";
import { plateCorrectionSchema } from "@/schemas/records";
import type { UserRole } from "@/schemas/users";
import { recordTableId, type RecordKind } from "../table/types";
import {
  CheckmarkCircle02Icon,
  Edit01Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";

/** The correction routes, closed over the record kind; only automatic records are corrected. */
const PLATE_PATHS = {
  entry: "/api/entries/automatic",
  weighment: "/api/weighments/automatic",
} as const;

function createCorrectPlateFormSchema(currentPlate: string | null) {
  return plateCorrectionSchema.extend({
    vehicle_number: plateCorrectionSchema.shape.vehicle_number.refine(
      (plate) => plate !== currentPlate,
      {
        error: "New vehicle number must be different from the current plate.",
      },
    ),
  });
}

interface CorrectPlateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: RecordKind;
  recordId: number | null;
  currentPlate: string | null;
  description: string;
  userRole?: UserRole | null;
  /** Toast text; `weighmentIds` are the weighments an entry was re-matched into. */
  successDescription: (newPlate: string, weighmentIds: number[]) => string;
  children?: React.ReactNode;
}

/** Shared dialog for automatic entry and weighment plate corrections. */
export function CorrectPlateDialog({ open, onOpenChange, ...formProps }: CorrectPlateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <CorrectPlateForm onClose={() => onOpenChange(false)} {...formProps} />
      </DialogContent>
    </Dialog>
  );
}

/** Mounted with the dialog, so every opening starts from the record's current plate. */
function CorrectPlateForm({
  kind,
  recordId,
  currentPlate,
  description,
  userRole,
  successDescription,
  onClose,
  children,
}: Omit<CorrectPlateDialogProps, "open" | "onOpenChange"> & { onClose: () => void }) {
  const queryClient = useQueryClient();
  // Through a mutation, so a 401 reaches the cache's session-expired handler.
  const plateMutation = useMutation({
    mutationFn: (values: { vehicle_number: string; reason: string }) =>
      fetch(PLATE_PATHS[kind], {
        method: "PATCH",
        body: { id: recordId ?? 0, ...values },
        retry: 0,
      }),
  });
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(createCorrectPlateFormSchema(currentPlate)),
    defaultValues: {
      vehicle_number: currentPlate && currentPlate !== NO_PLATE_DETECTED ? currentPlate : "",
      reason: "",
    },
  });

  const isOnceOnly = userRole === "operator" || userRole === "manager";

  const onSubmit = async (values: { vehicle_number: string; reason: string }) => {
    if (recordId === null) return;
    try {
      // Only an entry's answer lists the weighments it was re-matched into.
      const response = await plateMutation.mutateAsync(values);
      const weighmentIds = response.data?.weighment_ids ?? [];
      toast.add({
        type: "success",
        title: "Plate updated",
        description: successDescription(values.vehicle_number, weighmentIds),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.dataTable(recordTableId(kind, "automatic")),
      });
      onClose();
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Plate correction failed",
        description: setFormServerError(setError, err, "Failed to update vehicle plate."),
      });
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <DialogHeader>
        <IconDialogTitle icon={Edit01Icon}>Correct Vehicle Plate</IconDialogTitle>
        <DialogDescription className="text-xs">{description}</DialogDescription>
      </DialogHeader>

      {children}

      {isOnceOnly && (
        <Callout
          icon={InformationCircleIcon}
          iconClassName="text-primary"
          className="text-2xs/relaxed"
        >
          As {userRole === "manager" ? "a Manager" : "an Operator"}, you can only edit this plate
          once. Further edits require an Administrator.
        </Callout>
      )}

      <FormRequiredNotice />
      <FormField control={control} name="vehicle_number" label="New Vehicle Number">
        {(field) => (
          <Input
            {...field}
            placeholder="e.g. MH12AB1234"
            disabled={isSubmitting}
            className="font-mono uppercase"
            autoComplete="off"
          />
        )}
      </FormField>

      <ReasonField
        control={control}
        name="reason"
        placeholder="e.g. Camera misread the last digit."
        disabled={isSubmitting}
      />

      <FormRootError control={control} />

      <DialogSubmitFooter
        onCancel={onClose}
        isSubmitting={isSubmitting}
        submitLabel="Update Plate"
        submitIcon={CheckmarkCircle02Icon}
      />
    </form>
  );
}
