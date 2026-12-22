// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { CommandMenu } from "@/components/layout/command-menu";

// cmdk measures its list.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Element.prototype.scrollIntoView ??= () => {};

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const PLACEHOLDER = "Search pages or a vehicle number…";

function pressShortcut() {
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }));
  });
}

test("closing the menu with its shortcut clears the query, like every other way of closing", async () => {
  render(<CommandMenu />);

  pressShortcut();
  fireEvent.change(await screen.findByPlaceholderText(PLACEHOLDER), {
    target: { value: "AB12" },
  });
  expect(screen.getByPlaceholderText(PLACEHOLDER)).toHaveProperty("value", "AB12");

  pressShortcut();
  pressShortcut();
  expect(await screen.findByPlaceholderText(PLACEHOLDER)).toHaveProperty("value", "");
});
