"use client";

import { useId, useState } from "react";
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

const PAIRING_WAIT_PRESETS = [
  { hours: null, label: "No Limit (Default)" },
  { hours: 24, label: "1 Day" },
  { hours: 48, label: "2 Days" },
] as const;

const optionCardClass = (isSelected: boolean, readOnly: boolean) =>
  cn(
    "rounded-lg border font-normal transition-[color,background-color,border-color,box-shadow] duration-150 ease-out",
    readOnly ? "cursor-not-allowed opacity-70" : "cursor-pointer",
    isSelected
      ? "border-primary bg-primary/5 shadow-2xs"
      : "border-border/80 bg-background text-muted-foreground hover:border-border hover:bg-accent/30",
  );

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
                optionCardClass(isSelected, readOnly),
                "flex h-full w-full items-start gap-3 p-3",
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

/**
 * How long an unpaired reading waits for its partner: no limit, a preset or a number of hours.
 * The hours field is always in its card, and an error takes the hint's line, so choosing an option
 * or failing validation moves nothing in the dialog.
 */
function PairingWaitField({
  control,
  readOnly,
}: {
  control: Control<FactoryFormInput>;
  readOnly: boolean;
}) {
  const groupId = useId();
  const hintId = `${groupId}-hint`;
  const customId = `${groupId}-custom`;
  const {
    field: { value, onChange, onBlur, ref, name },
    fieldState: { error },
  } = useController({ control, name: "pairing_wait_hours" });
  // Not read from the value: 24 typed as custom hours must not jump to the 1 Day card.
  const [isCustom, setIsCustom] = useState(
    () => !PAIRING_WAIT_PRESETS.some(({ hours }) => hours === value),
  );

  const selectCustom = () => {
    if (isCustom) return;
    setIsCustom(true);
    // A preset's hours are a starting point; after No Limit the field starts empty.
    if (value === null) onChange(Number.NaN);
  };

  return (
    <FieldSet data-invalid={Boolean(error)} className="gap-1.5">
      <FieldLegend variant="label" className="mb-0 flex items-center gap-1.5 text-xs font-medium">
        <HugeiconsIcon
          icon={Clock01Icon}
          className="size-3.5 text-muted-foreground"
          aria-hidden="true"
        />
        Pairing Wait
      </FieldLegend>
      {error ? (
        // -mt-1 is the margin FieldDescription has in this place
        <FieldError id={hintId} className="-mt-1 mb-1" errors={[error]} />
      ) : (
        <FieldDescription id={hintId} className="mb-1">
          Older unpaired readings start a new visit.
        </FieldDescription>
      )}
      <RadioGroup
        name={`${name}_option`}
        onBlur={onBlur}
        value={isCustom ? "custom" : String(value)}
        onValueChange={(next) => {
          if (next === "custom") {
            selectCustom();
            return;
          }
          setIsCustom(false);
          onChange(next === "null" ? null : Number(next));
        }}
        disabled={readOnly}
        aria-describedby={hintId}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        {PAIRING_WAIT_PRESETS.map(({ hours, label }) => {
          const isSelected = !isCustom && value === hours;
          const optionId = `${groupId}-${hours}`;
          return (
            <FieldLabel
              key={label}
              htmlFor={optionId}
              className={cn(
                optionCardClass(isSelected, readOnly),
                "flex h-11 w-full items-center gap-3 px-3 text-xs",
              )}
            >
              <RadioGroupItem id={optionId} value={String(hours)} className="shrink-0" />
              <span className={isSelected ? "font-semibold text-primary" : "text-foreground"}>
                {label}
              </span>
            </FieldLabel>
          );
        })}
        <div className={cn(optionCardClass(isCustom, readOnly), "flex h-11 items-center pr-3")}>
          <FieldLabel
            htmlFor={customId}
            className="flex h-full flex-1 cursor-[inherit] items-center gap-3 pl-3 text-xs font-normal has-data-checked:bg-transparent dark:has-data-checked:bg-transparent"
          >
            <RadioGroupItem id={customId} value="custom" className="shrink-0" />
            <span className={isCustom ? "font-semibold text-primary" : "text-foreground"}>
              Custom
            </span>
          </FieldLabel>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <NumberInput
              ref={ref}
              value={isCustom && value !== null ? value : Number.NaN}
              onChange={onChange}
              onBlur={onBlur}
              // Clicking into the field chooses Custom. Tab skips it until then.
              onFocus={selectCustom}
              tabIndex={isCustom ? undefined : -1}
              // The group would take these keys to move between its options.
              onKeyDown={(event) => {
                if (/^(Arrow|Home|End)/.test(event.key)) event.stopPropagation();
              }}
              inputMode="numeric"
              min="1"
              max="168"
              step="1"
              disabled={readOnly}
              autoComplete="off"
              aria-label="Custom pairing wait in hours"
              aria-describedby={hintId}
              aria-invalid={Boolean(error)}
              className="w-16 text-xs tabular-nums"
            />
            hours
          </div>
        </div>
      </RadioGroup>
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
          label="Notifications Email"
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

      <PairingWaitField control={control} readOnly={readOnly} />

      <ReceiptImagesPerRowField control={control} readOnly={readOnly} />
    </div>
  );
}
