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
import { FullNameField, PasswordField, UsernameField } from "@/components/user-fields";
import { type UserRole } from "./types";

export const ROLE_OPTIONS = [
  { value: "admin", label: "Admin", icon: CrownIcon },
  { value: "manager", label: "Manager", icon: Briefcase01Icon },
  { value: "operator", label: "Operator", icon: HeadsetIcon },
];

interface UserDialogShellProps<T extends FieldValues> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  headerIcon: typeof UserIcon;
  form: UseFormReturn<T>;
  onSubmit: SubmitHandler<T>;
  submitLabel: string;
  children: React.ReactNode;
}

/** Dialog frame for the staff user forms. Provides the form to the fields inside it. */
export function UserDialogShell<T extends FieldValues>({
  open,
  onOpenChange,
  title,
  description,
  headerIcon,
  form,
  onSubmit,
  submitLabel,
  children,
}: UserDialogShellProps<T>) {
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

        <FormProvider {...form}>
          <form
            noValidate
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col gap-4 pt-1 pb-0"
          >
            <FormRootError />
            <FormRequiredNotice />

            {children}

            <DialogActionFooter onCancel={() => onOpenChange(false)} submitLabel={submitLabel} />
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}

function SystemRoleSelect({ disabled = false }: { disabled?: boolean }) {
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
            disabled={disabled}
            onValueChange={(next) => {
              if (next) onChange(next);
            }}
          >
            <SelectTrigger
              {...trigger}
              ref={ref}
              onBlur={onBlur}
              disabled={disabled}
              className="h-8 w-full text-xs"
            >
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
export function UserFormFields({
  isPasswordRequired,
  roleDisabled = false,
}: {
  isPasswordRequired: boolean;
  roleDisabled?: boolean;
}) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FullNameField
          placeholder="e.g. Alex Morgan"
          description="Operator name displayed in audit trails."
        />
        <SystemRoleSelect disabled={roleDisabled} />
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
