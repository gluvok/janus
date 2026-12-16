// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useForm, FormProvider, type UseFormReturn } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";

import { RoleBadge } from "@/components/badges/role-badge";
import { ChangeList } from "@/components/changes/change-list";
import { UnavailableActionDialog } from "@/components/dialogs/unavailable-action-dialog";
import * as forms from "@/components/forms";
import { FormField, setFormServerError } from "@/components/forms";
import { PasswordField } from "@/components/forms/user-fields";
import { appIcons } from "@/lib/icons";
import { ROLE_META } from "@/lib/roles";
import { USER_ROLES } from "@/schemas/users";
import type { RecordChange } from "@/schemas/changes";

const ACTOR = {
  actor_id: "7f0e4c1a-2b1d-4f6e-9a55-0c2d1e3f4a5b",
  actor_name: "Asha Rao",
  actor_username: "asha",
  actor_role: "manager",
} as const;

const CHANGES: RecordChange[] = [
  {
    id: 2,
    entry_id: 11,
    weighment_id: 5,
    new_weighment_id: null,
    action: "plate_correction",
    entry_type: "in",
    old_vehicle_number: "MH12AB1234",
    new_vehicle_number: "MH12AB1235",
    reason: "Plate misread by the camera",
    created_at: "2026-01-02T10:00:00.000Z",
    ...ACTOR,
  },
  {
    id: 1,
    entry_id: 12,
    weighment_id: 5,
    new_weighment_id: null,
    action: "void",
    entry_type: "out",
    old_vehicle_number: null,
    new_vehicle_number: null,
    reason: "Truck left before weighing",
    created_at: "2026-01-01T10:00:00.000Z",
    ...ACTOR,
  },
];

describe("UnavailableActionDialog", () => {
  it("shows its reason text and closes through Understood", () => {
    const onOpenChange = vi.fn();
    render(
      <UnavailableActionDialog
        open
        onOpenChange={onOpenChange}
        icon={appIcons.entries}
        title="Void unavailable"
        description="Only entries that are not already void can be voided."
      />,
    );

    expect(screen.getByText("Void unavailable")).toBeTruthy();
    expect(screen.getByText("Only entries that are not already void can be voided.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Understood" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

function FieldHarness({ error }: { error?: string }) {
  const form = useForm<{ name: string }>({
    defaultValues: { name: "" },
    errors: error ? { name: { type: "required", message: error } } : undefined,
  });
  return (
    <FormField control={form.control} name="name" label="Full Name">
      {(field) => <input {...field} />}
    </FormField>
  );
}

describe("FormField", () => {
  it("renders the field error and links it to the control", () => {
    render(<FieldHarness error="Name is required." />);

    const input = screen.getByLabelText(/Full Name/);
    const alert = screen.getByText("Name is required.");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe(alert.closest("[id]")?.id);
  });

  it("renders no error when the field is valid", () => {
    render(<FieldHarness />);

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText(/Full Name/).getAttribute("aria-invalid")).toBe("false");
  });
});

describe("ChangeList", () => {
  it("renders one row per change with action and entry-type badges", () => {
    render(<ChangeList changes={CHANGES} />);

    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);

    const [correction, voided] = rows;
    expect(within(correction).getByText("Plate correction")).toBeTruthy();
    expect(within(correction).getByText("In")).toBeTruthy();
    expect(within(correction).getByText("Entry #11")).toBeTruthy();
    expect(within(correction).getByText("MH12AB1234")).toBeTruthy();
    expect(within(correction).getByText("MH12AB1235")).toBeTruthy();
    expect(within(correction).getByText("Plate misread by the camera")).toBeTruthy();

    expect(within(voided).getByText("Void")).toBeTruthy();
    expect(within(voided).getByText("Out")).toBeTruthy();
    expect(within(voided).getByText("Entry #12")).toBeTruthy();
    expect(within(voided).getByText("Truck left before weighing")).toBeTruthy();
    expect(within(voided).getByText("@asha")).toBeTruthy();
  });
});

describe("RoleBadge", () => {
  it.each(USER_ROLES)("renders the label for %s", (role) => {
    render(<RoleBadge role={role} />);
    expect(screen.getByText(ROLE_META[role].label)).toBeTruthy();
  });

  it("uses three distinct labels", () => {
    expect(new Set(USER_ROLES.map((role) => ROLE_META[role].label)).size).toBe(3);
  });
});

describe("forms barrel", () => {
  it("keeps the migration's seven re-exports", () => {
    for (const name of [
      "FormRequiredNotice",
      "setFormServerError",
      "FormRootError",
      "FormField",
      "CharacterCount",
      "DialogActionFooter",
      "ReasonField",
      "VehicleNumberField",
      "SubmitButton",
    ]) {
      expect(forms).toHaveProperty(name);
    }
  });

  it("setFormServerError stores the server's own message, else the fallback", () => {
    const setError = vi.fn() as unknown as UseFormReturn<{ a: string }>["setError"];
    const serverError = Object.assign(new Error("x"), { data: { error: "Username taken." } });

    expect(setFormServerError(setError, serverError, "Failed.")).toBe("Username taken.");
    expect(setFormServerError(setError, "not an error", "Failed.")).toBe("Failed.");
    expect(setError).toHaveBeenCalledWith("root.serverError", {
      type: "server",
      message: "Username taken.",
    });
  });
});

describe("user-fields passwords", () => {
  it("never trims what is typed", () => {
    type Values = { name: string; username: string; password?: string };
    let form!: UseFormReturn<Values>;
    function Harness() {
      form = useForm<Values>({ defaultValues: { name: "", username: "", password: "" } });
      return (
        <FormProvider {...form}>
          <PasswordField />
        </FormProvider>
      );
    }
    render(<Harness />);

    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "  pass word  " } });

    expect(form.getValues("password")).toBe("  pass word  ");
  });
});
