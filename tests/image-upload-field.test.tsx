// @vitest-environment jsdom
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ImageUploadField } from "@/components/forms/image-upload/image-upload-field";
import { compressImage } from "@/lib/compress-image";

// jsdom has no canvas, object URLs or layout, so compression and the carousel are stood in for.
vi.mock(import("@/lib/compress-image"), () => ({
  compressImage: vi.fn(async (file: File) => file),
}));
vi.mock("@/components/ui/carousel", () => {
  const Passthrough = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
  return { Carousel: Passthrough, CarouselContent: Passthrough, CarouselItem: Passthrough };
});
let objectUrls = 0;
URL.createObjectURL = () => `blob:photo-${objectUrls++}`;
URL.revokeObjectURL = () => {};

afterEach(cleanup);

function Harness() {
  const [files, setFiles] = useState<File[]>([]);
  return <ImageUploadField id="photos" label="Photos" value={files} onChange={setFiles} />;
}

const file = (name: string, type: string) => new File(["x"], name, { type });

async function selectFiles(files: File[]) {
  render(<Harness />);
  const input = document.getElementById("photos") as HTMLInputElement;
  await act(async () => {
    fireEvent.change(input, { target: { files } });
  });
  // The photos appear once compression has finished.
  await screen.findByRole("button", { name: "Remove photo 1" });
}

test("only JPEG, PNG and WebP files are kept, and the rest are named", async () => {
  await selectFiles([
    file("truck.jpg", "image/jpeg"),
    file("logo.svg", "image/svg+xml"),
    file("slip.pdf", "application/pdf"),
    file("plate.webp", "image/webp"),
  ]);

  expect(screen.getAllByRole("img")).toHaveLength(2);
  expect(screen.getByRole("alert").textContent).toBe(
    "Photos must be JPEG, WebP, or PNG; skipped logo.svg, slip.pdf.",
  );
});

test("photos past the third are skipped and the field locks", async () => {
  await selectFiles(["a", "b", "c", "d"].map((name) => file(`${name}.png`, "image/png")));

  expect(screen.getAllByRole("img")).toHaveLength(3);
  expect(screen.getByText("3/3")).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toBe(
    "Only 3 photos allowed; extra photos were skipped.",
  );
  expect(screen.getByText("Photo limit reached")).toBeTruthy();
});

test("the form is told while dropped photos are still being compressed", async () => {
  let finishCompression = () => {};
  vi.mocked(compressImage).mockImplementationOnce(
    (photo) => new Promise((resolve) => (finishCompression = () => resolve(photo))),
  );
  const onCompressingChange = vi.fn();
  render(
    <ImageUploadField
      id="photos"
      label="Photos"
      value={[]}
      onChange={() => {}}
      onCompressingChange={onCompressingChange}
    />,
  );

  await act(async () => {
    fireEvent.change(document.getElementById("photos")!, {
      target: { files: [file("truck.jpg", "image/jpeg")] },
    });
  });
  await waitFor(() => expect(onCompressingChange.mock.calls).toEqual([[true]]));

  await act(async () => finishCompression());
  expect(onCompressingChange.mock.calls).toEqual([[true], [false]]);
});

test("removing a photo clears the error and frees its slot", async () => {
  await selectFiles(["a", "b", "c", "d"].map((name) => file(`${name}.png`, "image/png")));

  fireEvent.click(screen.getByRole("button", { name: "Remove photo 1" }));

  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getAllByRole("img")).toHaveLength(2);
  expect(screen.getByText("Drop photos here or click to browse")).toBeTruthy();
});

// The drop adds to the photos it started with, so a photo removed mid-compression would come back.
test("photos can't be removed while new ones are being compressed", async () => {
  await selectFiles([file("a.png", "image/png")]);
  let finishCompression = () => {};
  vi.mocked(compressImage).mockImplementationOnce(
    (photo) => new Promise((resolve) => (finishCompression = () => resolve(photo))),
  );

  await act(async () => {
    fireEvent.change(document.getElementById("photos")!, {
      target: { files: [file("b.png", "image/png")] },
    });
  });
  const remove = screen.getByRole("button", { name: "Remove photo 1" }) as HTMLButtonElement;
  expect(remove.disabled).toBe(true);

  await act(async () => finishCompression());
  expect(screen.getAllByRole("img")).toHaveLength(2);
  expect(remove.disabled).toBe(false);
});
