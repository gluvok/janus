import { CircleMinusIcon } from "@hugeicons/core-free-icons";
import type { GuidebookSection } from "./types";
import { Steps } from "../primitives";

export const voidSection: GuidebookSection = {
  id: "void",
  title: "Voiding a record",
  icon: CircleMinusIcon,
  content: (
    <Steps>
      <li>
        A void record stays in the tables but no longer counts on the home page and its slip
        can&apos;t be downloaded.
      </li>
      <li>Admins and managers can void. Operators cannot.</li>
      <li>
        An entry that belongs to a weighment can&apos;t be voided on its own. Void the weighment
        instead, which voids both of its entries.
      </li>
      <li>
        A split weighment can&apos;t be voided. Void its entries, or the weighments they are in now,
        instead.
      </li>
      <li>Voiding is permanent, and a reason is required.</li>
      <li>
        A plate correction that matches two readings with equal weights also makes a void weighment
        and voids both of its entries, because neither reading is the heavier one.
      </li>
    </Steps>
  ),
};
