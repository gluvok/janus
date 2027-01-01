// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { CommandMenu } from "@/components/layout/command-menu";
import { HeaderSearch } from "@/components/layout/header-search";

Element.prototype.scrollIntoView ??= () => {};

let pathname = "/";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => pathname,
}));

const PLACEHOLDER = "Search pages…";

function pressShortcut() {
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }));
  });
}

beforeEach(() => {
  pathname = "/";
});

test("on Home, the menu splits pages into 3 sidebar groups above System without vehicle lookup, and shortcut close clears the query", async () => {
  render(<CommandMenu />);

  pressShortcut();
  const input = await screen.findByPlaceholderText(PLACEHOLDER);
  expect(screen.getByText("Operations")).toBeTruthy();
  expect(screen.getByText("Audit")).toBeTruthy();
  expect(screen.getByText("Management")).toBeTruthy();
  expect(screen.getByText("System")).toBeTruthy();
  expect(screen.queryByText("Pages")).toBeNull();
  expect(screen.queryByText("Vehicle")).toBeNull();

  // Filtering hides empty groups and keeps matching ones visible.
  fireEvent.change(input, { target: { value: "Users" } });
  expect(screen.getByText("Management").closest("[cmdk-group]")?.hasAttribute("hidden")).toBe(
    false,
  );
  expect(screen.getByText("Operations").closest("[cmdk-group]")?.hasAttribute("hidden")).toBe(true);
  expect(screen.getByText("Audit").closest("[cmdk-group]")?.hasAttribute("hidden")).toBe(true);
  expect(screen.getByText("System").closest("[cmdk-group]")?.hasAttribute("hidden")).toBe(true);

  fireEvent.change(input, { target: { value: "AB12" } });
  expect(input).toHaveProperty("value", "AB12");
  expect(screen.queryByText(/Search AB12/)).toBeNull();

  pressShortcut();
  pressShortcut();
  expect(await screen.findByPlaceholderText(PLACEHOLDER)).toHaveProperty("value", "");
});

test("outside Home, the shortcut focuses header search instead of opening a dialog", () => {
  pathname = "/entries";
  render(
    <>
      <HeaderSearch />
      <CommandMenu />
    </>,
  );

  pressShortcut();
  const searchInput = document.getElementById("header-search-input");
  expect(searchInput).not.toBeNull();
  expect(document.activeElement).toBe(searchInput);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("outside Home, the shortcut leaves the focus in an open dialog", () => {
  pathname = "/entries";
  render(
    <>
      <HeaderSearch />
      <CommandMenu />
      <Dialog open>
        <DialogContent>
          <DialogTitle>Add Manual Entry</DialogTitle>
          <input aria-label="Vehicle" />
        </DialogContent>
      </Dialog>
    </>,
  );
  const vehicle = screen.getByLabelText("Vehicle");
  act(() => vehicle.focus());

  pressShortcut();
  expect(document.activeElement).toBe(vehicle);
});
