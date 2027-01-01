import { isRetiredRecordType } from "@/lib/schemas/weighments";

/** Why the slip of the record titled `title` can’t be downloaded, or undefined when it can be. */
export const slipUnavailableReason = (title: string, type: string) =>
  isRetiredRecordType(type)
    ? `${title} is void or split, so its slip can’t be downloaded.`
    : undefined;
