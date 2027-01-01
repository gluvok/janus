// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { BulkDownloadBar } from "@/app/(dashboard)/weighments/_components/bulk-download-bar";
import type { Weighment } from "@/lib/schemas/weighments";

const weighment = (id: number, type: string) => ({ id, type }) as Weighment;
const NOTE = "Void and split weighments have no slip.";

function renderBar(selectedRows: Weighment[], isDownloading = false) {
  const onDownload = vi.fn();
  render(
    <BulkDownloadBar
      selectedRows={selectedRows}
      onClearSelection={() => {}}
      onDownload={onDownload}
      isDownloading={isDownloading}
    />,
  );
  return onDownload;
}

test("left-out weighments are counted and explained before the download", () => {
  const kept = weighment(1, "inbound");
  const onDownload = renderBar([kept, weighment(2, "void"), weighment(3, "split")]);
  expect(screen.getByText(NOTE)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Download 1 of 3" }));
  expect(onDownload).toHaveBeenCalledWith([kept]);
});

test("nothing is explained when every weighment has a slip", () => {
  renderBar([weighment(1, "inbound")]);
  expect(screen.queryByText(NOTE)).toBeNull();
  expect(screen.getByRole("button", { name: "Download PDF" })).toBeTruthy();
});

test("the bar is not a live region, as the pagination status announces the count", () => {
  renderBar([weighment(1, "inbound")]);
  const bar = screen.getByRole("region", { name: "Bulk actions" });
  expect(bar.textContent).toContain("1 weighment selected");
  expect(bar.hasAttribute("aria-live")).toBe(false);
});

test("the download button keeps the focus while it works, and can't be pressed again", () => {
  const onDownload = renderBar([weighment(1, "inbound")], true);
  const download = screen.getByRole<HTMLButtonElement>("button", { name: "Download PDF" });
  expect(download.disabled).toBe(false);
  expect(download.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(download);
  expect(onDownload).not.toHaveBeenCalled();
});
