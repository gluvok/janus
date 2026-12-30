import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { fetch } from "void/client";
import { toast } from "@/components/ui/toast";
import { setFormServerError } from "@/components/forms";
import { UserAdd01Icon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import { UserForm, UserFormFields } from "./dialog-primitives";
import {
  createUserSchema,
  updateUserSchema,
  type CreateUserInput,
  type UpdateUserInput,
  type User,
} from "@/schemas/users";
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
      description="Provision a new system operator or staff account."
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
  // Through a mutation, so a 401 reaches the cache's session-expired handler. The route answers
  // 201 through Response.json, so typed fetch can't infer the body; it is `{ data: User }`.
  const createUser = useMutation({
    mutationFn: async (body: CreateUserInput) =>
      (await fetch("/api/users", { method: "POST", body, retry: 0 })) as { data: User },
  });
  const form = useForm({
    resolver: zodResolver(createUserSchema),
    defaultValues: INITIAL_CREATE_VALUES,
  });

  const onSubmit = async (values: CreateUserInput) => {
    try {
      const { data } = await createUser.mutateAsync(values);
      userOptions.upsert(data);

      toast.add({
        type: "success",
        title: "User created",
        description: `Account "${values.username}" has been created successfully.`,
      });

      onSuccess();
      onClose();
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Failed to create user",
        description: setFormServerError(form.setError, err, "An unexpected error occurred."),
      });
    }
  };

  return (
    <UserForm form={form} onSubmit={onSubmit} onCancel={onClose} submitLabel="Create User">
      <UserFormFields isPasswordRequired />
    </UserForm>
  );
}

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
  const updateUser = useMutation({
    mutationFn: (body: UpdateUserInput) => fetch("/api/users", { method: "PATCH", body, retry: 0 }),
  });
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
    // Passwords are never trimmed; an empty one means "keep the current", so it is left out.
    const payload: UpdateUserInput = { ...values, ...(password ? { password } : {}) };

    try {
      const { data } = await updateUser.mutateAsync(payload);
      userOptions.upsert(data);

      toast.add({
        type: "success",
        title: "User updated",
        description: `Account "${payload.username}" has been successfully updated.`,
      });

      onSuccess();
      onClose();
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Failed to update user",
        description: setFormServerError(form.setError, err, "An unexpected error occurred."),
      });
    }
  };

  return (
    <UserForm form={form} onSubmit={onSubmit} onCancel={onClose} submitLabel="Save Changes">
      <UserFormFields isPasswordRequired={false} />
    </UserForm>
  );
}
