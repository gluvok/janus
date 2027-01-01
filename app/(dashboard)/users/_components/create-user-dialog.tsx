"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { http } from "@/lib/http";
import { reportFormServerError } from "@/components/forms";
import { UserAdd01Icon } from "@hugeicons/core-free-icons";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import { CreateUserFields, saveUser, UserForm } from "./user-form";
import { createUserSchema, type CreateUserInput, type User } from "@/lib/schemas/users";
import { useUpdateFilterOptions } from "@/hooks/use-filter-options";

interface CreateUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function CreateUserDialog({ open, onOpenChange, onSuccess }: CreateUserDialogProps) {
  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Add New Staff User"
      description="Create a new operator or staff account."
      icon={UserAdd01Icon}
    >
      <CreateUserForm onSuccess={onSuccess} onClose={() => onOpenChange(false)} />
    </FormDialogShell>
  );
}

const INITIAL_CREATE_VALUES: CreateUserInput = {
  name: "",
  role: "operator",
  username: "",
  password: "",
};

function CreateUserForm({ onSuccess, onClose }: { onSuccess: () => void; onClose: () => void }) {
  const userOptions = useUpdateFilterOptions("users");
  const form = useForm({
    resolver: zodResolver(createUserSchema),
    defaultValues: INITIAL_CREATE_VALUES,
  });

  const onSubmit = async (values: CreateUserInput) => {
    try {
      await saveUser(http.post<{ data: User }>("/api/users", values), {
        upsert: userOptions.upsert,
        title: "User Created",
        describe: (saved) => `Created account “${saved.username}”.`,
      });
      onClose();
      onSuccess();
    } catch (err: unknown) {
      reportFormServerError(form.setError, err, {
        title: "Couldn’t Create User",
        fallback: "Couldn’t create this user. Try again in a moment.",
      });
    }
  };

  return (
    <UserForm
      form={form}
      onSubmit={onSubmit}
      onCancel={onClose}
      submitLabel="Create User"
      busyLabel="Creating User…"
      requireDirty={false}
    >
      <CreateUserFields />
    </UserForm>
  );
}
