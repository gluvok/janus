"use client";

import type * as React from "react";
import {
  FormProvider,
  useFormContext,
  type FieldValues,
  type SubmitHandler,
  type UseFormReturn,
} from "react-hook-form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Briefcase01Icon,
  CrownIcon,
  HeadsetIcon,
  SecurityCheckIcon,
  type UserIcon,
} from "@hugeicons/core-free-icons";
import {
  DialogActionFooter,
  DialogIconBadge,
  FormField,
  FormRequiredNotice,
  FormRootError,
} from "@/components/form-primitives";
import { FullNameField, PasswordField, UsernameField } from "@/components/forms/user-fields";
import { type UserRole } from "@/lib/schemas/users";

export const ROLE_OPTIONS = [
  { value: "admin", label: "Admin", icon: CrownIcon },
  { value: "manager", label: "Manager", icon: Briefcase01Icon },
  { value: "operator", label: "Operator", icon: HeadsetIcon },
];

interface UserDialogShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  headerIcon: typeof UserIcon;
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
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={headerIcon} />
            <DialogTitle>{title}</DialogTitle>
          </div>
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

function SystemRoleSelect() {
  const { control } = useFormContext<{ role: UserRole }>();

  return (
    <FormField
      control={control}
      name="role"
      label="System Role"
      icon={SecurityCheckIcon}
      description="Permission tier for system access."
    >
      {({ value, onChange, onBlur, ref, ...trigger }) => {
        const selected = ROLE_OPTIONS.find((option) => option.value === value) ?? ROLE_OPTIONS[0];
        return (
          <Select
            items={ROLE_OPTIONS}
            value={value}
            onValueChange={(next) => {
              if (next) onChange(next);
            }}
          >
            <SelectTrigger {...trigger} ref={ref} onBlur={onBlur} className="h-8 w-full text-xs">
              <SelectValue>
                {() => (
                  <span className="flex items-center gap-1.5 truncate">
                    <HugeiconsIcon
                      icon={selected.icon}
                      className="size-3.5 shrink-0 text-muted-foreground"
                    />
                    <span className="truncate">{selected.label}</span>
                  </span>
                )}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {ROLE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value} className="text-xs">
                    <HugeiconsIcon
                      icon={option.icon}
                      className="size-3.5 shrink-0 text-muted-foreground"
                    />
                    <span>{option.label}</span>
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        );
      }}
    </FormField>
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
