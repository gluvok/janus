"use client";

import { useId } from "react";
import { useController, useFormState, type Control } from "react-hook-form";
import { Input } from "@/components/ui/input";
import {
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { FormField } from "@/components/forms";
import { NumberInput } from "@/components/forms/number-input";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Clock01Icon,
  Image01Icon,
  ImagesIcon,
  Layout2ColumnIcon,
  Mail01Icon,
  TextFontIcon,
} from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";
import { type FactoryFormInput } from "@/lib/schemas/factory";

const RECEIPT_IMAGE_OPTIONS = [
  {
    value: 1,
    label: "1 per Row",
    description: "Full-width photos, 2 per page",
    icon: Image01Icon,
  },
  {
    value: 2,
    label: "2 per Row (Default)",
    description: "Smaller photos, up to 8 per page",
    icon: Layout2ColumnIcon,
  },
] as const;

interface FactoryFormProps {
  control: Control<FactoryFormInput>;
  readOnly?: boolean;
}

function ReceiptImagesPerRowField({
  control,
  readOnly,
}: {
  control: Control<FactoryFormInput>;
  readOnly: boolean;
}) {
  const groupId = useId();
  const descriptionId = `${groupId}-description`;
  const {
    field: { value, onChange, onBlur, ref, name },
    fieldState,
  } = useController({
    control,
    name: "receipt_images_per_row",
  });

  return (
    <FieldSet data-invalid={Boolean(fieldState.error)} className="gap-1.5">
      <FieldLegend variant="label" className="mb-0 flex items-center gap-1.5 text-xs font-medium">
        <HugeiconsIcon
          icon={ImagesIcon}
          className="size-3.5 text-muted-foreground"
          aria-hidden="true"
        />
        Receipt Images per Row
      </FieldLegend>
      <FieldDescription id={descriptionId} className="mb-1">
        Photos per receipt row.
      </FieldDescription>
      <RadioGroup
        ref={ref}
        name={name}
        onBlur={onBlur}
        value={String(value)}
        onValueChange={(next) => {
          if (next) onChange(Number(next));
        }}
        disabled={readOnly}
        aria-describedby={descriptionId}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        {RECEIPT_IMAGE_OPTIONS.map((opt) => {
          const isSelected = value === opt.value;
          const optionId = `${groupId}-${opt.value}`;
          return (
            <FieldLabel
              key={opt.value}
              htmlFor={optionId}
              className={cn(
                "flex h-full w-full items-start gap-3 rounded-lg border p-3 font-normal transition-[color,background-color,border-color,box-shadow] duration-150 ease-out",
                readOnly ? "cursor-not-allowed opacity-70" : "cursor-pointer",
                isSelected
                  ? "border-primary bg-primary/5 shadow-2xs"
                  : "border-border/80 bg-background text-muted-foreground hover:border-border hover:bg-accent/30",
              )}
            >
              <RadioGroupItem id={optionId} value={String(opt.value)} className="mt-0.5 shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex items-center gap-1.5 text-xs text-foreground">
                  <HugeiconsIcon
                    icon={opt.icon}
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className={cn(isSelected && "font-semibold text-primary")}>
                    {opt.label}
                  </span>
                </div>
                <span className="text-2xs leading-normal text-muted-foreground">
                  {opt.description}
                </span>
              </div>
            </FieldLabel>
          );
        })}
      </RadioGroup>
      {fieldState.error ? <FieldError errors={[fieldState.error]} /> : null}
    </FieldSet>
  );
}

export function FactoryForm({ control, readOnly = false }: FactoryFormProps) {
  const { errors } = useFormState({ control });
  // An error takes the hint's line, so nothing in the fixed-height dialog moves when it appears.
  // Hints get the errors' line height, and the errors have to fit one line of a half-width field.
  const hint = (name: keyof FactoryFormInput, text: string) => (errors[name] ? undefined : text);

  return (
    <div className="flex flex-col gap-4 **:data-[slot=field-description]:leading-relaxed">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField
          control={control}
          name="name"
          label="Factory Name"
          icon={TextFontIcon}
          description={hint("name", "Shown on Home and on receipts.")}
        >
          {(field) => (
            <Input
              {...field}
              placeholder="e.g. Deccan Mills…"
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
          required={false}
          description={hint("email", "Leave blank to turn off slip emails.")}
        >
          {(field) => (
            <Input
              {...field}
              type="email"
              inputMode="email"
              placeholder="e.g. alerts@example.com…"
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
        name="pairing_wait_hours"
        label="Pairing Wait (Hours)"
        icon={Clock01Icon}
        description={hint("pairing_wait_hours", "Older unpaired readings start a new visit.")}
      >
        {(field) => (
          <NumberInput
            {...field}
            inputMode="numeric"
            min="1"
            max="168"
            step="1"
            disabled={readOnly}
            autoComplete="off"
            className="h-8 text-xs tabular-nums"
          />
        )}
      </FormField>

      <ReceiptImagesPerRowField control={control} readOnly={readOnly} />
    </div>
  );
}
