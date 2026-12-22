// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
import {
  SidebarDefaultProvider,
  useSidebarDefaultOpen,
} from "@/components/app-shell/sidebar-default";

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
