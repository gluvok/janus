// @vitest-environment jsdom
import type * as React from "react";
import { act, fireEvent, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import {
  DeleteUsersDialog,
  type DeleteTarget,
} from "@/app/(dashboard)/users/_components/delete-users-dialog";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import type { UserRow } from "@/lib/schemas/users";
import { renderWithClient } from "./helpers/query-client.tsx";

vi.mock("@/lib/http", () => ({ http: { delete: vi.fn() } }));

// jsdom runs no exit animation, so the real dialogs unmount at once. These stand-ins stay in
// the DOM while closed, showing what the dialog would still display during its exit animation.
function StandInDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
}) {
  return (
    <section aria-label="Dialog" data-open={props.open}>
      <h2>{props.title}</h2>
      <p>{props.description}</p>
      <button type="button" onClick={() => props.onOpenChange(false)}>
        Close
      </button>
    </section>
  );
}
vi.mock("@/components/dialogs/confirm-action-dialog", () => ({
  ConfirmActionDialog: StandInDialog,
}));
vi.mock("@/components/dialogs/unavailable-action-dialog", () => ({
  UnavailableActionDialog: StandInDialog,
}));

const user = (id: number, username: string) =>
  ({ id, username, name: username, role: "manager", is_linked: false }) as UserRow;

function Harness({ target }: { target: DeleteTarget }) {
  const dialog = useRetainedDialog<DeleteTarget>();
  return (
    <>
      <button type="button" onClick={() => dialog.show(target)}>
        Open
      </button>
      {dialog.value && (
        <DeleteUsersDialog
          open={dialog.open}
          onOpenChange={dialog.setOpen}
          target={dialog.value}
          onSuccess={() => {}}
        />
      )}
    </>
  );
}

async function openThenClose() {
  await act(async () => fireEvent.click(screen.getByText("Open")));
  expect(screen.getByLabelText("Dialog").dataset.open).toBe("true");
  await act(async () => fireEvent.click(screen.getByText("Close")));
  const dialog = screen.getByLabelText("Dialog");
  expect(dialog.dataset.open).toBe("false");
  return dialog;
}

test("deleting one user keeps its name in the dialog while it closes", async () => {
  renderWithClient(<Harness target={{ kind: "single", user: user(2, "op2") }} />);
  const dialog = await openThenClose();
  expect(dialog.textContent).toContain('Are you sure you want to delete "op2" (@op2)?');
});

test("a selection keeps its count in the dialog while it closes", async () => {
  renderWithClient(
    <Harness
      target={{ kind: "selection", users: [user(2, "op2"), user(3, "op3")], blocked: [] }}
    />,
  );
  const dialog = await openThenClose();
  expect(dialog.querySelector("h2")?.textContent).toBe("Delete 2 Users");
});

test("the note for one blocked account doesn't flip to 'None of' while it closes", async () => {
  renderWithClient(
    <Harness
      target={{
        kind: "selection",
        users: [],
        blocked: [{ user: user(1, "admin1"), reason: "You" }],
      }}
    />,
  );
  const dialog = await openThenClose();
  expect(dialog.textContent).toContain("The selected account can't be deleted.");
});
