// @vitest-environment jsdom
import type * as React from "react";
import { useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SentIcon } from "@hugeicons/core-free-icons";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { DialogSubmitButtons } from "@/components/dialogs/dialog-submit-footer";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import { AccountDialog } from "@/components/layout/dialogs/account/account-dialog";
import { SupportDialog } from "@/components/layout/dialogs/support-dialog";
import { CorrectPlateDialogShell } from "@/components/records/plate/correct-plate-dialog";
import { VoidRecordDialog } from "@/components/records/void/void-record-dialog";
import { http } from "@/lib/http";
import { useUserStore } from "@/stores/use-user-store";
import { apiError } from "./helpers/api-error.ts";
import { renderWithClient } from "./helpers/query-client.tsx";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

interface OpenProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Stands in for every dialog's request. It stays pending until the test settles it. */
const save = vi.fn();
let succeed = () => {};
let fail = (_status?: number) => {};
/** Fetches the void and plate dialogs' table again. */
const refresh = vi.fn();

beforeEach(() => {
  refresh.mockReset();
  save.mockReset().mockImplementation(
    () =>
      new Promise((resolve, reject) => {
        succeed = () => resolve({ data: { data: sampleUser } });
        fail = (status) => reject(apiError({ error: "Server is down." }, status));
      }),
  );
  vi.spyOn(http, "post").mockImplementation(save);
  vi.spyOn(http, "patch").mockImplementation(save);
  // The account dialog reads the profile before it shows its form.
  vi.spyOn(http, "get").mockResolvedValue({
    data: { data: { user: sampleUser, factory: sampleFactory } },
  });
});

function Harness({ children }: { children: (props: OpenProps) => React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return children({ open, onOpenChange: setOpen });
}

const DIALOGS: {
  name: string;
  dialog: (props: OpenProps) => React.ReactNode;
  values: [label: RegExp, value: string][];
  submitLabel: string;
}[] = [
  {
    name: "a FormDialogShell form",
    dialog: (props) => <SupportDialog {...props} />,
    values: [[/^Message/, "The tare weight on weighment 37 is wrong."]],
    submitLabel: "Send Request",
  },
  {
    name: "the void dialog",
    dialog: (props) => (
      <VoidRecordDialog
        {...props}
        recordLabel="Entry #12"
        description="It stays in the table."
        endpoint="/api/entries/manual/void"
        recordId={12}
        successDescription="Entry #12 is void."
        onSuccess={refresh}
      />
    ),
    values: [[/^Reason/, "Duplicate reading of the same truck."]],
    submitLabel: "Mark as Void",
  },
  {
    name: "the plate dialog",
    dialog: (props) => (
      <CorrectPlateDialogShell
        {...props}
        currentPlate="MH12AB1234"
        description="Update the plate of Entry #12."
        policy="multiple"
        onSubmitPlate={save}
        onConflict={refresh}
      />
    ),
    values: [
      [/^New Vehicle Number/, "MH12AB1235"],
      [/^Reason/, "Camera misread the last digit."],
    ],
    submitLabel: "Update Plate",
  },
  {
    name: "the account dialog",
    dialog: (props) => <AccountDialog {...props} />,
    values: [[/^Full Name/, "Jane Smith"]],
    submitLabel: "Save Changes",
  },
];

const pressEscape = () =>
  act(async () => fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" }));
const clickClose = () =>
  act(async () => fireEvent.click(screen.getByRole("button", { name: "Close" })));

async function submitDialog({ dialog, values, submitLabel }: (typeof DIALOGS)[number]) {
  renderWithClient(<Harness>{dialog}</Harness>);
  for (const [label, value] of values) {
    fireEvent.change(await screen.findByLabelText(label), { target: { value } });
  }
  const button = within(screen.getByRole("dialog")).getByRole("button", { name: submitLabel });
  await waitFor(() => expect(button).toHaveProperty("disabled", false));
  await act(async () => fireEvent.click(button));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
}

describe.each(DIALOGS)("$name", (config) => {
  const { dialog, values } = config;
  const submit = () => submitDialog(config);

  test.each([
    ["Escape", pressEscape],
    ["the close button", clickClose],
  ])("%s leaves it open while the save runs, and the save then closes it", async (_, dismiss) => {
    await submit();

    await dismiss();
    expect(screen.queryByRole("dialog")).not.toBeNull();

    await act(async () => succeed());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  test("stays open when the save fails, and asks before discarding unsaved edits on close", async () => {
    await submit();
    await pressEscape();

    await act(async () => fail());
    expect(screen.getByRole("dialog").textContent).toContain("Server is down.");

    await pressEscape();
    const discard = await screen.findByRole("dialog", { name: "Discard Unsaved Changes?" });
    await act(async () =>
      fireEvent.click(within(discard).getByRole("button", { name: "Discard Changes" })),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  test("Cancel closes immediately without asking to discard unsaved edits", async () => {
    renderWithClient(<Harness>{dialog}</Harness>);
    for (const [label, value] of values) {
      fireEvent.change(await screen.findByLabelText(label), { target: { value } });
    }

    await act(async () =>
      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" })),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByRole("dialog", { name: "Discard Unsaved Changes?" })).toBeNull();
  });
});

test.each(DIALOGS.filter(({ name }) => /void|plate/.test(name)))(
  "$name refreshes the table when the record has changed since, and stays open",
  async (config) => {
    await submitDialog(config);
    await act(async () => fail(409));
    expect(screen.getByRole("dialog").textContent).toContain("Server is down.");
    expect(refresh).toHaveBeenCalledTimes(1);

    save.mockClear();
    const button = screen.getByRole("button", { name: config.submitLabel });
    await act(async () => fireEvent.click(button));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    await act(async () => fail(500));
    expect(refresh).toHaveBeenCalledTimes(1);
  },
);

test("a role that may correct a plate once is told so", () => {
  useUserStore.setState({ user: { ...sampleUser, role: "manager" } });
  render(
    <CorrectPlateDialogShell
      open
      onOpenChange={() => {}}
      currentPlate="MH12AB1234"
      description="D"
      policy="once"
      onSubmitPlate={save}
      onConflict={refresh}
    />,
  );
  expect(screen.getByText(/^As a Manager, you can only edit this plate once\./)).not.toBeNull();
  useUserStore.setState({ user: null });
});

// The Settings form holds the confirm dialog for a new API key, which has its own submit.
test("one submit ending does not free a dialog where another still runs", async () => {
  const onOpenChange = vi.fn();
  const shell = (first: boolean, second: boolean) => (
    <FormDialogShell open onOpenChange={onOpenChange} title="T" description="D" icon={SentIcon}>
      {[first, second].map((isSubmitting, index) => (
        <DialogSubmitButtons
          key={index}
          onCancel={() => {}}
          isSubmitting={isSubmitting}
          submitLabel="Save"
          submitIcon={SentIcon}
        />
      ))}
    </FormDialogShell>
  );
  const { rerender } = render(shell(true, true));

  rerender(shell(false, true));
  await pressEscape();
  expect(onOpenChange).not.toHaveBeenCalled();

  rerender(shell(false, false));
  await pressEscape();
  expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);
});
