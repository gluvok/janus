import { appIcons } from "@/lib/icons";
import type { GuidebookSection } from "./types";
import { Steps, Term } from "../primitives";

export const entriesSection: GuidebookSection = {
  id: "entries",
  title: "Entries",
  icon: appIcons.entries,
  content: (
    <Steps>
      <li>
        An <Term>entry</Term> is one reading from a weighbridge: the vehicle number, the weight, the
        center where it was recorded, and up to 3 photos.
      </li>
      <li>
        The first reading for a vehicle is saved as an <Term>In</Term> entry. Its next reading is
        saved as an <Term>Out</Term> entry and paired into a weighment, unless it comes later than
        the factory’s pairing wait. It then starts a new visit as an In entry.
      </li>
      <li>
        <Term>Automatic</Term> entries come from the weighbridge hardware. <Term>Manual</Term>{" "}
        entries are entered by staff.
      </li>
    </Steps>
  ),
};
