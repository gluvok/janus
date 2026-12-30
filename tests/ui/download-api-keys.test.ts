// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { downloadApiKeys } from "@/components/onboarding/download-api-keys";
import type { AddedCenters, CreatedFactory } from "@/schemas/onboarding";

const CREATED: CreatedFactory = {
  factory: { id: 7, name: 'Acme "Sugar"' },
  api_key: "factory-key-000",
  admin: { username: "acme_sugar_admin", password: "Pw-123,456" },
  centers: [
    { name: 'Center 1 of Acme "Sugar"', api_key: "key-one" },
    { name: 'Center 2 of Acme "Sugar"', api_key: "key-two" },
  ],
};

const ADDED: AddedCenters = {
  factory: { id: 7, name: 'Acme "Sugar"' },
  centers: [
    { name: 'Center 3 of Acme "Sugar"', api_key: "key-three" },
    { name: 'Center 4 of Acme "Sugar"', api_key: "key-four" },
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
      '"Factory API key","factory-key-000"',
      '"Admin username","acme_sugar_admin"',
      '"Admin password","Pw-123,456"',
      '"Center 1 of Acme ""Sugar""","key-one"',
      '"Center 2 of Acme ""Sugar""","key-two"',
    ].join("\n"),
  );
});

test("omits admin and factory key when downloading added centers, and names the range", async () => {
  downloadApiKeys(ADDED);

  expect(clicked).toHaveLength(1);
  expect(clicked[0]?.download).toBe("acme_sugar_2_new_centers_api_keys.csv");
  expect(await blobs[0]?.text()).toBe(
    [
      '"name","value"',
      '"Factory","Acme ""Sugar"""',
      '"Center 3 of Acme ""Sugar""","key-three"',
      '"Center 4 of Acme ""Sugar""","key-four"',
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
