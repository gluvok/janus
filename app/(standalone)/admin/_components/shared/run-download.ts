import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/http";

/**
 * Runs a download whose PDF code is imported on demand: it is heavy, so it loads with the first
 * document and not with the panel. The job toasts its own failures, so this covers the import.
 */
export async function runDownload(download: () => Promise<void>): Promise<void> {
  try {
    await download();
  } catch (err: unknown) {
    toast.add({
      type: "error",
      title: "Download Failed",
      description: getErrorMessage(
        err,
        "Failed to prepare the document. Try downloading it again.",
      ),
    });
  }
}
