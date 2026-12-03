import { http } from "@/lib/http";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/utils";
import { factoryStore } from "@/stores/use-factory-store";
import type { Factory } from "@/lib/schemas/factory";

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

export async function fetchRecordsById(
  endpoint: string,
  ids: number[],
): Promise<Map<number, unknown>> {
  const response = await http.get<{ data: { id: number }[] }>(endpoint, {
    params: { id: ids.join(","), pageSize: ids.length },
  });
  return new Map(response.data.data.map((item) => [item.id, item]));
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
