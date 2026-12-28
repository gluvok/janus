"use client";

import type { Control } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { FormField } from "@/components/forms";
import { DialogIconBadge } from "@/components/dialogs/dialog-icon-badge";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Calendar01Icon,
  Clock01Icon,
  Image01Icon,
  ImagesIcon,
  Layout2ColumnIcon,
  Mail01Icon,
  TextFontIcon,
} from "@hugeicons/core-free-icons";
import { cn, formatDateTime } from "@/lib/utils";
import { type Factory, type FactoryFormInput } from "@/lib/schemas/factory";

const RECEIPT_IMAGE_OPTIONS = [
  {
    value: 1,
    label: "1 per row",
    description: "Full-width photos, 2 per page",
    icon: Image01Icon,
  },
  {
    value: 2,
    label: "2 per row (Default)",
    description: "Smaller photos, up to 8 per page",
    icon: Layout2ColumnIcon,
  },
] as const;

interface FactoryFormProps {
  factory: Factory;
  control: Control<FactoryFormInput>;
  readOnly?: boolean;
}

export function FactoryForm({ factory, control, readOnly = false }: FactoryFormProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField
          control={control}
          name="name"
          label="Factory Name"
          icon={TextFontIcon}
          description="Shown on Home and on receipts."
        >
          {(field) => (
            <Input
              {...field}
              placeholder="Enter factory name…"
              disabled={readOnly}
              autoComplete="off"
              className="h-8 w-full text-xs"
            />
          )}
        </FormField>

        <FormField
          control={control}
          name="email"
          label="Email"
          icon={Mail01Icon}
          description="Used for facility slip notifications."
        >
          {(field) => (
            <Input
              {...field}
              type="email"
              placeholder="alerts@example.com…"
              disabled={readOnly}
              autoComplete="off"
              spellCheck={false}
              className="h-8 w-full text-xs"
            />
          )}
        </FormField>
      </div>

      <FormField
        control={control}
        name="receipt_images_per_row"
        label="Receipt Images per Row"
        icon={ImagesIcon}
        description="Photos per receipt row."
      >
        {({ value, onChange, onBlur, ref, ...group }) => (
          <RadioGroup
            {...group}
            aria-label="Receipt images per row"
            ref={ref}
            onBlur={onBlur}
            value={String(value)}
            onValueChange={(next) => {
              if (next) onChange(Number(next));
            }}
            disabled={readOnly}
            className="grid grid-cols-1 sm:grid-cols-2 gap-3"
          >
            {RECEIPT_IMAGE_OPTIONS.map((opt) => {
              const isSelected = value === opt.value;
              const optionId = `${group.id}-${opt.value}`;
              return (
                <label
                  key={opt.value}
                  htmlFor={optionId}
                  className={cn(
                    "flex items-start gap-3 rounded-lg border p-3 transition-[color,background-color,border-color,box-shadow] duration-150 ease-out",
                    readOnly ? "cursor-not-allowed opacity-70" : "cursor-pointer",
                    isSelected
                      ? "border-primary bg-primary/5 shadow-2xs"
                      : "border-border/80 bg-background hover:bg-accent/30 hover:border-border text-muted-foreground",
                  )}
                >
                  <RadioGroupItem id={optionId} value={String(opt.value)} className="mt-0.5" />
                  <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs text-foreground">
                      <HugeiconsIcon
                        icon={opt.icon}
                        className="size-3.5 text-muted-foreground shrink-0"
                        aria-hidden="true"
                      />
                      <span className={cn(isSelected && "text-primary font-semibold")}>
                        {opt.label}
                      </span>
                    </div>
                    <span className="text-2xs text-muted-foreground leading-normal">
                      {opt.description}
                    </span>
                  </div>
                </label>
              );
            })}
          </RadioGroup>
        )}
      </FormField>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg bg-muted/30 p-3.5 text-xs border border-border/60">
        <div className="flex items-center gap-2.5">
          <DialogIconBadge icon={Calendar01Icon} iconClassName="size-3.5" />
          <div className="flex flex-col">
            <span className="text-2xs text-muted-foreground">Created On</span>
            <span className="font-medium text-foreground">
              {formatDateTime(factory.created_at)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <DialogIconBadge icon={Clock01Icon} iconClassName="size-3.5" />
          <div className="flex flex-col">
            <span className="text-2xs text-muted-foreground">Last Modified</span>
            <span className="font-medium text-foreground">
              {formatDateTime(factory.updated_at)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
