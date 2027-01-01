"use client";

import {
  SingleSelectCombobox,
  type SingleSelectFieldProps,
} from "@/components/forms/single-select-combobox";
import { countOf } from "@/lib/count-of";
import { useAdminFactories } from "./use-admin-factories";

/** Single-select factory picker, like the record forms' center picker, with center counts. */
export function FactoryCombobox({
  password,
  ...props
}: SingleSelectFieldProps & { password: string }) {
  const factories = useAdminFactories(password);
  return (
    <SingleSelectCombobox
      {...props}
      items={factories.data ?? []}
      noun={{ one: "factory", many: "factories" }}
      status={factories.isPending ? "loading" : factories.isError ? "error" : "ready"}
      onRetry={() => void factories.refetch()}
      renderHint={(factory) => countOf(factory.center_count, "center")}
    />
  );
}
