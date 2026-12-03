import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

const ROLE_ROWS: Array<[action: string, admin: string, manager: string, operator: string]> = [
  [
    "Correct a plate (automatic records)",
    "Any number of times",
    "Once per record",
    "Once per record",
  ],
  ["Mark a record as void", "Yes", "Yes", "No"],
  ["Rename a center", "Yes", "No", "No"],
  ["Add, edit and remove users", "Yes, except other admins", "No", "No"],
  ["Change factory settings", "Yes", "No", "No"],
];

/** Who may do what, one row per action and a column per role. */
export function RoleTable() {
  return (
    <div className="overflow-x-auto rounded-lg border border-border/75">
      <Table className="text-xs">
        <TableHeader>
          <TableRow>
            <TableHead className="h-8 text-xs">Action</TableHead>
            <TableHead className="h-8 text-xs">Admin</TableHead>
            <TableHead className="h-8 text-xs">Manager</TableHead>
            <TableHead className="h-8 text-xs">Operator</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ROLE_ROWS.map(([action, ...roles]) => (
            <TableRow key={action}>
              <TableCell className="font-medium whitespace-normal text-foreground">
                {action}
              </TableCell>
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
