import { cn } from "cn";
import { photoUrl } from "@/lib/photos";
import { usePhotoZoom } from "./photo-zoom";

interface DetailPhoto {
  key: string;
  direction?: "in" | "out";
}

/** Thumbnails that open the enlarged photo on click; tagged In/Out when relevant. */
export function PhotoStrip({ photos }: { photos: DetailPhoto[] }) {
  const zoom = usePhotoZoom(photos);

  if (photos.length === 0) {
    return <p className="text-2xs text-muted-foreground">No photos were captured.</p>;
  }

  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {photos.map((photo, idx) => (
        <li key={`${photo.key}-${idx}`}>
          <button
            type="button"
            onClick={() => zoom.open(idx)}
            className="group relative block aspect-video w-full cursor-zoom-in overflow-hidden rounded-md border border-border/75 bg-muted/30 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <img
              src={photoUrl(photo.key)}
              alt={`${photo.direction ? `${photo.direction === "in" ? "In" : "Out"} photo` : "Photo"} ${idx + 1}`}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-105 group-focus-visible:scale-105 motion-reduce:transition-none"
            />
            {photo.direction && (
              <span
                className={cn(
                  "absolute bottom-1 left-1 rounded px-1 text-[10px] font-medium",
                  photo.direction === "in"
                    ? "bg-primary text-primary-foreground"
                    : "bg-terracotta text-white",
                )}
              >
                {photo.direction === "in" ? "In" : "Out"}
              </span>
            )}
          </button>
        </li>
      ))}
      {zoom.dialog}
    </ul>
  );
}
