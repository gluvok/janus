"use client";

import Lightbox from "yet-another-react-lightbox";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";

interface PhotoLightboxProps {
  open: boolean;
  onClose: () => void;
  index: number;
  onIndexChange: (index: number) => void;
  slides: { src: string; alt: string }[];
}

/** The enlarged-photo viewer. Loaded on demand by `usePhotoZoom`. */
export default function PhotoLightbox({
  open,
  onClose,
  index,
  onIndexChange,
  slides,
}: PhotoLightboxProps) {
  return (
    <Lightbox
      open={open}
      close={onClose}
      index={index}
      slides={slides}
      plugins={[Zoom]}
      // Photos are stored at 1600px at most, so allow enlarging past their own pixels.
      zoom={{ scrollToZoom: true, maxZoomPixelRatio: 4 }}
      carousel={{ finite: true }}
      controller={{ closeOnBackdropClick: true }}
      on={{ view: ({ index: viewed }) => onIndexChange(viewed) }}
    />
  );
}
