// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import {
  SidebarDefaultProvider,
  sidebarOpenFromCookie,
  useSidebarDefaultOpen,
} from "@/components/app-shell/sidebar-default";

afterEach(cleanup);

test("the sidebar starts open when nothing was saved", () => {
  const { result } = renderHook(() => useSidebarDefaultOpen());
  expect(result.current).toBe(true);
});

test("the sidebar starts closed when the saved cookie said so", () => {
  const { result } = renderHook(() => useSidebarDefaultOpen(), {
    wrapper: ({ children }) => (
      <SidebarDefaultProvider open={false}>{children}</SidebarDefaultProvider>
    ),
  });
  expect(result.current).toBe(false);
});

test("the cookie string decides: only an explicit false closes the sidebar", () => {
  expect(sidebarOpenFromCookie("")).toBe(true);
  expect(sidebarOpenFromCookie("theme=dark; other=1")).toBe(true);
  expect(sidebarOpenFromCookie("sidebar_state=true")).toBe(true);
  expect(sidebarOpenFromCookie("theme=dark; sidebar_state=false; other=1")).toBe(false);
  expect(sidebarOpenFromCookie("sidebar_state=false")).toBe(false);
  // A cookie that merely ends in the name must not match.
  expect(sidebarOpenFromCookie("not_sidebar_state=false")).toBe(true);
});

test("document.cookie as the sidebar writes it is read back", () => {
  document.cookie = "sidebar_state=false; path=/";
  expect(sidebarOpenFromCookie(document.cookie)).toBe(false);
  document.cookie = "sidebar_state=true; path=/";
  expect(sidebarOpenFromCookie(document.cookie)).toBe(true);
});
