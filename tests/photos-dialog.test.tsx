// @vitest-environment jsdom
import { Profiler, type ComponentProps } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { PhotosDialog } from "@/components/photos/photos-dialog/photos-dialog";

// jsdom has no layout: every slide is one carousel wide and sits after the one before it.
beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(500);
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.dataset.slot === "carousel-item"
      ? [...this.parentElement!.children].indexOf(this) * 500
      : 0;
  });
});

const IN = { url: "/in.jpg", direction: "in" as const };
const OUT = { url: "/out.jpg", direction: "out" as const };
const CENTER = { id: 1, name: "North Gate" };

const dialog = (props: Partial<ComponentProps<typeof PhotosDialog>>) => (
  <PhotosDialog
    open
    onOpenChange={() => {}}
    kind="weighment"
    recordId={1}
    vehicleNumber="MH12AB1234"
    inCenter={CENTER}
    outCenter={CENTER}
    images={[IN, OUT]}
    {...props}
  />
);
const countBadge = () => screen.getByText(/\d of \d$/);

test("every opening starts at the record's first photo, with its count already drawn", async () => {
  // The badges after every commit: a wrong first frame is corrected before `render` returns.
  const frames: string[] = [];
  const record = () => {
    const header = screen.queryByRole("dialog")?.querySelector("[data-slot=dialog-header]");
    if (header) frames.push(header.textContent);
  };
  const view = (props: Partial<ComponentProps<typeof PhotosDialog>>) => (
    <Profiler id="dialog" onRender={record}>
      {dialog(props)}
    </Profiler>
  );
  const first = { recordId: 1, images: [IN, IN, OUT] };
  const { rerender } = render(view(first));
  expect(frames[0]).toMatch(/1 of 3$/);

  fireEvent.click(screen.getByRole("button", { name: "Show photo 3" }));
  expect(countBadge().textContent).toMatch(/3 of 3$/);

  rerender(view({ ...first, open: false }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  frames.length = 0;

  rerender(view({ recordId: 2, images: [IN, OUT] }));
  expect(new Set(frames).size).toBe(1);
  expect(frames[0]).toMatch(/1 of 2$/);
  expect(screen.getByText("In")).not.toBeNull();
});

test("a slide button with nowhere to go keeps its place in the focus order", () => {
  render(dialog({}));
  const previous = screen.getByRole("button", { name: "Previous slide" });
  expect(previous.getAttribute("aria-disabled")).toBe("true");
  expect(previous.hasAttribute("disabled")).toBe(false);
});

test("the photos are a named region, and changing photo is announced with its direction", () => {
  render(dialog({}));
  expect(screen.getByRole("region", { name: "Photos" })).not.toBeNull();
  const badge = countBadge();
  expect(badge.getAttribute("aria-live")).toBe("polite");
  expect(badge.textContent).toBe("In photo, 1 of 2");
});
