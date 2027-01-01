// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { BulkDownloadBar } from "@/components/records/table/bulk-download-bar";
import type { RecordKind } from "@/lib/record-kind";

const record = (id: number, type: string) => ({ id, type });
const WEIGHMENT_NOTE = "Void and split weighments have no slip.";
const ENTRY_NOTE = "Void entries have no slip.";

function renderBar(
  selectedRows: ReturnType<typeof record>[],
  {
    kind = "weighment",
    isDownloading = false,
  }: { kind?: RecordKind; isDownloading?: boolean } = {},
) {
  const onDownload = vi.fn();
  render(
    <BulkDownloadBar
      kind={kind}
      selectedRows={selectedRows}
      onClearSelection={() => {}}
      onDownload={onDownload}
      isDownloading={isDownloading}
    />,
  );
  return onDownload;
}

test("left-out weighments are counted and explained before the download", () => {
  const kept = record(1, "inbound");
  const onDownload = renderBar([kept, record(2, "void"), record(3, "split")]);
  expect(screen.getByText(WEIGHMENT_NOTE)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Download 1 of 3" }));
  expect(onDownload).toHaveBeenCalledWith([kept]);
});

test("nothing is explained when every weighment has a slip", () => {
  renderBar([record(1, "inbound")]);
  expect(screen.queryByText(WEIGHMENT_NOTE)).toBeNull();
  expect(screen.getByRole("button", { name: "Download PDF" })).toBeTruthy();
});

test("entries are named as entries, and the void ones are left out", () => {
  const kept = [record(1, "in"), record(2, "out")];
  const onDownload = renderBar([...kept, record(3, "void")], { kind: "entry" });
  expect(screen.getByRole("region", { name: "Bulk actions" }).textContent).toContain(
    "3 entries selected",
  );
  expect(screen.getByText(ENTRY_NOTE)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Download 2 of 3" }));
  expect(onDownload).toHaveBeenCalledWith(kept);
});

test("a selection of only void entries can't be downloaded", () => {
  const onDownload = renderBar([record(3, "void")], { kind: "entry" });
  const download = screen.getByRole("button", { name: "Download PDF" });
  expect(download.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(download);
  expect(onDownload).not.toHaveBeenCalled();
});

test("the bar is not a live region, as the pagination status announces the count", () => {
  renderBar([record(1, "inbound")]);
  const bar = screen.getByRole("region", { name: "Bulk actions" });
  expect(bar.textContent).toContain("1 weighment selected");
  expect(bar.hasAttribute("aria-live")).toBe(false);
});

test("the download button keeps the focus while it works, and can't be pressed again", () => {
  const onDownload = renderBar([record(1, "inbound")], { isDownloading: true });
  const download = screen.getByRole<HTMLButtonElement>("button", { name: "Download PDF" });
  expect(download.disabled).toBe(false);
  expect(download.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(download);
  expect(onDownload).not.toHaveBeenCalled();
});
