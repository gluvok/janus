"use client";

import { Controller, type Control, type FieldPathByValue, type FieldValues } from "react-hook-form";
import { FormField } from "@/components/forms";
import { CenterCombobox } from "@/components/forms/center-combobox";
import { ImageUploadField } from "@/components/forms/image-upload/image-upload-field";
import { imagesErrorMessage } from "@/components/forms/image-upload/upload-utils";
import { WeightInput } from "@/components/forms/weight-input";

/** Center, weight and photos for one manual reading, as an entry or either half of a weighment. */
export function ReadingFields<T extends FieldValues>({
  control,
  names,
  imagesId,
  disabled,
  onCompressingChange,
}: {
  control: Control<T>;
  names: {
    center: FieldPathByValue<T, number>;
    weight: FieldPathByValue<T, number>;
    images: FieldPathByValue<T, File[]>;
  };
  imagesId: string;
  disabled: boolean;
  onCompressingChange: (isCompressing: boolean) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        <FormField
          control={control}
          name={names.center}
          label="Center"
          className="col-span-2 min-w-0"
        >
          {(field) => <CenterCombobox {...field} disabled={disabled} />}
        </FormField>
        <FormField control={control} name={names.weight} label="Weight (kg)" className="min-w-0">
          {(field) => <WeightInput {...field} disabled={disabled} />}
        </FormField>
      </div>
      <Controller
        control={control}
        name={names.images}
        render={({ field, fieldState }) => (
          <ImageUploadField
            id={imagesId}
            label="Photos"
            value={field.value}
            onChange={field.onChange}
            error={imagesErrorMessage(fieldState.error)}
            disabled={disabled}
            onCompressingChange={onCompressingChange}
          />
        )}
      />
    </>
  );
}
