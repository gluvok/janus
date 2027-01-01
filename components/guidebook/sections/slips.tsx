import { Download01Icon } from "@hugeicons/core-free-icons";
import type { GuidebookSection } from "./types";
import { Steps, Term } from "../primitives";

export const slipsSection: GuidebookSection = {
  id: "slips",
  title: "Downloading Slips",
  icon: Download01Icon,
  content: (
    <Steps>
      <li>
        <Term>Download PDF</Term> is in a row’s actions and beside the vehicle number in its
        details.
      </li>
      <li>
        On the Entries and Weighments pages, select several rows to download their slips as one PDF.
      </li>
      <li>Slips can’t be downloaded for void records or split weighments.</li>
      <li>An administrator chooses how many photos sit in each row of a slip under Settings.</li>
    </Steps>
  ),
};
