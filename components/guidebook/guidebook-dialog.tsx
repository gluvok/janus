"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  CircleMinusIcon,
  Edit01Icon,
  PlusSignIcon,
  PrinterIcon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import { DialogIconBadge } from "@/components/form-primitives";
import { InkStroke } from "@/components/app-shell/ink";
import { appIcons } from "@/lib/icons";
import { cn } from "@/lib/utils";

function Steps({ children }: { children: React.ReactNode }) {
  return (
    <ul className="flex list-disc flex-col gap-2.5 pl-4 text-pretty marker:text-primary">
      {children}
    </ul>
  );
}

function Term({ children }: { children: React.ReactNode }) {
  return <span className="font-semibold text-foreground">{children}</span>;
}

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

const SECTIONS: Array<{
  id: string;
  title: string;
  icon: React.ComponentProps<typeof HugeiconsIcon>["icon"];
  content: React.ReactNode;
}> = [
  {
    id: "records",
    title: "Entries and weighments",
    icon: appIcons.weighments,
    content: (
      <Steps>
        <li>
          An <Term>entry</Term> is one reading from a weighbridge: the vehicle number, the weight,
          the center it was taken at and up to three photos.
        </li>
        <li>
          A <Term>weighment</Term> pairs two entries for the same vehicle. The first reading is its
          In entry and the second is its Out entry.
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
          <Term>Automatic</Term> records come from the weighbridge hardware. <Term>Manual</Term>{" "}
          records are typed in by staff. Switch between the two with the control at the top of the
          Weighments, Entries and Changelog pages.
        </li>
      </Steps>
    ),
  },
  {
    id: "finding",
    title: "Finding a record",
    icon: appIcons.search,
    content: (
      <Steps>
        <li>
          <Term>Search</Term> matches the vehicle number, center, creator and record numbers.
        </li>
        <li>
          <Term>Pick a date</Term> limits the table to one day or a range of days.
        </li>
        <li>
          The filters beside it narrow by type, center and creator. Each one accepts several values
          at once.
        </li>
        <li>
          Sort from a column&apos;s header. When two or more sorts are active they appear as chips
          you can drag to change their order.
        </li>
        <li>
          <Term>Columns</Term> shows or hides columns. Your search, filters and columns are
          remembered on this device.
        </li>
        <li>The eye icon on a row opens its details. The three dots open its actions.</li>
      </Steps>
    ),
  },
  {
    id: "manual",
    title: "Adding manual records",
    icon: PlusSignIcon,
    content: (
      <Steps>
        <li>
          <Term>Add Manual Entry</Term> records one reading. If that vehicle&apos;s latest manual
          entry is still unpaired, the new reading becomes its Out entry and the weighment is
          created for you. Otherwise it is saved as an In entry.
        </li>
        <li>
          <Term>Add Manual Weighment</Term> records both readings together. In and Out are both
          required.
        </li>
        <li>
          Each reading takes up to three photos. They are shrunk on your device before upload, and
          each must end up under 1 MB.
        </li>
        <li>Every role can add manual records.</li>
      </Steps>
    ),
  },
  {
    id: "plate",
    title: "Correcting a plate",
    icon: Edit01Icon,
    content: (
      <Steps>
        <li>
          Only automatic records can be corrected, for when the camera misreads a plate. Manual
          records cannot.
        </li>
        <li>
          Correcting an <Term>entry</Term> changes that entry alone. If it was paired, its weighment
          is removed and both entries are matched again by their plates.
        </li>
        <li>
          Correcting a <Term>weighment</Term> changes the plate on both of its entries.
        </li>
        <li>
          A reason is required and is saved to the changelog. Corrected rows are tinted in the
          tables.
        </li>
        <li>
          Managers and operators can correct a record once. After that, only an admin can change it
          again.
        </li>
        <li>A void record can&apos;t be corrected.</li>
      </Steps>
    ),
  },
  {
    id: "void",
    title: "Voiding a record",
    icon: CircleMinusIcon,
    content: (
      <Steps>
        <li>
          A void record stays in the tables but no longer counts on the home page and its slip
          can&apos;t be printed.
        </li>
        <li>Admins and managers can void. Operators cannot.</li>
        <li>
          An entry that belongs to a weighment can&apos;t be voided on its own. Void the weighment
          instead, which voids both of its entries.
        </li>
        <li>Voiding is permanent, and a reason is required.</li>
      </Steps>
    ),
  },
  {
    id: "changelog",
    title: "The changelog",
    icon: appIcons.changelog,
    content: (
      <Steps>
        <li>
          Every void and plate correction is recorded with who made it, when, the reason they gave
          and, for a correction, the old and new plate.
        </li>
        <li>
          The <Term>Changelog</Term> page lists them all. Filter by action, entry type, center or
          user.
        </li>
        <li>
          <Term>View Changelog</Term> appears in the actions of an entry or weighment that has been
          changed, and the same history sits at the bottom of its details.
        </li>
      </Steps>
    ),
  },
  {
    id: "slips",
    title: "Printing slips",
    icon: PrinterIcon,
    content: (
      <Steps>
        <li>
          <Term>Print PDF</Term> is in a row&apos;s actions and beside the vehicle number in its
          details.
        </li>
        <li>On the Weighments page, tick several rows to print their slips together.</li>
        <li>Slips can&apos;t be printed for void records.</li>
        <li>An admin chooses how many photos sit in each row of a slip under Settings.</li>
      </Steps>
    ),
  },
  {
    id: "roles",
    title: "What each role can do",
    icon: UserGroupIcon,
    content: (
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
    ),
  },
];

interface GuidebookDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** How to use Mesto, one short topic at a time. */
export function GuidebookDialog({ open, onOpenChange }: GuidebookDialogProps) {
  const [activeId, setActiveId] = React.useState(SECTIONS[0].id);
  const active = SECTIONS.find((section) => section.id === activeId) ?? SECTIONS[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(36rem,calc(100dvh-2rem))] flex-col gap-4 overflow-hidden sm:h-auto sm:max-w-3xl">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={appIcons.guidebook} />
            <DialogTitle>Guidebook</DialogTitle>
          </div>
          <DialogDescription>How to use Mesto, one topic at a time.</DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:gap-6">
          <nav
            aria-label="Guidebook topics"
            className="no-scrollbar -mx-1 flex shrink-0 gap-1 overflow-x-auto mask-r-from-90% px-1 pr-6 sm:mx-0 sm:w-48 sm:flex-col sm:overflow-visible sm:mask-none sm:px-0"
          >
            {SECTIONS.map((section) => {
              const isActive = section.id === active.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  aria-current={isActive ? "true" : undefined}
                  onClick={(event) => {
                    setActiveId(section.id);
                    event.currentTarget.scrollIntoView({ inline: "center", block: "nearest" });
                  }}
                  className={cn(
                    "flex shrink-0 cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring sm:whitespace-normal",
                    isActive
                      ? "bg-primary/10 font-semibold text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <HugeiconsIcon icon={section.icon} className="size-3.5 shrink-0" />
                  {section.title}
                </button>
              );
            })}
          </nav>

          <section
            aria-labelledby="guidebook-topic"
            className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto text-xs/relaxed text-muted-foreground sm:min-h-80"
          >
            <div className="flex items-center gap-3">
              <DialogIconBadge icon={active.icon} />
              <div className="flex flex-col gap-1">
                <h3
                  id="guidebook-topic"
                  className="font-heading text-base/tight font-semibold tracking-tight text-balance text-foreground"
                >
                  {active.title}
                </h3>
                <InkStroke className="w-16" />
              </div>
            </div>
            {active.content}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
