import { appIcons } from "@/lib/icons";
import type { GuidebookSection } from "./types";
import { Steps, Term } from "../primitives";

export const weighmentsSection: GuidebookSection = {
  id: "weighments",
  title: "Weighments",
  icon: appIcons.weighments,
  content: (
    <Steps>
      <li>
        A <Term>weighment</Term> pairs 2 entries for the same vehicle. The first reading is its In
        entry and the second is its Out entry.
      </li>
      <li>
        <Term>Gross</Term> is the heavier reading, <Term>tare</Term> is the lighter one, and{" "}
        <Term>net</Term> is the difference between them.
      </li>
      <li>
        <Term>Inbound</Term> means the vehicle arrived heavier, so it delivered material.{" "}
        <Term>Outbound</Term> means it left heavier, so it took material away.
      </li>
      <li>
        <Term>Split</Term> marks an automatic weighment whose pair was broken by a plate correction
        on one of its entries, or on another reading of the same vehicle. It stays with the plate it
        had, but its slip can’t be downloaded and it can’t be corrected or voided.
      </li>
      <li>
        Switch between <Term>Automatic</Term> (from weighbridge hardware) and <Term>Manual</Term>{" "}
        (entered by staff) with the control at the top of the Weighments, Entries, and Changes
        pages.
      </li>
    </Steps>
  ),
};
