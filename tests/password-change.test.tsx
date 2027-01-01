// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { expect, test } from "vitest";
import { AccountPasswordFields } from "@/components/layout/dialogs/account/account-password-fields";
import { CreateUserFields, EditUserFields } from "@/app/(dashboard)/users/_components/user-form";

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

function CreateStaffHarness() {
  const form = useForm({
    defaultValues: { name: "Op", role: "manager", username: "manager1", password: "" },
  });
  return (
    <FormProvider {...form}>
      <CreateUserFields />
    </FormProvider>
  );
}

function EditStaffHarness() {
  const form = useForm({
    defaultValues: { name: "Op", role: "manager", username: "manager1", password: "" },
  });
  return (
    <FormProvider {...form}>
      <EditUserFields />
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
  const newInput = newPassword();
  const currentInput = currentPassword();
  expect(newInput).not.toBeNull();
  expect(currentInput).not.toBeNull();
  fireEvent.change(newInput!, { target: { value: "secret123" } });
  fireEvent.change(currentInput!, { target: { value: "old-secret" } });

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

test("reverting the username clears the current password typed for it", async () => {
  render(<AccountHarness />);
  const username = screen.getByLabelText("Username");
  await act(async () => fireEvent.change(username, { target: { value: "admin2" } }));
  fireEvent.change(currentPassword()!, { target: { value: "old-secret" } });

  await act(async () => fireEvent.change(username, { target: { value: "admin1" } }));

  const values = JSON.parse(screen.getByLabelText("Form values").textContent ?? "{}");
  expect(values.currentPassword).toBe("");
});

// Saving trims the username, so this isn't a change and needs no password.
test("a space after the username doesn't ask for the current password", async () => {
  render(<AccountHarness />);
  const username = screen.getByLabelText("Username");

  await act(async () => fireEvent.change(username, { target: { value: "admin1 " } }));

  expect(currentPassword()).toBeNull();
});

test("editing a staff user hides the new password behind the switch", async () => {
  render(<EditStaffHarness />);
  expect(newPassword()).toBeNull();

  await act(async () => fireEvent.click(passwordSwitch()));
  expect(newPassword()).not.toBeNull();
  expect(currentPassword()).toBeNull();
});

test("creating a staff user shows the password with no switch", () => {
  render(<CreateStaffHarness />);
  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.getByLabelText(/^password/i)).not.toBeNull();
});
