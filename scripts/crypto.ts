import crypto from "node:crypto";

export const sha256Hex = (value: string | Buffer) =>
  crypto.createHash("sha256").update(value).digest("hex");

/** UUIDv7 whose first 48 bits are `createdAt` in epoch ms, as janus's trigger expects */
export function uuidv7At(createdAt: string): string {
  const bytes = crypto.randomBytes(16);
  bytes.writeUIntBE(new Date(createdAt).getTime(), 0, 6);
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
