"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { http } from "@/lib/http";
import { toast } from "@/components/ui/toast";
import { setFormServerError } from "@/components/form-primitives";
import { UserAdd01Icon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import { UserDialogShell, UserFormFields } from "./dialog-primitives";
import {
  createUserSchema,
  updateUserSchema,
  type CreateUserInput,
  type UpdateUserInput,
  type User,
} from "./types";
import { useUserStore } from "@/stores/use-user-store";
import { useFilterOptionsStore } from "@/stores/use-filter-options-store";

export interface CreateUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

const INITIAL_CREATE_VALUES: CreateUserInput = {
  name: "",
  role: "operator",
  username: "",
  password: "",
};

export function CreateUserDialog({ open, onOpenChange, onSuccess }: CreateUserDialogProps) {
  const form = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: INITIAL_CREATE_VALUES,
  });
  const { reset, setError } = form;

  useEffect(() => {
    if (open) reset(INITIAL_CREATE_VALUES);
  }, [open, reset]);

  const onSubmit = async (values: CreateUserInput) => {
    try {
      await http.post("/api/users", values);
      useFilterOptionsStore.getState().invalidateUsers();

      toast.add({
        type: "success",
        title: "User created",
        description: `Account "${values.username}" has been created successfully.`,
      });

      onSuccess();
      onOpenChange(false);
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Failed to create user",
        description: setFormServerError(setError, err, "An unexpected error occurred."),
      });
    }
  };

  return (
    <UserDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Add New Staff User"
      description="Provision a new system operator or staff account."
      headerIcon={UserAdd01Icon}
      form={form}
      onSubmit={onSubmit}
      submitLabel="Create User"
    >
      <UserFormFields isPasswordRequired />
    </UserDialogShell>
  );
}

export interface EditUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: User;
  onSuccess: () => void;
}

function getEditInitialValues(user: User): UpdateUserInput {
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    username: user.username,
    password: "",
  };
}

export function EditUserDialog({ open, onOpenChange, user, onSuccess }: EditUserDialogProps) {
  const currentUser = useUserStore((s) => s.user);
  const isEditingSelf = currentUser?.id === user.id;

  const form = useForm<UpdateUserInput>({
    resolver: zodResolver(updateUserSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: getEditInitialValues(user),
  });
  const { reset, setError } = form;

  useEffect(() => {
    if (open) reset(getEditInitialValues(user));
  }, [open, user, reset]);

  const onSubmit = async ({ password, ...values }: UpdateUserInput) => {
    // The schema has already trimmed the password; an empty one means "keep the current".
    const payload: UpdateUserInput = { ...values, ...(password ? { password } : {}) };

    try {
      const res = await http.patch<{ data?: User }>("/api/users", payload);
      useFilterOptionsStore.getState().invalidateUsers();
      if (isEditingSelf && res.data?.data) {
        useUserStore.getState().setUser(res.data.data);
      }

      toast.add({
        type: "success",
        title: "User updated",
        description: `Account "${payload.username}" has been successfully updated.`,
      });

      onSuccess();
      onOpenChange(false);
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Failed to update user",
        description: setFormServerError(setError, err, "An unexpected error occurred."),
      });
    }
  };

  return (
    <UserDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Edit Staff User"
      description="Modify account credentials and system role."
      headerIcon={UserEdit01Icon}
      form={form}
      onSubmit={onSubmit}
      submitLabel="Save Changes"
    >
      <UserFormFields isPasswordRequired={false} roleDisabled={isEditingSelf} />
    </UserDialogShell>
  );
}
