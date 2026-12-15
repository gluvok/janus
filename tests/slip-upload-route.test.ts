import { beforeEach, expect, test, vi } from "vitest";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { r2 } from "@/lib/api/r2";
import { AuthError, getAuthSession } from "@/lib/auth";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: {} }));
vi.mock("@/lib/api/r2", () => ({
  r2: { send: vi.fn() },
  R2_BUCKET: "mesto-photos",
  R2_PUBLIC_URL: "https://photos.example.com",
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  getAuthSession: vi.fn(),
}));

const { POST } = await import("../app/api/slips/upload/route.ts");

const send = vi.mocked(r2.send) as unknown as ReturnType<typeof vi.fn>;
let userId = 0;

beforeEach(() => {
  send.mockResolvedValue({});
  // A fresh user for each test, so the per-user limiter never trips across tests.
  vi.mocked(getAuthSession).mockResolvedValue({
    user: { id: `user-${++userId}` },
    factory: { id: 7 },
  } as never);
});

const NAME = "weighment-412-OD02AB1234-2026-12-15T10-48.pdf";
const pdf = (text = "%PDF-1.4 slip") => new File([text], "slip.pdf", { type: "application/pdf" });

const post = (fields: Record<string, string | File>, origin = "http://mesto.example") => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  return POST(
    new Request("http://mesto.example/api/slips/upload", {
      method: "POST",
      headers: { host: "mesto.example", origin },
      body: form,
    }),
  );
};

test("stores the PDF in the factory's folder and gives the address it is served at", async () => {
  const response = await post({ name: NAME, file: pdf() });
  expect(response.status).toBe(200);
  const { data } = await response.json();

  // The file name is the address's last segment, so the PDF viewer's Download suggests it.
  expect(data.url).toMatch(
    new RegExp(`^https://photos\\.example\\.com/slips/7/[0-9a-f-]{36}/${NAME}$`),
  );
  const command = send.mock.calls[0][0] as PutObjectCommand;
  expect(command).toBeInstanceOf(PutObjectCommand);
  expect(command.input).toMatchObject({
    Bucket: "mesto-photos",
    Key: data.url.replace("https://photos.example.com/", ""),
    ContentType: "application/pdf",
  });
  expect(Buffer.from(command.input.Body as Buffer).toString()).toBe("%PDF-1.4 slip");
});

test("two uploads of the same name never share an address", async () => {
  const first = (await (await post({ name: NAME, file: pdf() })).json()).data.url;
  const second = (await (await post({ name: NAME, file: pdf() })).json()).data.url;
  expect(first).not.toBe(second);
});

test.each([
  ["a path in the name", { name: "../../etc/passwd.pdf", file: pdf() }],
  ["a name that isn't a .pdf", { name: "slip.html", file: pdf() }],
  ["a space in the name", { name: "a b.pdf", file: pdf() }],
  ["no name", { file: pdf() }],
  ["no file", { name: NAME }],
  ["an empty file", { name: NAME, file: pdf("") }],
  ["a file that isn't a PDF", { name: NAME, file: pdf("<html>") }],
])("%s is a 400 and stores nothing", async (_, fields) => {
  const response = await post(fields as Record<string, string | File>);
  expect(response.status).toBe(400);
  expect(send).not.toHaveBeenCalled();
});

test("needs a session and this site's own origin", async () => {
  expect((await post({ name: NAME, file: pdf() }, "https://evil.example")).status).toBe(403);
  vi.mocked(getAuthSession).mockRejectedValue(new AuthError("Unauthorized", 401));
  expect((await post({ name: NAME, file: pdf() })).status).toBe(401);
  expect(send).not.toHaveBeenCalled();
});
