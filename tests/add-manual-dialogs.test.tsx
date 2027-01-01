// @vitest-environment jsdom
import { Activity } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError } from "axios";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AddManualEntryDialog } from "@/app/(dashboard)/entries/_components/add-manual-entry-dialog";
import { AddManualWeighmentDialog } from "@/app/(dashboard)/weighments/_components/add-manual-weighment-dialog";
import { toast } from "@/components/ui/toast";
import { compressImage } from "@/lib/compress-image";
import { http } from "@/lib/http";
import { apiError } from "./helpers/api-error.ts";
import { newQueryClient, renderWithClient } from "./helpers/query-client.tsx";
import { QueryClientProvider } from "@tanstack/react-query";

// jsdom has no canvas, object URLs or layout, so compression and the carousel are stood in for.
vi.mock(import("@/lib/compress-image"), () => ({
  compressImage: vi.fn(async (file: File) => file),
}));
vi.mock("@/components/ui/carousel", () => {
  const Passthrough = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
  return { Carousel: Passthrough, CarouselContent: Passthrough, CarouselItem: Passthrough };
});

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:photo");
  URL.revokeObjectURL = vi.fn();
  // One center, so the forms pick it on their own.
  vi.spyOn(http, "get").mockResolvedValue({ data: { data: [{ id: 3, name: "North gate" }] } });
});

afterEach(() => {
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
});

const type = (label: RegExp, values: string[]) =>
  screen
    .getAllByLabelText(label)
    .forEach((input, index) => fireEvent.change(input, { target: { value: values[index] } }));

const DIALOGS = [
  { Dialog: AddManualEntryDialog, submit: "Add Entry", weights: ["18450"] },
  { Dialog: AddManualWeighmentDialog, submit: "Add Weighment", weights: ["18450", "7210"] },
];

test.each(DIALOGS)(
  "$submit: every attempt of one form carries the same idempotency key, and a new form a new one",
  async ({ Dialog, submit, weights }) => {
    const post = vi.spyOn(http, "post").mockRejectedValue(new AxiosError("Network Error"));
    const client = newQueryClient();
    const dialog = (open: boolean) => (
      <Dialog open={open} onOpenChange={() => {}} onSuccess={() => {}} />
    );
    const { rerender } = renderWithClient(dialog(true), client);
    const send = async (attempts: number) => {
      await waitFor(() =>
        expect(screen.getAllByRole<HTMLInputElement>("combobox")[0].value).toBe("#3 North gate"),
      );
      type(/^Vehicle/, ["MH12AB1234"]);
      type(/^Weight/, weights);
      await act(async () => fireEvent.click(screen.getByRole("button", { name: submit })));
      await waitFor(() => expect(post).toHaveBeenCalledTimes(attempts));
    };

    await send(1);
    await send(2);
    rerender(dialog(false));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    rerender(dialog(true));
    await send(3);

    const keys = post.mock.calls.map(([, body]) => (body as FormData).get("idempotency_key"));
    expect(keys[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4/);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  },
);

/** Fills one form in and sends it, to an API that answers with `reply`. */
async function sendForm(
  { Dialog, submit, weights }: (typeof DIALOGS)[number],
  reply: () => unknown,
) {
  const onSuccess = vi.fn();
  const onOpenChange = vi.fn();
  const add = vi.spyOn(toast, "add").mockReturnValue("");
  vi.spyOn(http, "post").mockImplementation(async () => reply());
  renderWithClient(<Dialog open onOpenChange={onOpenChange} onSuccess={onSuccess} />);
  await waitFor(() =>
    expect(screen.getAllByRole<HTMLInputElement>("combobox")[0].value).toBe("#3 North gate"),
  );
  type(/^Vehicle/, ["MH12AB1234"]);
  type(/^Weight/, weights);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: submit })));
  await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
  return { onSuccess, onOpenChange, toasted: add.mock.calls[0][0] };
}

test.each(DIALOGS)(
  "$submit: a form an earlier attempt had saved says its later photos were not kept",
  async (dialog) => {
    const { toasted, onOpenChange } = await sendForm(dialog, () => ({
      data: { data: { entry_id: 9, weighment_id: 9, type: "in", created: false } },
    }));

    expect(toasted).toMatchObject({ type: "info", title: expect.stringMatching(/Already Saved$/) });
    expect(toasted.description).toMatch(/#9, .*Photos changed since weren’t saved\.$/);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  },
);

test.each(DIALOGS)(
  "$submit: a conflict keeps the form open and refreshes the table, which has the saved record",
  async (dialog) => {
    const { onSuccess, onOpenChange } = await sendForm(dialog, () => {
      throw apiError({ error: "Already saved." }, 409);
    });

    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
  },
);

test("a weighment for a vehicle with an open entry asks first, and is saved when sent again", async () => {
  const error = "Entry #52 is still unpaired.";
  const replies = [
    () => {
      throw apiError({ error, open_entry_id: 52 }, 409);
    },
    () => ({ data: { data: { weighment_id: 9, created: true } } }),
  ];
  const { onSuccess, onOpenChange, toasted } = await sendForm(DIALOGS[1], () => replies.shift()!());

  // Nothing was saved, so there is nothing new for the table to show.
  expect(toasted).toMatchObject({ type: "info", title: "Open Entry Found", description: error });
  expect(screen.getByText(error)).toBeTruthy();
  expect(onSuccess).not.toHaveBeenCalled();
  expect(onOpenChange).not.toHaveBeenCalled();

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Add Weighment" })));
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  const [first, second] = vi.mocked(http.post).mock.calls.map(([, body]) => body as FormData);
  expect(first.get("kept_open_entry_id")).toBeNull();
  expect(second.get("kept_open_entry_id")).toBe("52");
  expect(second.get("idempotency_key")).toBe(first.get("idempotency_key"));
});

// Next keeps a page that was left as a hidden Activity, with its state.
test("a photo that finishes compressing while its page is hidden is there on return", async () => {
  let finish = () => {};
  vi.mocked(compressImage).mockImplementationOnce(
    (photo) => new Promise((resolve) => (finish = () => resolve(photo))),
  );
  const client = newQueryClient();
  const page = (mode: "visible" | "hidden") => (
    <QueryClientProvider client={client}>
      <Activity mode={mode}>
        <AddManualEntryDialog open onOpenChange={() => {}} onSuccess={() => {}} />
      </Activity>
    </QueryClientProvider>
  );
  const { rerender } = render(page("visible"));
  type(/^Vehicle/, ["MH12AB1234"]);
  await act(async () => {
    fireEvent.change(screen.getByLabelText("Photos", { selector: "input" }), {
      target: { files: [new File(["x"], "truck.jpg", { type: "image/jpeg" })] },
    });
  });
  const add = () => screen.getByRole("button", { name: "Add Entry" });
  await waitFor(() => expect(add().getAttribute("aria-disabled")).toBe("true"));

  rerender(page("hidden"));
  await act(async () => finish());
  rerender(page("visible"));

  await waitFor(() => expect(add().getAttribute("aria-disabled")).not.toBe("true"));
  expect(screen.getByText("1/3")).toBeTruthy();
  expect(screen.getByLabelText(/^Vehicle/)).toHaveProperty("value", "MH12AB1234");
});

test.each(DIALOGS)("$submit: compressing adds no line that moves the footer", async (props) => {
  vi.mocked(compressImage).mockImplementationOnce(() => new Promise(() => {}));
  renderWithClient(<props.Dialog open onOpenChange={() => {}} onSuccess={() => {}} />);
  const form = screen.getByRole("dialog").querySelector("form");
  const rows = form?.childElementCount;

  await act(async () => {
    fireEvent.change(screen.getAllByLabelText("Photos", { selector: "input" })[0], {
      target: { files: [new File(["x"], "truck.jpg", { type: "image/jpeg" })] },
    });
  });

  await waitFor(() =>
    expect(screen.getByRole("button", { name: props.submit }).getAttribute("aria-disabled")).toBe(
      "true",
    ),
  );
  expect(form?.childElementCount).toBe(rows);
});
