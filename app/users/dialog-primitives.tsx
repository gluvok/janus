"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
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
  FormErrorBanner,
  FormRequiredNotice,
} from "@/components/form-primitives";
import { RequiredFieldLabel } from "@/components/required-field-label";
import { FullNameField, PasswordField, UsernameField } from "@/components/user-fields";
import { type UserRole } from "./types";

export const ROLE_OPTIONS = [
  { value: "admin", label: "Admin", icon: CrownIcon },
  { value: "manager", label: "Manager", icon: Briefcase01Icon },
  { value: "operator", label: "Operator", icon: HeadsetIcon },
];

/* -------------------------------------------------------------------------- */
/* Shell: Dialog Frame, Header, Error Banner, Dirty Indicator & Action Buttons */
/* -------------------------------------------------------------------------- */

interface UserDialogShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  headerIcon: typeof UserIcon;
  formError: string | null;
  isDirty: boolean;
  isSubmitting: boolean;
  onSubmit: () => void;
  submitLabel: string;
  children: React.ReactNode;
}

export function UserDialogShell({
  open,
  onOpenChange,
  title,
  description,
  headerIcon,
  formError,
  isDirty,
  isSubmitting,
  onSubmit,
  submitLabel,
  children,
}: UserDialogShellProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg pb-3">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <DialogIconBadge icon={headerIcon} />
            <DialogTitle>{title}</DialogTitle>
          </div>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (isDirty && !isSubmitting) {
              onSubmit();
            }
          }}
          className="flex flex-col gap-4 pt-1 pb-0"
        >
          <FormErrorBanner error={formError} />
          <FormRequiredNotice />

          {children}

          <DialogActionFooter
            isDirty={isDirty}
            isSubmitting={isSubmitting}
            onCancel={() => onOpenChange(false)}
            submitLabel={submitLabel}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Credentials 2-Column Grid (Username & Password)                            */
/* -------------------------------------------------------------------------- */

interface CredentialsFieldsProps {
  username: string;
  setUsername: (val: string) => void;
  usernameError?: string;
  password: string;
  setPassword: (val: string) => void;
  passwordError?: string;
  isPasswordRequired: boolean;
  usernamePlaceholder: string;
  usernameDescription: string;
}

export function CredentialsFields({
  username,
  setUsername,
  usernameError,
  password,
  setPassword,
  passwordError,
  isPasswordRequired,
  usernamePlaceholder,
  usernameDescription,
}: CredentialsFieldsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <UsernameField
        value={username}
        onChange={setUsername}
        error={usernameError}
        placeholder={usernamePlaceholder}
        description={usernameDescription}
        isRequired={true}
      />
      <PasswordField
        value={password}
        onChange={setPassword}
        error={passwordError}
        isRequired={isPasswordRequired}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* System Role Selector                                                       */
/* -------------------------------------------------------------------------- */

interface SystemRoleSelectProps {
  value: UserRole;
  onChange: (role: UserRole) => void;
  error?: string;
  disabled?: boolean;
}

export function SystemRoleSelect({
  value,
  onChange,
  error,
  disabled = false,
}: SystemRoleSelectProps) {
  const selectedOpt = ROLE_OPTIONS.find((o) => o.value === value) ?? ROLE_OPTIONS[0];

  return (
    <Field data-invalid={Boolean(error)}>
      <RequiredFieldLabel htmlFor="user-role" icon={SecurityCheckIcon}>
        System Role
      </RequiredFieldLabel>
      <Select
        items={ROLE_OPTIONS}
        value={value}
        disabled={disabled}
        onValueChange={(val) => {
          if (!disabled && val) onChange(val as UserRole);
        }}
      >
        <SelectTrigger id="user-role" className="h-8 w-full text-xs">
          <SelectValue>
            {() => (
              <span className="flex items-center gap-1.5 truncate">
                <HugeiconsIcon
                  icon={selectedOpt.icon}
                  className="size-3.5 shrink-0 text-muted-foreground"
                />
                <span className="truncate">{selectedOpt.label}</span>
              </span>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {ROLE_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value} className="text-xs">
                <HugeiconsIcon
                  icon={opt.icon}
                  className="size-3.5 shrink-0 text-muted-foreground"
                />
                <span>{opt.label}</span>
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {error && <FieldError errors={[{ message: error }]} />}
      <FieldDescription>Permission tier for system access.</FieldDescription>
    </Field>
  );
}

/* -------------------------------------------------------------------------- */
/* Composite Form Fields (Full Name, Role & Credentials)                      */
/* -------------------------------------------------------------------------- */

export interface UserFormFieldsProps {
  name: string;
  setName: (val: string) => void;
  nameError?: string;
  role: UserRole;
  setRole: (val: UserRole) => void;
  roleError?: string;
  roleDisabled?: boolean;
  username: string;
  setUsername: (val: string) => void;
  usernameError?: string;
  password?: string;
  setPassword: (val: string) => void;
  passwordError?: string;
  isPasswordRequired: boolean;
}

export function UserFormFields({
  name,
  setName,
  nameError,
  role,
  setRole,
  roleError,
  roleDisabled = false,
  username,
  setUsername,
  usernameError,
  password,
  setPassword,
  passwordError,
  isPasswordRequired,
}: UserFormFieldsProps) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FullNameField
          value={name}
          onChange={setName}
          placeholder="e.g. Alex Morgan"
          description="Operator name displayed in audit trails."
          error={nameError}
        />
        <SystemRoleSelect
          value={role}
          onChange={setRole}
          error={roleError}
          disabled={roleDisabled}
        />
      </div>

      <CredentialsFields
        username={username}
        setUsername={setUsername}
        usernameError={usernameError}
        password={password ?? ""}
        setPassword={setPassword}
        passwordError={passwordError}
        isPasswordRequired={isPasswordRequired}
        usernamePlaceholder="e.g. alex_operator"
        usernameDescription="Unique lowercase login handle."
      />
    </>
  );
}
