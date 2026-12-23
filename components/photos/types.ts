import { DIRECTION_META } from "@/lib/record-types";
import type { Direction } from "@/lib/schemas/weighments/sides";

/** A photo, tagged with the reading it came from when the record has two. */
export interface PhotoItem {
  url: string;
  direction?: Direction;
}

/** A weighment's in photos, then its out photos. */
export function weighmentPhotos(weighment: { in_images: string[]; out_images: string[] }) {
  return [
    ...weighment.in_images.map((url): PhotoItem => ({ url, direction: "in" })),
    ...weighment.out_images.map((url): PhotoItem => ({ url, direction: "out" })),
  ];
}

/** "In photo 1", or "Photo 1" for a record with one reading. */
export function photoLabel({ direction }: PhotoItem, index: number): string {
  return `${direction ? `${DIRECTION_META[direction].label} photo` : "Photo"} ${index + 1}`;
}

/** What the photos dialog shows for one entry or weighment. */
export interface PhotosPayload {
  recordId: number;
  vehicleNumber: string;
  inCenter: { id: number; name: string };
  outCenter: { id: number; name: string } | null;
  images: PhotoItem[];
}
