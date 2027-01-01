"use client";

import { useForm, useFormState } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { http } from "@/lib/http";
import { reportFormServerError } from "@/components/forms";
import { UserEdit01Icon } from "@hugeicons/core-free-icons";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import { EditUserFields, saveUser, UserForm } from "./user-form";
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
      description="Update this account’s details and role."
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

  const { dirtyFields } = useFormState({ control: form.control });

  const onSubmit = async (values: UpdateUserInput) => {
    // The row may be hours old: sending an unedited field would undo another admin's change to it.
    const changes: UpdateUserInput = {
      id: user.id,
      name: dirtyFields.name ? values.name : undefined,
      role: dirtyFields.role ? values.role : undefined,
      username: dirtyFields.username ? values.username : undefined,
      password: dirtyFields.password ? values.password : undefined,
    };
    try {
      await saveUser(http.patch<{ data: User }>("/api/users", changes), {
        upsert: userOptions.upsert,
        title: "User Updated",
        describe: (saved) => `Updated account “${saved.username}”.`,
      });
      onClose();
      onSuccess();
    } catch (err: unknown) {
      reportFormServerError(form.setError, err, {
        title: "Couldn’t Update User",
        fallback: "Couldn’t save changes to this user. Try again in a moment.",
      });
    }
  };

  return (
    <UserForm
      form={form}
      onSubmit={onSubmit}
      onCancel={onClose}
      submitLabel="Save Changes"
      busyLabel="Saving…"
    >
      <EditUserFields />
    </UserForm>
  );
}
