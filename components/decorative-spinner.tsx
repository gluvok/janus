import type { ComponentProps } from "react";
import { Spinner } from "@/components/ui/spinner";

/** A spinner beside text that already says what is loading, so screen readers skip it. */
export function DecorativeSpinner(props: ComponentProps<typeof Spinner>) {
  return <Spinner {...props} aria-hidden="true" role={undefined} aria-label={undefined} />;
}
