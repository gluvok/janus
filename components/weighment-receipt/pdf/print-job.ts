import { toast } from "@/components/ui/toast";
import { countOf } from "@/lib/count-of";
import { getErrorMessage } from "@/lib/http";

/** Why the PDF has empty frames, for the toast. */
function blankImagesWarning(count: number) {
  const [verb, pronoun] = count === 1 ? ["is", "it"] : ["are", "them"];
  return `${countOf(count, "image")} couldn’t be loaded and ${verb} blank in this PDF. Download it again to include ${pronoun}.`;
}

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
  /** Saves the PDF and resolves to how many of its images are blank; see generateReceiptPdf. */
  render: () => Promise<number>;
}): Promise<void> {
  toast.add({
    type: "info",
    title: `Preparing ${documentName}`,
    description: preparingDescription,
  });

  try {
    const blankImages = await render();
    toast.add({
      type: blankImages > 0 ? "warning" : "success",
      title: `${documentName} Downloaded`,
      description: blankImages > 0 ? blankImagesWarning(blankImages) : readyDescription,
    });
  } catch (err) {
    toast.add({
      type: "error",
      title: "Download Failed",
      description: getErrorMessage(err, errorFallback),
    });
  }
}
