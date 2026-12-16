// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { parseModeRoute } from "@/components/layout/app-breadcrumb";
import { useVisibleNavItems } from "@/components/layout/nav-group";
import { userStore, type SessionUser } from "@/stores/use-user-store";

afterEach(() => userStore.setState({ user: null }));

test("parseModeRoute matches Home and the mode pages by exact path", () => {
  expect(parseModeRoute("/")?.entity).toBe("dashboard");
  expect(parseModeRoute("/weighments")?.entity).toBe("weighments");
  expect(parseModeRoute("/entries")).toMatchObject({ entity: "entries", title: "Entries" });
  expect(parseModeRoute("/changelog")?.entity).toBe("changelog");
  expect(parseModeRoute("/entries/manual")).toBeNull();
  expect(parseModeRoute("/centers")).toBeNull();
  expect(parseModeRoute(null)).toBeNull();
});

const titles = (items: { title: string }[]) => items.map((item) => item.title);
const signInAs = (role: SessionUser["role"]) =>
  userStore.setState({
    user: { id: "u-1", name: "Asha Rao", username: "asha", role, factoryId: 1 },
  });

test("C14: an admin sees the Management group and Settings", () => {
  signInAs("admin");
  const { result } = renderHook(() => useVisibleNavItems());
  expect(titles(result.current.management)).toEqual(["Centers", "Users"]);
  expect(titles(result.current.system)).toEqual(["Settings", "Guidebook", "Support"]);
});

test.each(["manager", "operator"] as const)(
  "C14: a %s sees no Management group and no Settings",
  (role) => {
    signInAs(role);
    const { result } = renderHook(() => useVisibleNavItems());
    expect(result.current.management).toEqual([]);
    expect(titles(result.current.system)).toEqual(["Guidebook", "Support"]);
  },
);

test("C14: before anyone is signed in nothing gated shows", () => {
  const { result } = renderHook(() => useVisibleNavItems());
  expect(result.current.management).toEqual([]);
  expect(titles(result.current.system)).toEqual(["Guidebook", "Support"]);
});
