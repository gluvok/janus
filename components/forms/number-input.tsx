import type * as React from "react";
import { Input } from "@/components/ui/input";

export type NumberInputProps = Omit<
  React.ComponentProps<typeof Input>,
  "type" | "value" | "onChange"
> & {
  /** NaN while the field is empty, which the schemas report as missing. */
  value: number;
  onChange: (value: number) => void;
};

export function NumberInput({ value, onChange, ref, ...props }: NumberInputProps) {
  const mergedRef = (node: HTMLInputElement | null) => {
    // Non-passive listener blocks wheel stepping without dropping keyboard focus.
    const onWheel = (event: WheelEvent) => {
      if (document.activeElement === node) event.preventDefault();
    };
    node?.addEventListener("wheel", onWheel, { passive: false });
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
    return () => node?.removeEventListener("wheel", onWheel);
  };

  return (
    <Input
      {...props}
      ref={mergedRef}
      type="number"
      value={Number.isNaN(value) ? "" : value}
      onChange={(event) => onChange(event.target.valueAsNumber)}
    />
  );
}
