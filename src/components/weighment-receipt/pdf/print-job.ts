import { fetch } from "void/client";

import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/utils";
import { factoryStore } from "@/stores/use-factory-store";
import type { Factory } from "@/schemas/factory";

export interface ReceiptRecordIdentity {
  id: number;
  vehicle_number: string;
}

export function getFactoryOrThrow(): Factory {
  const factory = factoryStore.getState().factory;
  if (!factory) {
    throw new Error("Factory configuration not found. Please log in again.");
  }
  return factory;
}

export function parsePrintableRecord<T extends { type: string }>(
  rawRecord: unknown,
  parseRecord: (raw: unknown) => T,
  entityLabel: string,
  id: number,
): T {
  const verified = parseRecord(rawRecord);
  if (verified.type === "void") {
    throw new Error(`Cannot print receipt for voided ${entityLabel.toLowerCase()} #${id}.`);
  }
  return verified;
}

/** The list routes a receipt reads its records from. */
export type ReceiptRecordsEndpoint =
  | "/api/weighments/automatic"
  | "/api/weighments/manual"
  | "/api/entries/automatic"
  | "/api/entries/manual";

// The list engine reads at most 100 rows a page and takes at most 100 ids in one filter.
const MAX_IDS_PER_READ = 100;

/** The records for the ids, mapped by id: one list read per 100 ids. */
export async function fetchRecordsById(
  endpoint: ReceiptRecordsEndpoint,
  ids: number[],
): Promise<Map<number, unknown>> {
  const chunks: number[][] = [];
  for (let start = 0; start < ids.length; start += MAX_IDS_PER_READ) {
    chunks.push(ids.slice(start, start + MAX_IDS_PER_READ));
  }
  const pages = await Promise.all(
    chunks.map((chunk) =>
      // Reads are rate limited, so a failure is not retried here.
      fetch(endpoint, {
        query: { id: chunk.join(","), pageSize: String(chunk.length) },
        retry: 0,
      }),
    ),
  );
  return new Map<number, unknown>(pages.flatMap(({ data }) => data.map((item) => [item.id, item])));
}

export async function runPdfPrintJob({
  preparingDescription,
  readyDescription,
  errorFallback,
  render,
}: {
  preparingDescription: string;
  readyDescription: string;
  errorFallback: string;
  render: () => Promise<void>;
}): Promise<void> {
  toast.add({
    type: "info",
    title: "Preparing Receipt for Print",
    description: preparingDescription,
  });

  try {
    await render();
    toast.add({
      type: "success",
      title: "Print Dialog Opened",
      description: readyDescription,
    });
  } catch (err) {
    toast.add({
      type: "error",
      title: "Print Failed",
      description: getErrorMessage(err, errorFallback),
    });
  }
}
