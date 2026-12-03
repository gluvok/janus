"use client";

import { useWatch, type Control, type FieldPath, type FieldValues } from "react-hook-form";

/**
 * "12/500" counter for a text field, counting characters as the schemas do. Subscribes on its
 * own so typing re-renders only this.
 */
export function CharacterCount<T extends FieldValues>({
  control,
  name,
  max,
}: {
  control?: Control<T>;
  name: FieldPath<T>;
  max: number;
}) {
  const value: unknown = useWatch({ control, name });
  return (
    <span className="font-mono tabular-nums">
      {typeof value === "string" ? Array.from(value).length : 0}/{max}
    </span>
  );
}
