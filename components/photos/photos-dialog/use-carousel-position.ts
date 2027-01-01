import * as React from "react";
import type { CarouselApi } from "@/components/ui/carousel";

/** The carousel's current slide (from 1), kept in step with the carousel. */
export function useCarouselPosition(api: CarouselApi | undefined) {
  const subscribe = (onChange: () => void) => {
    if (!api) return () => {};
    api.on("select", onChange).on("reInit", onChange);
    return () => {
      api.off("select", onChange).off("reInit", onChange);
    };
  };
  return React.useSyncExternalStore(
    subscribe,
    () => (api ? api.selectedScrollSnap() + 1 : 1),
    () => 1,
  );
}
