import { expect, test } from "vitest";
import { isApplePlatform, isCommandMenuShortcut } from "@/lib/platform";

const key = (k: string, mods: { metaKey?: boolean; ctrlKey?: boolean } = {}) => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

test("Mac and iOS platforms are Apple; Windows, Linux and Android are not", () => {
  expect(isApplePlatform("macOS")).toBe(true);
  expect(isApplePlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBe(true);
  expect(isApplePlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe(true);
  expect(isApplePlatform("Windows")).toBe(false);
  expect(isApplePlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe(false);
  expect(isApplePlatform("Linux")).toBe(false);
  expect(isApplePlatform("Mozilla/5.0 (Linux; Android 14)")).toBe(false);
});

test("on a Mac only ⌘K opens the command menu", () => {
  expect(isCommandMenuShortcut(key("k", { metaKey: true }), true)).toBe(true);
  expect(isCommandMenuShortcut(key("K", { metaKey: true }), true)).toBe(true);
  expect(isCommandMenuShortcut(key("k", { ctrlKey: true }), true)).toBe(false);
});

test("elsewhere only Ctrl+K opens the command menu", () => {
  expect(isCommandMenuShortcut(key("k", { ctrlKey: true }), false)).toBe(true);
  expect(isCommandMenuShortcut(key("k", { metaKey: true }), false)).toBe(false);
});

test("other keys, missing keys, and extra modifiers do not", () => {
  expect(isCommandMenuShortcut(key("j", { metaKey: true }), true)).toBe(false);
  expect(isCommandMenuShortcut(key("k"), true)).toBe(false);
  expect(isCommandMenuShortcut({ ...key("k", { ctrlKey: true }), shiftKey: true }, false)).toBe(
    false,
  );
  expect(
    isCommandMenuShortcut(
      {
        key: undefined as unknown as string,
        metaKey: true,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
      },
      true,
    ),
  ).toBe(false);
});
