"use client";

import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";

export type NumberInputProps = Omit<ComponentProps<typeof Input>, "type" | "value" | "onChange"> & {
  /** NaN while the field is empty, which the schemas report as missing. */
  value: number;
  onChange: (value: number) => void;
};

export function NumberInput({ value, onChange, ref, ...props }: NumberInputProps) {
  const setRef = (node: HTMLInputElement | null) => {
    if (!node) return;
    // Non-passive listener blocks wheel stepping without dropping keyboard focus.
    const onWheel = (event: WheelEvent) => {
      if (document.activeElement === node) event.preventDefault();
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    const detach = typeof ref === "function" ? ref(node) : undefined;
    if (ref && typeof ref === "object") ref.current = node;

    return () => {
      node.removeEventListener("wheel", onWheel);
      if (detach) detach();
      else if (typeof ref === "function") ref(null);
      else if (ref) ref.current = null;
    };
  };

  return (
    <Input
      {...props}
      ref={setRef}
      type="number"
      value={Number.isNaN(value) ? "" : value}
      onChange={(event) => onChange(event.target.valueAsNumber)}
    />
  );
}
