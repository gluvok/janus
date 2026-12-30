// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { PhotoStrip } from "@/components/photos/photo-strip";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const PHOTOS = [{ key: "7/a.jpg" }, { key: "7/b.jpg" }, { key: "7/c.jpg" }];
const lightbox = () => document.querySelector(".yarl__container");
const currentSlide = () => document.querySelector(".yarl__slide_current img")?.getAttribute("src");

/** Presses a key and lets the lightbox's animations finish. */
async function press(target: Element, key: string) {
  await act(async () => {
    fireEvent.keyDown(target, { key });
    await vi.runAllTimersAsync();
  });
}

/** A details dialog with three photos, enlarged from the second. */
async function openSecondPhoto() {
  const onOpenChange = vi.fn();
  // The app router mounts React on the document itself, so the test does too: event
  // propagation between the lightbox and the dialog differs under any other root.
  render(
    <html lang="en">
      <body>
        <Dialog open onOpenChange={onOpenChange}>
          <DialogContent>
            <DialogTitle>Entry</DialogTitle>
            <PhotoStrip photos={PHOTOS} />
          </DialogContent>
        </Dialog>
      </body>
    </html>,
    { container: document },
  );
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /Photo 2/ }));
    // The viewer is loaded on first use.
    await vi.dynamicImportSettled();
    await vi.runAllTimersAsync();
  });
  return onOpenChange;
}

test("a thumbnail opens the lightbox on that photo, and arrow keys step through the rest", async () => {
  await openSecondPhoto();
  expect(currentSlide()).toBe("/api/photos/7/b.jpg");

  await press(lightbox()!, "ArrowRight");
  expect(currentSlide()).toBe("/api/photos/7/c.jpg");
});

test("Escape and clicks inside the lightbox leave the dialog behind it open", async () => {
  const onOpenChange = await openSecondPhoto();

  fireEvent.pointerDown(lightbox()!);
  fireEvent.mouseDown(lightbox()!);
  fireEvent.click(lightbox()!);
  await press(lightbox()!, "Escape");

  expect(lightbox()).toBeNull();
  expect(onOpenChange).not.toHaveBeenCalled();

  // With the lightbox gone, Escape reaches the dialog again.
  await press(document.body, "Escape");
  expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());
});

test("a thumbnail's src is the photo route for its storage key", () => {
  render(<PhotoStrip photos={[{ key: "7/a.jpg" }]} />);

  expect(document.querySelector('img[src="/api/photos/7/a.jpg"]')).not.toBeNull();
});
