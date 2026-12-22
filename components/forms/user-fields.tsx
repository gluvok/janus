"use client";

import { useFormContext } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { FormField } from "./form-field";
import { Key01Icon, TextFontIcon, UserIcon } from "@hugeicons/core-free-icons";

/** The fields these components bind to. They read the form from the nearest FormProvider. */
interface IdentityFormValues {
  name: string;
  username: string;
  password?: string;
  currentPassword?: string;
}

export function FullNameField({
  placeholder,
  description,
}: {
  placeholder: string;
  description: string;
}) {
  const { control } = useFormContext<IdentityFormValues>();
  return (
    <FormField
      control={control}
      name="name"
      label="Full Name"
      icon={UserIcon}
      description={description}
    >
      {(field) => <Input {...field} placeholder={placeholder} className="h-8 text-xs" />}
    </FormField>
  );
}

export function UsernameField({
  placeholder = "e.g. jdoe",
  description = "Unique user identifier.",
}: {
  placeholder?: string;
  description?: string;
}) {
  const { control } = useFormContext<IdentityFormValues>();
  return (
    <FormField
      control={control}
      name="username"
      label="Username"
      icon={TextFontIcon}
      description={description}
    >
      {(field) => (
        <Input
          {...field}
          onChange={(e) => field.onChange(e.target.value.toLowerCase())}
          placeholder={placeholder}
          className="h-8 font-mono text-xs"
          autoComplete="off"
        />
      )}
    </FormField>
  );
}

export function PasswordField({
  required = true,
  label,
  placeholder,
  description,
}: {
  required?: boolean;
  label?: string;
  placeholder?: string;
  description?: string;
}) {
  const { control } = useFormContext<IdentityFormValues>();
  return (
    <FormField
      control={control}
      name="password"
      label={label ?? (required ? "Password" : "New Password (Optional)")}
      icon={Key01Icon}
      required={required}
      description={description ?? (required ? "Minimum 6 characters." : "Account password.")}
    >
      {(field) => (
        <PasswordInput
          {...field}
          value={field.value ?? ""}
          placeholder={
            placeholder ?? (required ? "At least 6 characters" : "Leave blank to keep current")
          }
          className="h-8 text-xs"
          autoComplete="new-password"
        />
      )}
    </FormField>
  );
}

export function CurrentPasswordField({ description }: { description: string }) {
  const { control } = useFormContext<IdentityFormValues>();
  return (
    <FormField
      control={control}
      name="currentPassword"
      label="Current Password"
      icon={Key01Icon}
      description={description}
    >
      {(field) => (
        <PasswordInput
          {...field}
          value={field.value ?? ""}
          placeholder="Enter your current password"
          className="h-8 text-xs"
          autoComplete="current-password"
        />
      )}
    </FormField>
  );
}
