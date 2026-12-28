import { appIcons } from "@/lib/icons";
import type { GuidebookSection } from "./types";
import { Steps, Term } from "../primitives";

export const findingSection: GuidebookSection = {
  id: "finding",
  title: "Finding a Record",
  icon: appIcons.search,
  content: (
    <Steps>
      <li>
        <Term>Search</Term> matches the vehicle number, center, creator, and record numbers.
      </li>
      <li>
        <Term>Pick a Date</Term> limits the table to one day or a range of days.
      </li>
      <li>
        The filters beside it narrow by type, center, and creator. Each accepts several values at
        once.
      </li>
      <li>
        Sort from a column’s header. When 2 or more sorts are active, they appear as chips you can
        drag to change their order.
      </li>
      <li>
        <Term>Columns</Term> shows or hides columns. Your filters, sorts, and columns are saved on
        this device.
      </li>
      <li>The eye icon on a row opens its details. The three dots open its actions.</li>
    </Steps>
  ),
};
