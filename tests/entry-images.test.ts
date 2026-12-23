import { beforeEach, expect, test, vi } from "vitest";
import { DeleteObjectsCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { ServiceError } from "@/lib/api/errors";
import { removeEntryImages, uploadEntryImages, withUploadedImages } from "@/lib/api/entry-images";

const send = vi.hoisted(() => vi.fn());

// The route helpers this module shares import the Supabase client; nothing here uses it.
vi.mock("@/lib/supabase", () => ({ supabase: {} }));
vi.mock("@/lib/api/r2", () => ({
  r2: { send },
  R2_BUCKET: "mesto-photos",
  R2_PUBLIC_URL: "https://photos.example.com",
}));

const PUBLIC_URL = "https://photos.example.com";

const jpeg = (name = "a.jpg") =>
  new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])], name, {
    type: "image/jpeg",
  });
const png = () =>
  new File(
    [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])],
    "b.png",
    {
      type: "image/png",
    },
  );

beforeEach(() => {
  send.mockReset();
  send.mockResolvedValue({});
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

test("uploads each photo to the factory's folder in R2 and returns its public URL", async () => {
  const urls = await uploadEntryImages(7, [jpeg(), png()]);

  expect(urls).toHaveLength(2);
  expect(urls[0]).toMatch(new RegExp(`^${PUBLIC_URL}/7/[0-9a-f-]{36}\\.jpg$`));
  expect(urls[1]).toMatch(new RegExp(`^${PUBLIC_URL}/7/[0-9a-f-]{36}\\.png$`));

  const puts = send.mock.calls.map(([command]) => command as PutObjectCommand);
  expect(puts.every((c) => c instanceof PutObjectCommand)).toBe(true);
  expect(puts[0].input).toMatchObject({ Bucket: "mesto-photos", ContentType: "image/jpeg" });
  expect(`${PUBLIC_URL}/${puts[0].input.Key}`).toBe(urls[0]);
  expect(puts[1].input.ContentType).toBe("image/png");
});

test("a failed upload removes the photos already uploaded and reports a server error", async () => {
  send.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("R2 down"));

  await expect(uploadEntryImages(7, [jpeg(), jpeg("c.jpg")])).rejects.toMatchObject({
    name: "ServiceError",
    statusCode: 500,
  });

  const [first, , cleanup] = send.mock.calls.map(([command]) => command);
  expect(cleanup).toBeInstanceOf(DeleteObjectsCommand);
  expect((cleanup as DeleteObjectsCommand).input.Delete?.Objects).toEqual([
    { Key: (first as PutObjectCommand).input.Key },
  ]);
});

test("a photo whose content doesn't match its type is rejected before any upload", async () => {
  const fake = new File([new Uint8Array(12)], "x.jpg", { type: "image/jpeg" });

  await expect(uploadEntryImages(7, [fake])).rejects.toMatchObject({ statusCode: 400 });
  expect(send).not.toHaveBeenCalled();
});

test("cleanup deletes R2 keys and ignores URLs from elsewhere", async () => {
  await removeEntryImages([
    `${PUBLIC_URL}/7/one.jpg`,
    "https://old.supabase.co/storage/v1/object/public/mesto/7/two.jpg",
  ]);

  expect(send).toHaveBeenCalledTimes(1);
  const command = send.mock.calls[0][0] as DeleteObjectsCommand;
  expect(command.input).toMatchObject({
    Bucket: "mesto-photos",
    Delete: { Objects: [{ Key: "7/one.jpg" }] },
  });
});

test("cleanup with nothing from R2 sends no request, and a failed cleanup doesn't throw", async () => {
  await removeEntryImages(["https://old.supabase.co/x.jpg"]);
  expect(send).not.toHaveBeenCalled();

  send.mockRejectedValueOnce(new Error("R2 down"));
  await expect(removeEntryImages([`${PUBLIC_URL}/7/one.jpg`])).resolves.toBeUndefined();
});

test("a failed database write removes every photo uploaded for it, in every group", async () => {
  await expect(
    withUploadedImages(7, [[jpeg()], [png()]], async (urls) => {
      expect(urls).toHaveLength(2);
      throw new Error("insert failed");
    }),
  ).rejects.toThrow("insert failed");

  const deletes = send.mock.calls
    .map(([command]) => command)
    .filter((command) => command instanceof DeleteObjectsCommand);
  expect(deletes).toHaveLength(1);
  expect(deletes[0]?.input.Delete?.Objects).toHaveLength(2);
});

test("photos are kept when the database's answer is lost, as the entry may be saved", async () => {
  await expect(
    withUploadedImages(7, [[jpeg()]], async () => {
      throw new ServiceError("x", 500, { cause: { message: "fetch failed", code: "" } });
    }),
  ).rejects.toThrow("x");
  expect(send.mock.calls.some(([command]) => command instanceof DeleteObjectsCommand)).toBe(false);
});

test("a successful write keeps its photos and returns what the write returned", async () => {
  const result = await withUploadedImages(7, [[jpeg()]], async ([urls]) => urls.length);
  expect(result).toBe(1);
  expect(send.mock.calls.some(([command]) => command instanceof DeleteObjectsCommand)).toBe(false);
});
