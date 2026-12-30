import { appIcons } from "@/lib/icons";
import type { GuidebookSection } from "./types";
import { Steps, Term } from "../primitives";

export const recordsSection: GuidebookSection = {
  id: "records",
  title: "Entries and weighments",
  icon: appIcons.weighments,
  content: (
    <Steps>
      <li>
        An <Term>entry</Term> is one reading from a weighbridge: the vehicle number, the weight, the
        center it was taken at and up to three photos.
      </li>
      <li>
        A <Term>weighment</Term> pairs two entries for the same vehicle. The first reading is its In
        entry and the second is its Out entry.
      </li>
      <li>
        <Term>Gross</Term> is the heavier reading, <Term>tare</Term> the lighter one, and{" "}
        <Term>net</Term> is the difference between them.
      </li>
      <li>
        <Term>Inbound</Term> means the vehicle arrived heavier, so it delivered material.{" "}
        <Term>Outbound</Term> means it left heavier, so it took material away.
      </li>
      <li>
        <Term>Split</Term> marks an automatic weighment whose pair was broken by a plate correction
        on one of its entries. It is kept with the plate it had, but its slip can&apos;t be
        downloaded and it can&apos;t be corrected or voided.
      </li>
      <li>
        <Term>Automatic</Term> records come from the weighbridge hardware. <Term>Manual</Term>{" "}
        records are typed in by staff. Switch between the two with the control at the top of the
        Weighments, Entries and Changes pages.
      </li>
    </Steps>
  ),
};
