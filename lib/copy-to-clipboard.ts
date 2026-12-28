import { toast } from "@/components/ui/toast";

/** Copies `text` to the clipboard and reports the outcome in a toast. */
export async function copyToClipboard(text: string, label: string): Promise<boolean> {
  try {
    // Undefined outside a secure context (e.g. plain http on a LAN address).
    await navigator.clipboard.writeText(text);
  } catch {
    toast.add({
      type: "error",
      title: "Couldn’t Copy",
      description: `${label} could not be copied. Copy it by hand instead.`,
    });
    return false;
  }
  toast.add({
    type: "success",
    title: "Copied to Clipboard",
    description: `${label} copied.`,
  });
  return true;
}
