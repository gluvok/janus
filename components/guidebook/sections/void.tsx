import { CircleMinusIcon } from "@hugeicons/core-free-icons";
import type { GuidebookSection } from "./types";
import { Steps } from "../primitives";

export const voidSection: GuidebookSection = {
  id: "void",
  title: "Voiding a Record",
  icon: CircleMinusIcon,
  content: (
    <Steps>
      <li>
        A void record stays in the tables, but no longer counts on Home and its slip can’t be
        downloaded.
      </li>
      <li>Administrators and managers can void records. Operators can’t.</li>
      <li>
        An entry that belongs to a weighment can’t be voided on its own. Void the weighment instead,
        which voids both of its entries.
      </li>
      <li>
        A split weighment can’t be voided. Void its entries, or the weighments they’re in now,
        instead.
      </li>
      <li>Voiding is permanent, and a reason is required.</li>
      <li>
        If a vehicle’s two manual readings weigh the same, the weighment and both entries are voided
        automatically. No change is listed, because nobody made it. Automatic readings of the same
        weight are left unpaired instead.
      </li>
    </Steps>
  ),
};
