"use client";

import * as React from "react";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";

/**
 * Click-to-zoom for photos: call `open(url)` from a photo's click handler and render `dialog`
 * once beside the photos. The photo fills the screen so a number plate can be read.
 */
export function usePhotoZoom() {
  // The last photo stays set while the dialog closes, so it fades out with the image.
  const [url, setUrl] = React.useState<string | null>(null);
  const [isOpen, setIsOpen] = React.useState(false);

  const open = (photoUrl: string) => {
    setUrl(photoUrl);
    setIsOpen(true);
  };

  const dialog = (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent
        showCloseButton={false}
        className="h-dvh max-h-none max-w-none rounded-none bg-black/80 ring-0 sm:max-w-none"
      >
        <DialogTitle className="sr-only">Enlarged photo</DialogTitle>
        {url && (
          <DialogClose
            render={
              <button type="button" className="size-full min-h-0 cursor-zoom-out outline-none" />
            }
          >
            <img src={url} alt="Enlarged photo" className="size-full object-contain" />
          </DialogClose>
        )}
      </DialogContent>
    </Dialog>
  );

  return { open, dialog };
}
