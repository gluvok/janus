// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { downloadApiKeys } from "@/components/onboarding/download-api-keys";
import type { CreatedFactory } from "@/schemas/onboarding";

const CREATED: CreatedFactory = {
  factory: { id: 7, name: 'Acme "Sugar"' },
  admin: { username: "acme_sugar_admin", password: "Pw-123,456" },
  centers: [
    { name: 'Center 1 of Acme "Sugar"', api_key: "key-one" },
    { name: 'Center 2 of Acme "Sugar"', api_key: "key-two" },
  ],
};

let blobs: Blob[];
let clicked: HTMLAnchorElement[];

beforeEach(() => {
  vi.useFakeTimers();
  blobs = [];
  clicked = [];
  URL.createObjectURL = vi.fn((blob: Blob) => {
    blobs.push(blob);
    return "blob:keys";
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked.push(this);
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("writes one quoted CSV row per secret, with quotes doubled", async () => {
  downloadApiKeys(CREATED);

  expect(blobs).toHaveLength(1);
  expect(blobs[0]?.type).toBe("text/csv");
  expect(await blobs[0]?.text()).toBe(
    [
      '"name","value"',
      '"Factory","Acme ""Sugar"""',
      '"Admin username","acme_sugar_admin"',
      '"Admin password","Pw-123,456"',
      '"Center 1 of Acme ""Sugar""","key-one"',
      '"Center 2 of Acme ""Sugar""","key-two"',
    ].join("\n"),
  );
});

test("clicks one link named after the factory slug and revokes the URL after the click", () => {
  downloadApiKeys(CREATED);

  expect(clicked).toHaveLength(1);
  expect(clicked[0]?.href).toBe("blob:keys");
  expect(clicked[0]?.download).toBe("acme_sugar_api_keys.csv");
  expect(URL.revokeObjectURL).not.toHaveBeenCalled();

  vi.runAllTimers();

  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:keys");
});
