import { UserGroupIcon } from "@hugeicons/core-free-icons";
import type { GuidebookSection } from "./types";
import { RoleTable } from "../role-table";

export const rolesSection: GuidebookSection = {
  id: "roles",
  title: "What Each Role Can Do",
  icon: UserGroupIcon,
  content: <RoleTable />,
};
