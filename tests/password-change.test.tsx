// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { afterEach, expect, test } from "vitest";
import { AccountPasswordFields } from "@/components/layout/dialogs/account/account-password-fields";
import { UserFormFields } from "@/app/(dashboard)/users/_components/dialog-primitives";

afterEach(cleanup);

function AccountHarness() {
  const form = useForm({
    defaultValues: { name: "Admin", username: "admin1", currentPassword: "", password: "" },
  });
  const values = useWatch({ control: form.control });
  return (
    <FormProvider {...form}>
      <input aria-label="Username" {...form.register("username")} />
      <AccountPasswordFields currentUsername="admin1" />
      <output aria-label="Form values">{JSON.stringify(values)}</output>
    </FormProvider>
  );
}

function StaffHarness({ isPasswordRequired }: { isPasswordRequired: boolean }) {
  const form = useForm({
    defaultValues: { name: "Op", role: "manager", username: "manager1", password: "" },
  });
  return (
    <FormProvider {...form}>
      <UserFormFields isPasswordRequired={isPasswordRequired} />
    </FormProvider>
  );
}

const passwordSwitch = () => screen.getByRole("switch", { name: /change password/i });
const newPassword = () => screen.queryByLabelText(/^new password/i);
const currentPassword = () => screen.queryByLabelText(/^current password/i);

test("account settings shows no password fields until the switch is turned on", () => {
  render(<AccountHarness />);
  expect(newPassword()).toBeNull();
  expect(currentPassword()).toBeNull();
});

test("turning the switch on shows both passwords and focuses the new one", async () => {
  render(<AccountHarness />);
  await act(async () => fireEvent.click(passwordSwitch()));

  expect(newPassword()).not.toBeNull();
  expect(currentPassword()).not.toBeNull();
  expect(document.activeElement).toBe(newPassword());
});

test("turning the switch off hides the passwords and clears what was typed", async () => {
  render(<AccountHarness />);
  await act(async () => fireEvent.click(passwordSwitch()));
  fireEvent.change(newPassword() as HTMLElement, { target: { value: "secret123" } });
  fireEvent.change(currentPassword() as HTMLElement, { target: { value: "old-secret" } });

  await act(async () => fireEvent.click(passwordSwitch()));

  expect(newPassword()).toBeNull();
  expect(currentPassword()).toBeNull();
  const values = JSON.parse(screen.getByLabelText("Form values").textContent ?? "{}");
  expect(values.password).toBe("");
  expect(values.currentPassword).toBe("");
});

test("a changed username asks for the current password, and reverting it hides it", async () => {
  render(<AccountHarness />);
  const username = screen.getByLabelText("Username");

  await act(async () => fireEvent.change(username, { target: { value: "admin2" } }));
  expect(currentPassword()).not.toBeNull();
  expect(newPassword()).toBeNull();

  await act(async () => fireEvent.change(username, { target: { value: "admin1" } }));
  expect(currentPassword()).toBeNull();
});

test("editing a staff user hides the new password behind the switch", async () => {
  render(<StaffHarness isPasswordRequired={false} />);
  expect(newPassword()).toBeNull();

  await act(async () => fireEvent.click(passwordSwitch()));
  expect(newPassword()).not.toBeNull();
  expect(currentPassword()).toBeNull();
});

test("creating a staff user shows the password with no switch", () => {
  render(<StaffHarness isPasswordRequired />);
  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.getByLabelText(/^password/i)).not.toBeNull();
});
