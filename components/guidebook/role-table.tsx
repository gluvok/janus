import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { RBAC_MATRIX, type PlateEditPolicy } from "@/lib/rbac";
import { ROLE_META } from "@/lib/roles";
import { USER_ROLES, type UserRole } from "@/lib/schemas/users";

const PLATE_POLICY_LABELS: Record<PlateEditPolicy, string> = {
  multiple: "Any number of times",
  once: "Once per record",
  none: "No",
};

/** "Yes" or "No" per role; `yes` words a role's "Yes" more precisely. */
const yesNo = (allowed: readonly UserRole[], yes: Partial<Record<UserRole, string>> = {}) =>
  USER_ROLES.map((role) => (allowed.includes(role) ? (yes[role] ?? "Yes") : "No"));

// Read from the RBAC matrix, so the guidebook can't drift from what the app enforces.
const ROLE_ROWS: Array<[action: string, ...perRole: string[]]> = [
  [
    "Correct a plate (automatic records)",
    ...USER_ROLES.map(
      (role) => PLATE_POLICY_LABELS[RBAC_MATRIX.weighments.correctPlate.automatic[role]],
    ),
  ],
  ["Mark a record as void", ...yesNo(RBAC_MATRIX.weighments.void)],
  ["Rename a center", ...yesNo(RBAC_MATRIX.centers.update)],
  // The matrix can't say that admins leave other admins' accounts alone.
  [
    "Add, edit and remove users",
    ...yesNo(RBAC_MATRIX.users.manage, { admin: "Yes, except other admins" }),
  ],
  ["Change factory settings", ...yesNo(RBAC_MATRIX.factories.update)],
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
              <TableHead key={role} className="h-8 text-xs">
                {ROLE_META[role].label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {ROLE_ROWS.map(([action, ...roles]) => (
            <TableRow key={action}>
              <TableHead scope="row" className="h-auto p-2 whitespace-normal">
                {action}
              </TableHead>
              {roles.map((allowed, index) => (
                <TableCell
                  key={index}
                  className={cn(
                    "whitespace-normal",
                    allowed === "No" ? "text-muted-foreground" : "text-foreground",
                  )}
                >
                  {allowed}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
