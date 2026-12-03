"use client";

import type { AppIcon } from "@/lib/icons";
import type * as React from "react";
import {
  FormProvider,
  type FieldValues,
  type SubmitHandler,
  type UseFormReturn,
} from "react-hook-form";
import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { DialogActionFooter, FormRequiredNotice, FormRootError } from "@/components/forms";
import { IconDialogTitle } from "@/components/dialogs/icon-dialog-title";
import { FullNameField, PasswordField, UsernameField } from "@/components/forms/user-fields";
import { SystemRoleSelect } from "./role-select";

interface UserDialogShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  headerIcon: AppIcon;
  /** The form. It mounts with the dialog, so every opening starts from fresh values. */
  children: React.ReactNode;
}

/** Dialog frame for the staff user forms. */
export function UserDialogShell({
  open,
  onOpenChange,
  title,
  description,
  headerIcon,
  children,
}: UserDialogShellProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg pb-3">
        <DialogHeader>
          <IconDialogTitle icon={headerIcon}>{title}</IconDialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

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
