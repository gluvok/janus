"use client";

import { useEffect, useId, useRef } from "react";
import { useFormContext } from "react-hook-form";
import { HugeiconsIcon } from "@hugeicons/react";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Switch } from "@/components/ui/switch";
import { FormField } from "@/components/forms";
import { Key01Icon, TextFontIcon, UserIcon } from "@hugeicons/core-free-icons";

/** The fields these components bind to. They read the form from the nearest FormProvider. */
interface IdentityFormValues {
  name: string;
  username: string;
  password?: string;
  currentPassword?: string;
}

type PasswordFieldName = "password" | "currentPassword";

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

/**
 * A "Change password" switch over the password fields, so the form stays short until a password
 * change is asked for. Turning it off resets the fields it covers: an empty password means "keep
 * the current one" to the schemas, so a hidden field never blocks saving.
 */
export function PasswordChangeSection({
  open,
  onOpenChange,
  description,
  fields,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  description: string;
  /** The password fields it covers, reset when the switch is turned off. */
  fields: readonly PasswordFieldName[];
  children: React.ReactNode;
}) {
  const { resetField } = useFormContext<IdentityFormValues>();
  const id = useId();
  const switchId = `${id}-switch`;
  const regionId = `${id}-fields`;
  const regionRef = useRef<HTMLDivElement>(null);

  // Turning the switch on means "I want to type a password": put the cursor in the first field.
  useEffect(() => {
    if (open) regionRef.current?.querySelector("input")?.focus();
  }, [open]);

  const onCheckedChange = (checked: boolean) => {
    if (!checked) fields.forEach((name) => resetField(name));
    onOpenChange(checked);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/40 px-3 py-2.5">
        <label htmlFor={switchId} className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
          <HugeiconsIcon
            icon={Key01Icon}
            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
          />
          <span className="flex flex-col gap-0.5">
            <span className="text-xs font-medium">Change password</span>
            <span className="text-2xs text-muted-foreground">{description}</span>
          </span>
        </label>
        <Switch
          id={switchId}
          checked={open}
          onCheckedChange={onCheckedChange}
          aria-controls={regionId}
        />
      </div>
      <div ref={regionRef} id={regionId} className="flex flex-col gap-4 empty:hidden">
        {children}
      </div>
    </div>
  );
}
