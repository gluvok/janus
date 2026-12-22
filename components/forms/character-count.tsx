"use client";

import type * as React from "react";
import { useWatch, type Control, type FieldPath, type FieldValues } from "react-hook-form";

/**
 * A text field's hint with a "12/500" counter after it, counting characters as the schemas do.
 * Subscribes on its own so typing re-renders only this.
 */
export function DescriptionWithCount<T extends FieldValues>({
  hint,
  control,
  name,
  max,
}: {
  hint: React.ReactNode;
  control?: Control<T>;
  name: FieldPath<T>;
  max: number;
}) {
  const value: unknown = useWatch({ control, name });
  return (
    <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
      <span>{hint}</span>
      <span className="font-mono tabular-nums">
        {typeof value === "string" ? Array.from(value).length : 0}/{max}
      </span>
    </span>
  );
}
