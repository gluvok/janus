import type { Control } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { FormField } from "@/components/forms";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Calendar01Icon,
  Clock01Icon,
  Image01Icon,
  ImagesIcon,
  Layout2ColumnIcon,
  TextFontIcon,
} from "@hugeicons/core-free-icons";
import { cn } from "cn";
import { formatDateTime } from "@/lib/utils";
import { type Factory, type FactoryFormInput } from "@/schemas/factory";

const RECEIPT_IMAGE_OPTIONS = [
  {
    value: 1,
    label: "1 per row",
    description: "2x1 vertical photo grid",
    icon: Image01Icon,
  },
  {
    value: 2,
    label: "2 per row (Default)",
    description: "2-column photo grid (up to 3 rows)",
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
      <FormField
        control={control}
        name="name"
        label="Factory Name"
        icon={TextFontIcon}
        description="Primary processing facility title."
      >
        {(field) => (
          <Input
            {...field}
            placeholder="Enter factory name..."
            disabled={readOnly}
            className="h-8 w-full text-xs"
          />
        )}
      </FormField>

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
            ref={ref}
            onBlur={onBlur}
            value={String(value)}
            onValueChange={(next) => {
              if (!readOnly && next) onChange(Number(next));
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
                    "flex items-start gap-3 rounded-lg border p-3 transition-[color,background-color,border-color,box-shadow]",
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
          <div className="flex size-7 items-center justify-center rounded-md bg-primary/10 border border-primary/20 text-primary">
            <HugeiconsIcon icon={Calendar01Icon} className="size-3.5" />
          </div>
          <div className="flex flex-col">
            <span className="text-2xs text-muted-foreground">Created On</span>
            <span className="font-medium text-foreground">
              {formatDateTime(factory.created_at)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="flex size-7 items-center justify-center rounded-md bg-primary/10 border border-primary/20 text-primary">
            <HugeiconsIcon icon={Clock01Icon} className="size-3.5" />
          </div>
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
