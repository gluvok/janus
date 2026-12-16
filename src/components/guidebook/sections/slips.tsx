import { PrinterIcon } from "@hugeicons/core-free-icons";
import type { GuidebookSection } from "./types";
import { Steps, Term } from "../primitives";

export const slipsSection: GuidebookSection = {
  id: "slips",
  title: "Printing slips",
  icon: PrinterIcon,
  content: (
    <Steps>
      <li>
        <Term>Print PDF</Term> is in a row&apos;s actions and beside the vehicle number in its
        details.
      </li>
      <li>On the Weighments page, tick several rows to print their slips together.</li>
      <li>Slips can&apos;t be printed for void records.</li>
      <li>An admin chooses how many photos sit in each row of a slip under Settings.</li>
    </Steps>
  ),
};
