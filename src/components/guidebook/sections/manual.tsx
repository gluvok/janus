import { PlusSignIcon } from "@hugeicons/core-free-icons";
import type { GuidebookSection } from "./types";
import { Steps, Term } from "../primitives";

export const manualSection: GuidebookSection = {
  id: "manual",
  title: "Adding manual records",
  icon: PlusSignIcon,
  content: (
    <Steps>
      <li>
        <Term>Add Manual Entry</Term> records one reading. If that vehicle&apos;s latest manual
        entry is still unpaired, the new reading becomes its Out entry and the weighment is created
        for you. Otherwise it is saved as an In entry.
      </li>
      <li>
        <Term>Add Manual Weighment</Term> records both readings together. In and Out are both
        required.
      </li>
      <li>
        Each reading takes up to three photos. They are shrunk on your device before upload, and
        each must end up under 1 MB. Photos are stored and served by Janus itself.
      </li>
      <li>Every role can add manual records.</li>
    </Steps>
  ),
};
