import { http, UserFacingError } from "@/lib/http";
import type { OperationalMode } from "@/lib/rbac";
import { RECORD_KIND_META, recordLabel, type RecordKind } from "@/lib/record-kind";
import { isRetiredRecordType } from "@/lib/schemas/weighments";
import { fetchSession } from "@/stores/session";

export interface ReceiptRecordIdentity {
  id: number;
  vehicle_number: string;
}

export function parsePrintableRecord<T extends { type: string }>(
  rawRecord: unknown,
  parseRecord: (raw: unknown) => T,
  kind: RecordKind,
  id: number,
): T {
  const verified = parseRecord(rawRecord);
  if (isRetiredRecordType(verified.type)) {
    throw new UserFacingError(
      `Cannot download the slip for ${verified.type === "split" ? "split" : "voided"} ${RECORD_KIND_META[kind].label.toLowerCase()} #${id}.`,
    );
  }
  return verified;
}

async function fetchRecordsById(endpoint: string, ids: number[]): Promise<Map<number, unknown>> {
  const response = await http.get<{ data: { id: number }[] }>(endpoint, {
    params: { id: ids.join(","), page_size: ids.length },
  });
  return new Map(response.data.data.map((item) => [item.id, item]));
}

/**
 * Everything a slip is drawn from: the records as the server has them now, the signed-in user and
 * factory, and the PDF code. The PDF chunk is the heaviest part, so it downloads alongside the
 * fetches instead of after them.
 */
export async function loadPrintable<T extends { type: string }>(
  kind: RecordKind,
  mode: OperationalMode,
  records: ReceiptRecordIdentity[],
  parseRecord: (raw: unknown) => T,
) {
  const [byId, session, { generateReceiptPdf }] = await Promise.all([
    fetchRecordsById(
      `/api/${RECORD_KIND_META[kind].path}/${mode}`,
      records.map((r) => r.id),
    ),
    fetchSession(),
    import("./generate-pdf"),
  ]);
  const verified = records.map((record) => {
    const rawRecord = byId.get(record.id);
    if (!rawRecord) {
      throw new UserFacingError(`${recordLabel(kind, record.id)} could not be found.`);
    }
    return parsePrintableRecord(rawRecord, parseRecord, kind, record.id);
  });
  return { verified, ...session, generateReceiptPdf };
}
