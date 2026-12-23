// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { HeaderSearch } from "@/components/layout/header-search";
import { useDataTableStore } from "@/stores/data-table";
import { useModeStore } from "@/stores/use-mode-store";
import { resetDataTableStore } from "./helpers/data-table";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

const savedSearch = (tableId: string) => useDataTableStore.getState().tables[tableId]?.search;

beforeEach(() => {
  resetDataTableStore();
  useModeStore.setState(useModeStore.getInitialState());
});

test.each([
  ["/weighments", "Search automatic weighments…", "automatic_weighments"],
  ["/entries", "Search automatic entries…", "automatic_entries"],
  ["/changes", "Search automatic changes…", "automatic_changes"],
  ["/centers", "Search centers…", "centers"],
  ["/users", "Search users…", "users"],
])("%s has its search from the path alone, saved to its table", (path, placeholder, tableId) => {
  pathname = path;
  render(<HeaderSearch />);

  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value: "AB12" } });
  expect(savedSearch(tableId)).toBe("AB12");
});

test("switching mode swaps the search in the same render, each mode keeping its own text", () => {
  pathname = "/weighments";
  render(<HeaderSearch />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "AB12" } });

  act(() => useModeStore.getState().setMode("weighments", "manual"));
  expect(screen.getByPlaceholderText("Search manual weighments…")).toHaveProperty("value", "");

  act(() => useModeStore.getState().setMode("weighments", "automatic"));
  expect(screen.getByRole("textbox")).toHaveProperty("value", "AB12");
});

test("Home opens the command menu instead, and an unknown page has no search", () => {
  pathname = "/";
  const { unmount } = render(<HeaderSearch />);
  expect(screen.getByRole("button", { name: /Search pages or a vehicle/ })).toBeTruthy();
  unmount();

  pathname = "/nope";
  render(<HeaderSearch />);
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});
