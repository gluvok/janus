import type { Weighment } from "@/app/weighments/types";
import type { AutomaticEntry, ManualEntry } from "@/app/entries/types";

export type WeighmentReceiptData = Weighment;

export type EntryReceiptData = AutomaticEntry | ManualEntry;
