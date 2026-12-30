// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";

import { PostFormError, postForm, toFormData } from "@/lib/form-data";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("primitive fields become strings and null or undefined fields are left out", () => {
  const formData = toFormData({
    name: "Asha",
    weight: 1200,
    active: false,
    gone: null,
    none: undefined,
  });

  expect(Object.fromEntries(formData.entries())).toEqual({
    name: "Asha",
    weight: "1200",
    active: "false",
  });
});

test("a file field is sent as the file itself", () => {
  const file = new File(["abc"], "plate.jpg", { type: "image/jpeg" });

  const sent = toFormData({ photo: file }).get("photo");

  expect(sent).toBeInstanceOf(File);
  expect((sent as File).name).toBe("plate.jpg");
});

test("an array field is repeated, files kept as files and empty items skipped", () => {
  const a = new File(["a"], "a.jpg");
  const b = new File(["b"], "b.jpg");

  const formData = toFormData({ images: [a, null, b, undefined], ids: [1, "2"] });

  expect(formData.getAll("images").map((file) => (file as File).name)).toEqual(["a.jpg", "b.jpg"]);
  expect(formData.getAll("ids")).toEqual(["1", "2"]);
});

test("an empty array field adds nothing", () => {
  expect([...toFormData({ images: [] }).keys()]).toEqual([]);
});

const respond = (body: string, status: number) =>
  vi.fn().mockResolvedValue(new Response(body, { status }));

test("postForm posts the form and returns the parsed JSON body", async () => {
  const fetchMock = respond(JSON.stringify({ id: 9 }), 200);
  vi.stubGlobal("fetch", fetchMock);
  const body = new FormData();
  body.set("a", "1");

  const result = await postForm<{ id: number }>("/api/things", body);

  expect(result).toEqual({ id: 9 });
  expect(fetchMock).toHaveBeenCalledWith("/api/things", { method: "POST", body });
});

test("postForm resolves with undefined when the body is empty or not JSON", async () => {
  vi.stubGlobal("fetch", respond("", 200));
  expect(await postForm("/api/things", new FormData())).toBeUndefined();

  vi.stubGlobal("fetch", respond("<html>ok</html>", 200));
  expect(await postForm("/api/things", new FormData())).toBeUndefined();
});

test("a non-2xx answer throws a FetchError-shaped error with the status and body", async () => {
  vi.stubGlobal("fetch", respond(JSON.stringify({ error: "Plate already exists." }), 409));

  const error = await postForm("/api/things", new FormData()).catch((e: unknown) => e);

  expect(error).toBeInstanceOf(PostFormError);
  expect(error).toMatchObject({
    name: "FetchError",
    status: 409,
    data: { error: "Plate already exists." },
    message: "[POST] 409",
  });
});

test("a non-2xx answer with a non-JSON body still throws, with no data", async () => {
  vi.stubGlobal("fetch", respond("Bad gateway", 502));

  const error = await postForm("/api/things", new FormData()).catch((e: unknown) => e);

  expect(error).toMatchObject({ status: 502, data: undefined });
});
