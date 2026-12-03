export interface PhotoItem {
  url: string;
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
