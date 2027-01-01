import { useDebounce } from "@/hooks/use-debounce";

/** Tells screen readers `text` once it has stopped changing, not on every digit typed. */
export function SettledStatus({ text }: { text: string }) {
  return <output className="sr-only">{useDebounce(text, 1000)}</output>;
}
