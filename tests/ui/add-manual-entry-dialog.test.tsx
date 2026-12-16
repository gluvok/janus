// @vitest-environment jsdom
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AddManualEntryDialog } from "@/components/entries/add-manual-entry-dialog";
import { Toaster } from "@/components/ui/toast";
import { createQueryClient } from "@/lib/query-client";
import { queryKeys } from "@/lib/query-keys";

// jsdom has no canvas, object URLs or layout, so compression, the carousel and the combobox
// popup are stood in for; the form, its schema and the request are the real ones.
vi.mock(import("@/lib/compress-image"), () => ({
  compressImage: vi.fn(async (file: File) => file),
}));
vi.mock("@/components/ui/carousel", () => {
  const Passthrough = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
  return { Carousel: Passthrough, CarouselContent: Passthrough, CarouselItem: Passthrough };
});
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
    <select id={id} value={value} onChange={(event) => onChange(Number(event.target.value))}>
      <option value={0}>Select center</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}));
let objectUrls = 0;
URL.createObjectURL = () => `blob:photo-${objectUrls++}`;
URL.revokeObjectURL = () => {};

const CENTERS = [
  { value: "3", label: "North gate" },
  { value: "4", label: "South gate" },
];
const CONFLICT_TEXT = "A matching entry was recorded moments ago.";
const fetchMock = vi.fn<typeof globalThis.fetch>();

let client: QueryClient;
let invalidate: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  client = createQueryClient();
  invalidate = vi.spyOn(client, "invalidateQueries");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const answer = (status: number, body: unknown) =>
  Response.json(body, { status }) as unknown as Response;

function renderDialog() {
  const onOpenChange = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <Toaster>
        <AddManualEntryDialog open onOpenChange={onOpenChange} centerOptions={CENTERS} />
      </Toaster>
    </QueryClientProvider>,
  );
  return onOpenChange;
}

const photo = (name: string) => new File(["x"], name, { type: "image/png" });

async function fillForm(photos: File[] = []) {
  fireEvent.change(screen.getByLabelText(/Vehicle Number/), { target: { value: "MH12AB1234" } });
  fireEvent.change(screen.getByLabelText(/Center/), { target: { value: "3" } });
  fireEvent.change(screen.getByLabelText(/Weight/), { target: { value: "12500" } });
  if (photos.length > 0) {
    const input = document.getElementById("manual-entry-images") as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input, { target: { files: photos } });
    });
    await screen.findByRole("button", { name: "Remove photo 1" });
  }
}

const submit = () => fireEvent.click(screen.getByRole("button", { name: /Add Entry/ }));

describe("AddManualEntryDialog", () => {
  it("posts the plate, center, weight and up to 3 photos as multipart form data", async () => {
    fetchMock.mockResolvedValue(
      answer(201, { data: { entry_id: 9, type: "in", weighment_id: null } }),
    );
    const onOpenChange = renderDialog();

    await fillForm([photo("a.png"), photo("b.png"), photo("c.png"), photo("d.png")]);
    submit();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/entries/manual");
    expect(init?.method).toBe("POST");
    const body = init?.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("vehicle_number")).toBe("MH12AB1234");
    expect(body.get("center_id")).toBe("3");
    expect(body.get("weight")).toBe("12500");
    // The fourth photo was refused by the field, so three go out.
    expect(body.getAll("images").map((file) => (file as File).name)).toEqual([
      "a.png",
      "b.png",
      "c.png",
    ]);

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: queryKeys.dataTable("manual_entries"),
    });
  });

  it("keeps the dialog open and shows the server text on a 409", async () => {
    fetchMock.mockResolvedValue(answer(409, { error: CONFLICT_TEXT }));
    const onOpenChange = renderDialog();

    await fillForm();
    submit();

    // The text shows in the form's banner and in the toast.
    await waitFor(() => expect(screen.getAllByText(CONFLICT_TEXT).length).toBeGreaterThan(0));
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
    expect((screen.getByLabelText(/Vehicle Number/) as HTMLInputElement).value).toBe("MH12AB1234");
  });

  it("shows the server text on a 413 too", async () => {
    fetchMock.mockResolvedValue(answer(413, { error: "Upload is too large." }));
    const onOpenChange = renderDialog();

    await fillForm();
    submit();

    await waitFor(() =>
      expect(screen.getAllByText("Upload is too large.").length).toBeGreaterThan(0),
    );
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("does not send anything while the plate, center or weight is missing", async () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText(/Vehicle Number/), { target: { value: "MH12AB1234" } });
    submit();

    await screen.findByText("Select a center.");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
