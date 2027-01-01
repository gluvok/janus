// @vitest-environment jsdom
import { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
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

beforeEach(() => {
  objectUrls = 0;
  URL.createObjectURL = vi.fn(() => `blob:photo-${objectUrls++}`);
  URL.revokeObjectURL = vi.fn();
});

function Harness() {
  const [files, setFiles] = useState<File[]>([]);
  return <ImageUploadField id="photos" label="Photos" value={files} onChange={setFiles} />;
}

const file = (name: string, type: string) => new File(["x"], name, { type });

const dropArea = () => document.getElementById("photos-drop");

async function drop(files: File[]) {
  await act(async () => {
    fireEvent.change(screen.getByLabelText("Photos", { selector: "input" }), { target: { files } });
  });
}

/** Holds the next photo's compression until the returned function is called. */
function holdNextCompression() {
  let finish = () => {};
  vi.mocked(compressImage).mockImplementationOnce(
    (photo) => new Promise((resolve) => (finish = () => resolve(photo))),
  );
  return () => finish();
}

async function selectFiles(files: File[]) {
  render(<Harness />);
  await drop(files);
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
    "Up to 3 photos allowed; extra photos were skipped.",
  );
  expect(screen.getByText("Photo limit reached")).toBeTruthy();
  expect(dropArea()?.getAttribute("tabindex")).toBe("0");
});

// Losing its tabindex would throw the focus out of the form.
test("the drop area stays focusable while photos are being compressed", async () => {
  render(<Harness />);
  const finishCompression = holdNextCompression();

  await drop([file("a.png", "image/png")]);
  expect(dropArea()?.getAttribute("aria-disabled")).toBe("true");
  expect(dropArea()?.getAttribute("tabindex")).toBe("0");

  await act(async () => finishCompression());
});

test("the form is told while dropped photos are still being compressed", async () => {
  const finishCompression = holdNextCompression();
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

  await drop([file("truck.jpg", "image/jpeg")]);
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

test("removing a photo moves focus to the next one, then to the drop area", async () => {
  await selectFiles(["a", "b"].map((name) => file(`${name}.png`, "image/png")));
  const remove = (n: number) => screen.getByRole("button", { name: `Remove photo ${n}` });

  remove(2).focus();
  fireEvent.click(remove(2));
  expect(document.activeElement).toBe(remove(1));

  fireEvent.click(remove(1));
  expect(document.activeElement).toBe(dropArea());
});

// The drop adds to the photos it started with, so a photo removed mid-compression would come back.
test("photos can't be removed while new ones are being compressed", async () => {
  await selectFiles([file("a.png", "image/png")]);
  const finishCompression = holdNextCompression();

  await drop([file("b.png", "image/png")]);
  const remove = screen.getByRole<HTMLButtonElement>("button", { name: "Remove photo 1" });
  expect(remove.disabled).toBe(true);

  await act(async () => finishCompression());
  expect(screen.getAllByRole("img")).toHaveLength(2);
  expect(remove.disabled).toBe(false);
});

test("one unreadable photo is skipped by name, and the photos picked with it are kept", async () => {
  vi.mocked(compressImage).mockImplementation(async (photo) => {
    if (photo.name.startsWith("bad")) throw new DOMException("The source image cannot be decoded.");
    return photo;
  });
  await selectFiles([
    file("a.jpg", "image/jpeg"),
    file("bad.jpg", "image/jpeg"),
    file("c.jpg", "image/jpeg"),
  ]);
  expect(screen.getAllByRole("img")).toHaveLength(2);
  expect(screen.getByRole("alert").textContent).toBe("Couldn’t read bad.jpg; skipped.");

  await drop([file("bad2.jpg", "image/jpeg"), file("slip.pdf", "application/pdf")]);
  expect(screen.getAllByRole("img")).toHaveLength(2);
  expect(screen.getByRole("alert").textContent).toBe(
    "Photos must be JPEG, WebP, or PNG; skipped slip.pdf. Couldn’t read bad2.jpg; skipped.",
  );
  expect(screen.getByText("Drop photos here or click to browse")).toBeTruthy();
});

test("compressing is announced from a status that is there beforehand", async () => {
  render(<Harness />);
  const status = screen.getByRole("status");
  expect(status.textContent).toBe("");
  const finishCompression = holdNextCompression();

  await drop([file("a.png", "image/png")]);
  expect(screen.getByRole("status")).toBe(status);
  expect(status.textContent).toBe("Compressing photos…");

  await act(async () => finishCompression());
  expect(status.textContent).toBe("");
});
