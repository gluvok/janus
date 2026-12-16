import type { Weighment } from "@/schemas/weighments";
import type { AutomaticEntry, ManualEntry } from "@/schemas/entries";

export type WeighmentReceiptData = Weighment;

export type EntryReceiptData = AutomaticEntry | ManualEntry;
