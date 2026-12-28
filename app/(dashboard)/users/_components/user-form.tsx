"use client";

import { useState } from "react";
import type * as React from "react";
import {
  FormProvider,
  type FieldValues,
  type SubmitHandler,
  type UseFormReturn,
} from "react-hook-form";
import { toast } from "@/components/ui/toast";
import { DialogActionFooter, FormRequiredNotice, FormRootError } from "@/components/forms";
import { PasswordChangeSection } from "@/components/forms/password-change-section";
import { FullNameField, PasswordField, UsernameField } from "@/components/forms/user-fields";
import type { User } from "@/lib/schemas/users";
import { SystemRoleSelect } from "./role-select";

interface UserFormProps<TInput extends FieldValues, TOutput> {
  form: UseFormReturn<TInput, unknown, TOutput>;
  onSubmit: SubmitHandler<TOutput>;
  onCancel: () => void;
  submitLabel: string;
  busyLabel?: string;
  requireDirty?: boolean;
  children: React.ReactNode;
}

/** Form frame for the staff user dialogs. Provides the form to the fields inside it. */
export function UserForm<TInput extends FieldValues, TOutput>({
  form,
  onSubmit,
  onCancel,
  submitLabel,
  busyLabel,
  requireDirty = true,
  children,
}: UserFormProps<TInput, TOutput>) {
  return (
    <FormProvider {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(onSubmit)}
        className="flex flex-col gap-4 pt-1 pb-0"
      >
        <FormRootError />
        <FormRequiredNotice />

        {children}

        <DialogActionFooter
          onCancel={onCancel}
          submitLabel={submitLabel}
          busyLabel={busyLabel}
          requireDirty={requireDirty}
        />
      </form>
    </FormProvider>
  );
}

function UserIdentityFields() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <FullNameField placeholder="e.g. Alex Morgan…" description="Staff full name." />
      <UsernameField
        placeholder="e.g. alex_operator…"
        description="Unique lowercase login handle."
      />
    </div>
  );
}

/** Name, username, role, and password fields for creating a new staff user. */
export function CreateUserFields() {
  return (
    <>
      <UserIdentityFields />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SystemRoleSelect />
        <PasswordField />
      </div>
    </>
  );
}

/** Name, username, role, and optional password-change switch for editing a staff user. */
export function EditUserFields() {
  const [changePassword, setChangePassword] = useState(false);

  return (
    <>
      <UserIdentityFields />
      <SystemRoleSelect />
      <PasswordChangeSection
        open={changePassword}
        onOpenChange={setChangePassword}
        description="Set a new password for this user."
      >
        {changePassword ? <PasswordField label="New Password" /> : null}
      </PasswordChangeSection>
    </>
  );
}

/** Awaits a create or update, puts the saved user into the filter options and confirms it. */
export async function saveUser(
  request: Promise<{ data: { data: User } }>,
  {
    upsert,
    title,
    description,
  }: { upsert: (user: User) => void; title: string; description: string },
): Promise<void> {
  const res = await request;
  upsert(res.data.data);
  toast.add({ type: "success", title, description });
}
