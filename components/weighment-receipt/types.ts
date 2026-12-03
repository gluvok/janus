import type { Weighment } from "@/lib/schemas/weighments";
import type { AutomaticEntry, ManualEntry } from "@/lib/schemas/entries";

export type WeighmentReceiptData = Weighment;

export type EntryReceiptData = AutomaticEntry | ManualEntry;
