"use client";

import type * as React from "react";
import {
  FormProvider,
  type FieldValues,
  type SubmitHandler,
  type UseFormReturn,
} from "react-hook-form";
import { DialogActionFooter, FormRequiredNotice, FormRootError } from "@/components/forms";
import { FullNameField, PasswordField, UsernameField } from "@/components/forms/user-fields";
import { SystemRoleSelect } from "./role-select";

interface UserFormProps<TInput extends FieldValues, TOutput> {
  form: UseFormReturn<TInput, unknown, TOutput>;
  onSubmit: SubmitHandler<TOutput>;
  onCancel: () => void;
  submitLabel: string;
  children: React.ReactNode;
}

/** Form frame for the staff user dialogs. Provides the form to the fields inside it. */
export function UserForm<TInput extends FieldValues, TOutput>({
  form,
  onSubmit,
  onCancel,
  submitLabel,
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

        <DialogActionFooter onCancel={onCancel} submitLabel={submitLabel} />
      </form>
    </FormProvider>
  );
}

/** Name, role, username and password fields shared by the create and edit dialogs. */
export function UserFormFields({ isPasswordRequired }: { isPasswordRequired: boolean }) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FullNameField
          placeholder="e.g. Alex Morgan"
          description="Operator name displayed in audit trails."
        />
        <SystemRoleSelect />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <UsernameField
          placeholder="e.g. alex_operator"
          description="Unique lowercase login handle."
        />
        <PasswordField required={isPasswordRequired} />
      </div>
    </>
  );
}
