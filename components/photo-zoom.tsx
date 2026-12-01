"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

const OPEN_DELAY_MS = 150;

/**
 * Hover zoom for photos: `bind(url)` goes on each photo, `overlay` is rendered once beside them.
 * Hovering with a mouse fades in the photo at full-screen size so a number plate can be read.
 */
export function usePhotoZoom() {
  // The last photo stays mounted while the overlay fades out.
  const [url, setUrl] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(false);
  const timer = React.useRef<number | undefined>(undefined);

  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  const close = () => {
    window.clearTimeout(timer.current);
    setOpen(false);
  };

  const bind = (photoUrl: string) => ({
    onPointerEnter: (event: React.PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        setUrl(photoUrl);
        setOpen(true);
      }, OPEN_DELAY_MS);
    },
    onPointerLeave: close,
    onPointerDown: close,
  });

  // Portalled to the body because dialogs are transformed, which would trap a fixed child.
  const overlay =
    url === null
      ? null
      : createPortal(
          <div
            aria-hidden
            className={cn(
              "pointer-events-none fixed inset-0 z-60 bg-black/70 p-6 transition-opacity duration-200 ease-out motion-reduce:transition-none starting:opacity-0",
              open ? "opacity-100" : "opacity-0",
            )}
          >
            <img
              src={url}
              alt=""
              className={cn(
                "h-full w-full object-contain transition-transform duration-200 ease-out motion-reduce:transition-none starting:scale-95",
                open ? "scale-100" : "scale-95",
              )}
            />
          </div>,
          document.body,
        );

  return { bind, overlay };
}
