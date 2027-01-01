import {
  Agreement01Icon,
  Certificate01Icon,
  ChartIncreaseIcon,
  Factory01Icon,
  Invoice01Icon,
  Key01Icon,
  Logout03Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { appIcons, type AppIcon } from "@/lib/icons";
import type { LetterKind } from "../letters/letters-step";

export type AdminTaskId =
  | "new-factory"
  | "add-centers"
  | "factory-access"
  | "support"
  | "quote"
  | LetterKind;

interface AdminTask {
  id: AdminTaskId;
  title: string;
  icon: AppIcon;
  description: string;
  width: "max-w-lg" | "max-w-2xl" | "max-w-5xl";
  letterKind?: LetterKind;
}

const letter = (
  id: LetterKind,
  title: string,
  icon: AppIcon,
  width: AdminTask["width"],
  purpose: string,
): AdminTask => ({
  id,
  title,
  icon,
  description: `${purpose} It isn’t saved, so keep the downloaded PDF.`,
  width,
  letterKind: id,
});

export const FIRST_TASK: AdminTask = {
  id: "new-factory",
  title: "New Factory",
  icon: Factory01Icon,
  description: "Creates the factory, its admin user, and its centers.",
  width: "max-w-lg",
};

export const ADMIN_TASK_GROUPS: Array<{ label: string; tasks: AdminTask[] }> = [
  {
    label: "Factories",
    tasks: [
      FIRST_TASK,
      {
        id: "add-centers",
        title: "Add Centers",
        icon: PlusSignIcon,
        description: "Adds centers to an existing factory, numbered after its current ones.",
        width: "max-w-lg",
      },
      {
        id: "factory-access",
        title: "Factory Access",
        icon: Key01Icon,
        description: "Sets a new admin password, demotes an admin, or issues a new API key.",
        width: "max-w-lg",
      },
    ],
  },
  {
    label: "Support",
    tasks: [
      {
        id: "support",
        title: "Support",
        icon: appIcons.support,
        description: "Messages that staff sent from the Support dialog, newest first.",
        width: "max-w-2xl",
      },
    ],
  },
  {
    label: "Quote",
    tasks: [
      {
        id: "quote",
        title: "Quote",
        icon: Invoice01Icon,
        description: "Makes a quotation. It isn’t saved, so keep the downloaded PDF.",
        width: "max-w-5xl",
      },
    ],
  },
  {
    label: "Letters",
    tasks: [
      letter(
        "offer",
        "Offer",
        Agreement01Icon,
        "max-w-5xl",
        "Offers a job, with the terms and salary breakup.",
      ),
      letter(
        "hike",
        "Hike",
        ChartIncreaseIcon,
        "max-w-5xl",
        "Tells someone their new salary and its breakup.",
      ),
      letter(
        "relieving",
        "Relieving",
        Logout03Icon,
        "max-w-2xl",
        "Confirms a resignation and the last day.",
      ),
      letter(
        "experience",
        "Experience",
        Certificate01Icon,
        "max-w-2xl",
        "Certifies how long someone worked.",
      ),
    ],
  },
];

export const ADMIN_TASKS: AdminTask[] = ADMIN_TASK_GROUPS.flatMap((group) => group.tasks);

export const ADMIN_TASK_IDS: AdminTaskId[] = ADMIN_TASKS.map((task) => task.id);
