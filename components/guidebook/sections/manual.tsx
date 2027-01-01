import { PlusSignIcon } from "@hugeicons/core-free-icons";
import type { GuidebookSection } from "./types";
import { Steps, Term } from "../primitives";

export const manualSection: GuidebookSection = {
  id: "manual",
  title: "Adding Manual Records",
  icon: PlusSignIcon,
  content: (
    <Steps>
      <li>
        <Term>Add Manual Entry</Term> records one reading. If that vehicle’s latest manual entry is
        still unpaired, and within the factory’s pairing wait if it has one, the new reading becomes
        its Out entry and creates the weighment automatically. Otherwise it saves as an In entry.
      </li>
      <li>
        <Term>Add Manual Weighment</Term> records both readings together. Both In and Out are
        required. If that vehicle has an unpaired manual entry its next reading would pair with,
        nothing is saved the first time and Mesto names the entry. Add it again to save the
        weighment separately and leave that entry unpaired.
      </li>
      <li>
        Each reading takes up to 3 photos. Your device compresses them before upload so each ends up
        under 1{"\u00A0"}MB.
      </li>
      <li>Every role can add manual records.</li>
    </Steps>
  ),
};
