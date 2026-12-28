"use client";

import { useFormContext } from "react-hook-form";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { HugeiconsIcon } from "@hugeicons/react";
import { SecurityCheckIcon } from "@hugeicons/core-free-icons";
import { FormField } from "@/components/forms";
import type { AppIcon } from "@/lib/icons";
import { ROLE_META, ROLE_OPTIONS } from "@/lib/roles";
import type { UserRole } from "@/lib/schemas/users";

/** Picks a user's role; each option shows the role's icon. */
export function SystemRoleSelect() {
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
        const selected = ROLE_META[value];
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
                  <span className="flex min-w-0 items-center gap-1.5">
                    <RoleOption {...selected} labelClassName="truncate" />
                  </span>
                )}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {ROLE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value} className="text-xs">
                    <RoleOption icon={option.icon} label={option.label} />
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

function RoleOption({
  icon,
  label,
  labelClassName,
}: {
  icon: AppIcon;
  label: string;
  labelClassName?: string;
}) {
  return (
    <>
      <HugeiconsIcon
        icon={icon}
        className="size-3.5 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
      <span className={labelClassName}>{label}</span>
    </>
  );
}
