export interface PhotoItem {
  /** Storage key, `<factoryId>/<file>`; turn it into a URL with `photoUrl`. */
  key: string;
  direction: "in" | "out";
}

/** What the photos dialog shows for one entry or weighment. */
export interface PhotosPayload {
  recordId: number;
  vehicleNumber: string;
  inCenter: { id: number; name: string };
  outCenter: { id: number; name: string } | null;
  images: PhotoItem[];
}
