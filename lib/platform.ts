/** Apple devices use ⌘ for shortcuts; everything else uses Ctrl. */
export function isApplePlatform(platform: string): boolean {
  return /Mac|iPhone|iPad|iPod/i.test(platform);
}

/**
 * Whether this browser runs on an Apple device. Pages render only in the browser, after
 * BootingScreen, so this is known by the time anything reads it.
 */
export const isApple =
  typeof navigator !== "undefined" &&
  isApplePlatform(
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
      navigator.userAgent,
  );

/** The command menu’s shortcut: ⌘K on Apple devices, Ctrl+K elsewhere, never the other one. */
export function isCommandMenuShortcut(
  event: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">,
  apple: boolean = isApple,
): boolean {
  if (
    typeof event.key !== "string" ||
    event.key.toLowerCase() !== "k" ||
    event.altKey ||
    event.shiftKey
  ) {
    return false;
  }
  return apple ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
}
