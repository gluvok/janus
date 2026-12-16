import type { PhotosPayload } from "@/components/photos/types";
import type { OperationalMode } from "@/lib/rbac";
import type { RecordChange } from "@/schemas/changelog";
import type { WeighmentType } from "@/schemas/weighments";

export type RecordKind = "entry" | "weighment";

/** What the entries and weighments tables have in common. */
export interface RecordBase {
  id: number;
  type: string;
  vehicle_number: string;
  changelogs: RecordChange[];
  /** Automatic rows only: a plate_correction changelog exists for the record (amendment F6). */
  plate_edited?: boolean;
  /** Entries only: the weighment the entry is paired into. */
  weighment_id?: number | null;
  weighment_type?: WeighmentType | null;
}

/** The id the table of one kind and mode is registered under (`useDataTable({ tableId })`). */
export function recordTableId(kind: RecordKind, mode: OperationalMode) {
  return `${mode}_${kind === "entry" ? "entries" : "weighments"}` as const;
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
