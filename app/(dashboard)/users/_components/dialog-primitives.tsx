"use client";

import { useState } from "react";
import type * as React from "react";
import {
  FormProvider,
  type FieldValues,
  type SubmitHandler,
  type UseFormReturn,
} from "react-hook-form";
import { DialogActionFooter, FormRequiredNotice, FormRootError } from "@/components/forms";
import {
  FullNameField,
  PasswordChangeSection,
  PasswordField,
  UsernameField,
} from "@/components/forms/user-fields";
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

/**
 * Name, role, username and password fields shared by the create and edit dialogs. A new user
 * needs a password; when editing, it sits behind a switch, since most edits leave it alone.
 */
export function UserFormFields({ isPasswordRequired }: { isPasswordRequired: boolean }) {
  const [changePassword, setChangePassword] = useState(false);

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FullNameField placeholder="e.g. Alex Morgan" description="Staff full name." />
        <UsernameField
          placeholder="e.g. alex_operator"
          description="Unique lowercase login handle."
        />
      </div>

      {/* Role pairs with the password when creating; when editing, the password sits behind
          the switch below, so Role takes the full row rather than leaving half of it empty. */}
      {isPasswordRequired ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SystemRoleSelect />
          <PasswordField />
        </div>
      ) : (
        <SystemRoleSelect />
      )}

      {!isPasswordRequired && (
        <PasswordChangeSection
          open={changePassword}
          onOpenChange={setChangePassword}
          description="Set a new password for this user."
          fields={["password"]}
        >
          {changePassword && (
            <PasswordField
              label="New Password"
              placeholder="At least 6 characters"
              description="Minimum 6 characters."
            />
          )}
        </PasswordChangeSection>
      )}
    </>
  );
}
