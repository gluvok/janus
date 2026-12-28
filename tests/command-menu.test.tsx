// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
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

test("on Home, the menu shows pages and system without vehicle lookup, and shortcut close clears the query", async () => {
  render(<CommandMenu />);

  pressShortcut();
  const input = await screen.findByPlaceholderText(PLACEHOLDER);
  expect(screen.getByText("Pages")).toBeTruthy();
  expect(screen.getByText("System")).toBeTruthy();
  expect(screen.queryByText("Vehicle")).toBeNull();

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
