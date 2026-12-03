import * as React from "react";
import type { CarouselApi } from "@/components/ui/carousel";

/** The carousel's current slide (from 1) and its slide count, kept in step with the carousel. */
export function useCarouselPosition(api: CarouselApi | undefined) {
  const subscribe = (onChange: () => void) => {
    if (!api) return () => {};
    api.on("select", onChange).on("reInit", onChange);
    return () => {
      api.off("select", onChange).off("reInit", onChange);
    };
  };
  const current = React.useSyncExternalStore(
    subscribe,
    () => (api ? api.selectedScrollSnap() + 1 : 1),
    () => 1,
  );
  const count = React.useSyncExternalStore(
    subscribe,
    () => api?.scrollSnapList().length ?? 0,
    () => 0,
  );
  return { current, count };
}
