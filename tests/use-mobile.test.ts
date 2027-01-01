// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { useIsMobile } from "@/hooks/use-mobile";

/** Replaces the browser's screen, as a test or a hot reload does. */
function stubScreen(isMobile: boolean) {
  const query = Object.assign(new EventTarget(), { matches: isMobile });
  vi.stubGlobal("matchMedia", () => query);
  return (matches: boolean) =>
    act(() => {
      query.matches = matches;
      query.dispatchEvent(new Event("change"));
    });
}

test("follows the screen, and a screen that was replaced", () => {
  const resize = stubScreen(true);
  const { result, unmount } = renderHook(useIsMobile);
  expect(result.current).toBe(true);
  resize(false);
  expect(result.current).toBe(false);
  unmount();

  stubScreen(true);
  expect(renderHook(useIsMobile).result.current).toBe(true);
});
