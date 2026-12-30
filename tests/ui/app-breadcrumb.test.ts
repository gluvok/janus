// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { createElement, type ComponentProps } from "react";
import { afterEach, expect, test, vi } from "vitest";

import { parseModeRoute } from "@/components/layout/app-breadcrumb";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { CommandMenu } from "@/components/layout/command-menu";
import { SidebarProvider } from "@/components/ui/sidebar";
import { useShellDialogStore } from "@/stores/use-shell-dialog-store";
import { userStore, type SessionUser } from "@/stores/use-user-store";

vi.mock("@void/react", () => ({
  Link: ({ href, ...rest }: ComponentProps<"a">) => createElement("a", { href, ...rest }),
  useRouter: () => ({ path: "/", visit: vi.fn() }),
}));

// cmdk scrolls the selected item into view; jsdom has no layout to do it with.
Element.prototype.scrollIntoView ??= () => {};

afterEach(() => {
  cleanup();
  userStore.setState({ user: null });
  useShellDialogStore.setState({ commandOpen: false });
});

test("parseModeRoute matches Home and the mode pages by exact path", () => {
  expect(parseModeRoute("/")?.entity).toBe("dashboard");
  expect(parseModeRoute("/weighments")?.entity).toBe("weighments");
  expect(parseModeRoute("/entries")).toMatchObject({ entity: "entries", title: "Entries" });
  expect(parseModeRoute("/changes")?.entity).toBe("changes");
  expect(parseModeRoute("/changelog")).toBeNull();
  expect(parseModeRoute("/entries/manual")).toBeNull();
  expect(parseModeRoute("/centers")).toBeNull();
  expect(parseModeRoute(null)).toBeNull();
});

// MIG shows the same nav to every role; what a role may do is gated inside the pages and dialogs.
const SHOWN_TO_EVERY_ROLE = ["Centers", "Users", "Settings", "Guidebook", "Support"];

const signInAs = (role: SessionUser["role"]) =>
  userStore.setState({
    user: { id: "u-1", name: "Asha Rao", username: "asha", role, factoryId: 1 },
  });

test.each(["admin", "manager", "operator"] as const)(
  "the sidebar lists Management and every System link for a %s",
  (role) => {
    signInAs(role);
    render(createElement(SidebarProvider, null, createElement(AppSidebar)));

    for (const group of ["Operations", "Audit", "Management", "System"]) {
      expect(screen.getByText(group)).toBeTruthy();
    }
    for (const title of SHOWN_TO_EVERY_ROLE) {
      expect(screen.getAllByText(title).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByText("Centers")[0].closest("a")?.getAttribute("href")).toBe("/centers");
    expect(screen.getAllByText("Users")[0].closest("a")?.getAttribute("href")).toBe("/users");
  },
);

test.each(["admin", "manager", "operator"] as const)(
  "the command menu lists Centers, Users and every System link for a %s",
  (role) => {
    signInAs(role);
    useShellDialogStore.setState({ commandOpen: true });
    render(createElement(CommandMenu));

    for (const title of SHOWN_TO_EVERY_ROLE) {
      expect(screen.getByRole("option", { name: title })).toBeTruthy();
    }
  },
);
