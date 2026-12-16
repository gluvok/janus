// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { AddManualWeighmentDialog } from "@/components/weighments/add-manual-weighment-dialog";
import { PostFormError } from "@/lib/form-data";
import { createQueryClient } from "@/lib/query-client";
import { Toaster } from "@/components/ui/toast";
import { STALE_RECORD_MESSAGE } from "@/server/http/errors";

const { postFormMock } = vi.hoisted(() => ({ postFormMock: vi.fn() }));

// toFormData and PostFormError stay real; only the network call is stood in for.
vi.mock(import("@/lib/form-data"), async (importOriginal) => ({
  ...(await importOriginal()),
  postForm: postFormMock,
}));
// jsdom has no canvas, object URLs or layout, so compression and the carousel are stood in for.
vi.mock(import("@/lib/compress-image"), () => ({
  compressImage: vi.fn(async (file: File) => file),
}));
vi.mock("@/components/ui/carousel", () => {
  const Passthrough = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
  return { Carousel: Passthrough, CarouselContent: Passthrough, CarouselItem: Passthrough };
});
// The combobox popup needs a real layout engine; a select keeps the choice of center testable.
vi.mock("@/components/forms/center-combobox", () => ({
  CenterCombobox: ({
    id,
    options,
    value,
    onChange,
  }: {
    id: string;
    options: { value: string; label: string }[];
    value: number;
    onChange: (id: number) => void;
  }) => (
    <select id={id} value={value} onChange={(e) => onChange(Number(e.target.value))}>
      <option value={0}>none</option>
      {options
        .filter((o) => o.value !== "all")
        .map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
    </select>
  ),
}));
let objectUrls = 0;
URL.createObjectURL = () => `blob:photo-${objectUrls++}`;
URL.revokeObjectURL = () => {};

const CENTERS = [
  { label: "All Centers", value: "all" },
  { label: "North gate", value: "3" },
  { label: "South gate", value: "4" },
];

let client: QueryClient;
const onOpenChange = vi.fn();
const onSuccess = vi.fn();

beforeEach(() => {
  postFormMock.mockReset();
  onOpenChange.mockReset();
  onSuccess.mockReset();
  client = createQueryClient();
});
afterEach(cleanup);

function renderDialog() {
  render(
    <QueryClientProvider client={client}>
      <Toaster>
        <AddManualWeighmentDialog
          open
          onOpenChange={onOpenChange}
          centerOptions={CENTERS}
          onSuccess={onSuccess}
        />
      </Toaster>
    </QueryClientProvider>,
  );
}

const setValue = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } });

async function addPhoto(inputId: string, file: File) {
  await act(async () => {
    fireEvent.change(document.getElementById(inputId) as HTMLInputElement, {
      target: { files: [file] },
    });
  });
  await waitFor(() =>
    expect(screen.getAllByRole("button", { name: "Remove photo 1" }).length).toBeGreaterThan(0),
  );
}

async function fillAndSubmit() {
  const [inCenter, outCenter] = screen.getAllByRole("combobox");
  const [inWeight, outWeight] = screen.getAllByPlaceholderText("kg");
  setValue(screen.getByPlaceholderText("e.g. MH12AB1234"), "MH12AB1234");
  setValue(inCenter!, "3");
  setValue(outCenter!, "4");
  setValue(inWeight!, "9000");
  setValue(outWeight!, "4000");
  await addPhoto("manual-in-images", new File(["in"], "in.png", { type: "image/png" }));
  await addPhoto("manual-out-images", new File(["out"], "out.png", { type: "image/png" }));
  fireEvent.click(screen.getByRole("button", { name: /Add Weighment/ }));
}

test("posts both readings with their photos as form data to the manual route", async () => {
  postFormMock.mockResolvedValue({ data: { weighment_id: 7 } });
  renderDialog();

  await fillAndSubmit();

  await waitFor(() => expect(postFormMock).toHaveBeenCalledTimes(1));
  const [path, body] = postFormMock.mock.calls[0] as [string, FormData];
  expect(path).toBe("/api/weighments/manual");
  expect(body.get("vehicle_number")).toBe("MH12AB1234");
  expect(body.get("in_center_id")).toBe("3");
  expect(body.get("out_center_id")).toBe("4");
  expect(body.get("in_weight")).toBe("9000");
  expect(body.get("out_weight")).toBe("4000");
  expect(body.getAll("in_images").map((file) => (file as File).name)).toEqual(["in.png"]);
  expect(body.getAll("out_images").map((file) => (file as File).name)).toEqual(["out.png"]);
  await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

test("shows the server's 409 text and keeps the dialog open", async () => {
  postFormMock.mockRejectedValue(new PostFormError(409, { error: STALE_RECORD_MESSAGE }));
  renderDialog();

  await fillAndSubmit();

  expect((await screen.findAllByText(STALE_RECORD_MESSAGE)).length).toBeGreaterThan(0);
  expect(onSuccess).not.toHaveBeenCalled();
  expect(onOpenChange).not.toHaveBeenCalled();
});

test("does not post while the form is missing its required values", async () => {
  renderDialog();

  // Save stays off until something changes, so type the plate and leave the rest empty.
  setValue(screen.getByPlaceholderText("e.g. MH12AB1234"), "MH12AB1234");
  fireEvent.click(screen.getByRole("button", { name: /Add Weighment/ }));

  expect((await screen.findAllByText("Select the in center.")).length).toBeGreaterThan(0);
  expect(postFormMock).not.toHaveBeenCalled();
});
