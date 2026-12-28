"use client";

import { useEffect, useRef } from "react";
import type {
  FieldPathByValue,
  FieldValues,
  PathValue,
  UseFormGetValues,
  UseFormResetField,
} from "react-hook-form";
import { useCenterOptions } from "@/hooks/use-filter-options";

/** Pre-fills each center field silently when the factory has exactly one center. */
export function useAutoSelectSingleCenter<
  T extends FieldValues,
  K extends FieldPathByValue<T, number>,
>(names: readonly K[], getValues: UseFormGetValues<T>, resetField: UseFormResetField<T>) {
  const { centers, status } = useCenterOptions();
  const appliedRef = useRef(false);

  useEffect(() => {
    if (appliedRef.current || status !== "ready" || centers.length !== 1) return;
    appliedRef.current = true;
    const soleCenterId = centers[0].id as PathValue<T, K>;
    for (const name of names) {
      if (!getValues(name)) {
        resetField(name, { defaultValue: soleCenterId });
      }
    }
  }, [centers, getValues, names, resetField, status]);
}
