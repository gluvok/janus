"use client";

import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
import { RequiredFieldLabel } from "@/components/required-field-label";
import { Key01Icon, TextFontIcon, UserIcon } from "@hugeicons/core-free-icons";

export interface FullNameFieldProps {
  value: string;
  onChange: (val: string) => void;
  placeholder: string;
  description: string;
  error?: string;
}

export function FullNameField({
  value,
  onChange,
  placeholder,
  description,
  error,
}: FullNameFieldProps) {
  return (
    <Field data-invalid={Boolean(error)}>
      <RequiredFieldLabel htmlFor="user-name" icon={UserIcon}>
        Full Name
      </RequiredFieldLabel>
      <Input
        id="user-name"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        className="h-8 text-xs"
      />
      {error && <FieldError errors={[{ message: error }]} />}
      <FieldDescription>{description}</FieldDescription>
    </Field>
  );
}

export interface UsernameFieldProps {
  value: string;
  onChange: (val: string) => void;
  error?: string;
  placeholder?: string;
  description?: string;
  isRequired?: boolean;
}

export function UsernameField({
  value,
  onChange,
  error,
  placeholder = "e.g. jdoe",
  description = "Unique user identifier.",
  isRequired = true,
}: UsernameFieldProps) {
  return (
    <Field data-invalid={Boolean(error)}>
      <RequiredFieldLabel htmlFor="user-username" icon={TextFontIcon} required={isRequired}>
        Username
      </RequiredFieldLabel>
      <Input
        id="user-username"
        value={value}
        onChange={(e) => onChange(e.target.value.toLowerCase())}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        className="h-8 font-mono text-xs"
        autoComplete="off"
      />
      {error && <FieldError errors={[{ message: error }]} />}
      <FieldDescription>{description}</FieldDescription>
    </Field>
  );
}

export interface PasswordFieldProps {
  value: string;
  onChange: (val: string) => void;
  error?: string;
  isRequired?: boolean;
  placeholder?: string;
  description?: string;
}

export function PasswordField({
  value,
  onChange,
  error,
  isRequired = true,
  placeholder,
  description,
}: PasswordFieldProps) {
  const defaultPlaceholder = isRequired ? "At least 6 characters" : "Leave blank to keep current";
  const defaultDescription = isRequired ? "Minimum 6 characters." : "Account password.";

  return (
    <Field data-invalid={Boolean(error)}>
      <RequiredFieldLabel htmlFor="user-password" icon={Key01Icon} required={isRequired}>
        {isRequired ? "Password" : "New Password (Optional)"}
      </RequiredFieldLabel>
      <PasswordInput
        id="user-password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? defaultPlaceholder}
        aria-invalid={Boolean(error)}
        className="h-8 text-xs"
        autoComplete="new-password"
      />
      {error && <FieldError errors={[{ message: error }]} />}
      <FieldDescription>{description ?? defaultDescription}</FieldDescription>
    </Field>
  );
}
