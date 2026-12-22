import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/utils";

export async function runPdfPrintJob({
  documentName = "Slip",
  preparingDescription,
  readyDescription,
  errorFallback,
  render,
}: {
  /** What is downloaded, in the toast titles. */
  documentName?: string;
  preparingDescription: string;
  readyDescription: string;
  errorFallback: string;
  render: () => Promise<void>;
}): Promise<void> {
  toast.add({
    type: "info",
    title: `Preparing ${documentName}`,
    description: preparingDescription,
  });

  try {
    await render();
    toast.add({
      type: "success",
      title: `${documentName} Downloaded`,
      description: readyDescription,
    });
  } catch (err) {
    toast.add({
      type: "error",
      title: "Download Failed",
      description: getErrorMessage(err, errorFallback),
    });
  }
}
