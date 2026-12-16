import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "cn";
import { hasRoleAccess, RBAC_MATRIX, type PlateEditPolicy } from "@/lib/rbac";
import { USER_ROLES, type UserRole } from "@/schemas/users";

const POLICY_LABEL: Record<PlateEditPolicy, string> = {
  multiple: "Any number of times",
  once: "Once per record",
  none: "No",
};

const yesNo = (allowed: readonly UserRole[], role: UserRole) =>
  hasRoleAccess(role, allowed) ? "Yes" : "No";

// Every cell reads RBAC_MATRIX, so the table can't drift from what the server enforces.
const ROLE_ROWS: Array<{ action: string; cell: (role: UserRole) => string }> = [
  {
    action: "Correct a plate (automatic records)",
    cell: (role) => POLICY_LABEL[RBAC_MATRIX.weighments.correctPlate.automatic[role]],
  },
  {
    action: "Mark a record as void",
    cell: (role) => yesNo(RBAC_MATRIX.weighments.void, role),
  },
  {
    action: "Add manual entries and weighments",
    cell: (role) => yesNo(RBAC_MATRIX.weighments.createManual, role),
  },
  {
    action: "Rename a center",
    cell: (role) => yesNo(RBAC_MATRIX.centers.update, role),
  },
  {
    action: "Add, edit and remove users",
    // An admin manages everyone but other admins (getUserRowPermissions).
    cell: (role) =>
      hasRoleAccess(role, RBAC_MATRIX.users.manage) ? "Yes, except other admins" : "No",
  },
  {
    action: "Change factory settings",
    cell: (role) => yesNo(RBAC_MATRIX.factories.update, role),
  },
];

/** Who may do what, one row per action and a column per role. */
export function RoleTable() {
  return (
    <div className="overflow-x-auto rounded-lg border border-border/75">
      <Table className="text-xs">
        <TableHeader>
          <TableRow>
            <TableHead className="h-8 text-xs">Action</TableHead>
            {USER_ROLES.map((role) => (
              <TableHead key={role} className="h-8 text-xs capitalize">
                {role}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {ROLE_ROWS.map(({ action, cell }) => (
            <TableRow key={action}>
              <TableCell className="font-medium whitespace-normal text-foreground">
                {action}
              </TableCell>
              {USER_ROLES.map((role) => {
                const allowed = cell(role);
                return (
                  <TableCell
                    key={role}
                    className={cn(
                      "whitespace-normal",
                      allowed === "No" ? "text-muted-foreground" : "text-foreground",
                    )}
                  >
                    {allowed}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
