import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/utils";

export async function runPdfPrintJob({
  preparingDescription,
  readyDescription,
  errorFallback,
  render,
}: {
  preparingDescription: string;
  readyDescription: string;
  errorFallback: string;
  render: () => Promise<void>;
}): Promise<void> {
  toast.add({
    type: "info",
    title: "Preparing Slip",
    description: preparingDescription,
  });

  try {
    await render();
    toast.add({
      type: "success",
      title: "Slip Downloaded",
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
