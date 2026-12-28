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
  autoComplete = "off",
}: {
  placeholder: string;
  description: string;
  autoComplete?: string;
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
      {(field) => (
        <Input
          {...field}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className="h-8 text-xs"
        />
      )}
    </FormField>
  );
}

export function UsernameField({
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
      name="username"
      label="Username"
      icon={TextFontIcon}
      description={description}
    >
      {(field) => (
        <Input
          {...field}
          onChange={(e) => {
            const target = e.currentTarget;
            const start = target.selectionStart;
            const end = target.selectionEnd;
            const lower = target.value.toLowerCase();
            field.onChange(lower);
            if (start !== null && end !== null && lower !== target.value) {
              requestAnimationFrame(() => target.setSelectionRange(start, end));
            }
          }}
          placeholder={placeholder}
          className="h-8 font-mono text-xs"
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
        />
      )}
    </FormField>
  );
}

export function PasswordField({ label = "Password" }: { label?: string }) {
  const { control } = useFormContext<IdentityFormValues>();
  return (
    <FormField
      control={control}
      name="password"
      label={label}
      icon={Key01Icon}
      description="Minimum 6 characters."
    >
      {(field) => (
        <PasswordInput
          {...field}
          value={field.value ?? ""}
          placeholder="At least 6 characters…"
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
          placeholder="Enter your current password…"
          className="h-8 text-xs"
          autoComplete="current-password"
        />
      )}
    </FormField>
  );
}
