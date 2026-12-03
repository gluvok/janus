import type { PhotosPayload } from "@/components/photos/types";
import type { RecordChange } from "@/lib/schemas/changelog";

/** What the entries and weighments tables have in common. */
export interface RecordBase {
  id: number;
  type: string;
  vehicle_number: string;
  changelogs: RecordChange[];
}

/** The `meta` the entries and weighments tables pass to their columns. */
export interface RecordTableMeta<TRecord> {
  onViewPhotos: (payload: PhotosPayload) => void;
  onDownloadPdf: (record: TRecord) => void;
  isDownloadingPdf: (id: number) => boolean;
  /** Both are unset when the role may never correct plates in this mode. */
  canCorrectPlate?: (record: TRecord) => boolean;
  onCorrectPlate?: (record: TRecord) => void;
  canVoid: boolean;
  onVoid: (record: TRecord) => void;
  onViewChangelog: (record: TRecord) => void;
}
