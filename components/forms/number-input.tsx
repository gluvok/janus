"use client";

import { useEffect, useRef, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";

export type NumberInputProps = Omit<ComponentProps<typeof Input>, "type" | "value" | "onChange"> & {
  /** NaN while the field is empty, which the schemas report as missing. */
  value: number;
  onChange: (value: number) => void;
};

export function NumberInput({ value, onChange, ref, ...props }: NumberInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const forwardedRef = useRef(ref);

  useEffect(() => {
    forwardedRef.current = ref;
  }, [ref]);

  useEffect(() => {
    const node = inputRef.current;
    if (!node) return;
    // Non-passive listener blocks wheel stepping without dropping keyboard focus.
    const onWheel = (event: WheelEvent) => {
      if (document.activeElement === node) event.preventDefault();
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

  const setRef = (node: HTMLInputElement | null) => {
    inputRef.current = node;
    const target = forwardedRef.current;
    if (typeof target === "function") return target(node);
    if (target) target.current = node;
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
