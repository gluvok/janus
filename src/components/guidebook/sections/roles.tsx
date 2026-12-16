import { UserGroupIcon } from "@hugeicons/core-free-icons";
import type { GuidebookSection } from "./types";
import { RoleTable } from "../role-table";

export const rolesSection: GuidebookSection = {
  id: "roles",
  title: "What each role can do",
  icon: UserGroupIcon,
  content: <RoleTable />,
};
