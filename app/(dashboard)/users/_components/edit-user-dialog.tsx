"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { http } from "@/lib/http";
import { reportFormServerError } from "@/components/forms";
import { UserEdit01Icon } from "@hugeicons/core-free-icons";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import { saveUser, UserForm, UserFormFields } from "./user-form";
import { updateUserSchema, type UpdateUserInput, type User } from "@/lib/schemas/users";
import { useUpdateFilterOptions } from "@/hooks/use-filter-options";

interface EditUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: User;
  onSuccess: () => void;
}

export function EditUserDialog({ open, onOpenChange, user, onSuccess }: EditUserDialogProps) {
  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Edit Staff User"
      description="Modify account credentials and system role."
      icon={UserEdit01Icon}
    >
      <EditUserForm user={user} onSuccess={onSuccess} onClose={() => onOpenChange(false)} />
    </FormDialogShell>
  );
}

function EditUserForm({
  user,
  onSuccess,
  onClose,
}: {
  user: User;
  onSuccess: () => void;
  onClose: () => void;
}) {
  const userOptions = useUpdateFilterOptions("users");
  const form = useForm({
    resolver: zodResolver(updateUserSchema),
    defaultValues: {
      id: user.id,
      name: user.name,
      role: user.role,
      username: user.username,
      password: "",
    },
  });

  const onSubmit = async ({ password, ...values }: UpdateUserInput) => {
    // The schema has already trimmed the password; an empty one means "keep the current".
    const payload: UpdateUserInput = { ...values, ...(password ? { password } : {}) };

    try {
      await saveUser(http.patch<{ data: User }>("/api/users", payload), {
        upsert: userOptions.upsert,
        title: "User Updated",
        description: `Account "${payload.username}" has been successfully updated.`,
      });
      onClose();
      onSuccess();
    } catch (err: unknown) {
      reportFormServerError(form.setError, err, {
        title: "Failed to Update User",
        fallback: "An unexpected error occurred.",
      });
    }
  };

  return (
    <UserForm form={form} onSubmit={onSubmit} onCancel={onClose} submitLabel="Save Changes">
      <UserFormFields isPasswordRequired={false} />
    </UserForm>
  );
}
