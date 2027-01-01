// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { useForm } from "react-hook-form";
import { expect, test, vi } from "vitest";
import { ConfirmActionDialog } from "@/components/dialogs/confirm-action-dialog";
import { FormNotice, reportFormServerError } from "@/components/forms";
import { ErrorBanner } from "@/components/forms/form-errors";
import { toast } from "@/components/ui/toast";
import { apiError } from "./helpers/api-error.ts";

// The toast's own live region announces a failure, so a second one would say it twice.

test("a form's failed request shows in a banner, and only its toast announces it", () => {
  const add = vi.spyOn(toast, "add").mockReturnValue("");
  const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
  function Form() {
    const { control, setError } = useForm();
    return (
      <>
        <FormNotice control={control} />
        <button
          onClick={() =>
            reportFormServerError(setError, apiError({ error: "Name is taken." }), {
              title: "Couldn’t Save",
              fallback: "",
            })
          }
        >
          Save
        </button>
      </>
    );
  }
  render(<Form />);
  expect(screen.getByText(/indicates required field/)).toBeTruthy();
  expect(scroll).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  expect(screen.getByText("Name is taken.")).toBeTruthy();
  // A long form may have it scrolled away, and the toast goes away on its own.
  expect(scroll).toHaveBeenCalledOnce();
  expect((scroll.mock.contexts[0] as Element).textContent).toBe("Name is taken.");
  // It takes the notice's place, so no field below it moves.
  expect(screen.queryByText(/indicates required field/)).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(add).toHaveBeenCalledOnce();
});

test("a failed confirmation shows in the dialog, and only its toast announces it", async () => {
  const add = vi.spyOn(toast, "add").mockReturnValue("");
  render(
    <ConfirmActionDialog
      open
      onOpenChange={() => {}}
      title="Delete"
      description="Delete it?"
      icon={AlertCircleIcon}
      confirmLabel="Delete Now"
      onConfirm={() => Promise.reject(apiError({ error: "It is in use." }))}
    />,
  );
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Delete Now" })));

  expect(screen.getByText("It is in use.")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(add).toHaveBeenCalledOnce();
});

test("a failed confirmation covers the dialog's note, so the dialog keeps its size", async () => {
  vi.spyOn(toast, "add").mockReturnValue("");
  render(
    <ConfirmActionDialog
      open
      onOpenChange={() => {}}
      title="Delete"
      description="Delete it?"
      icon={AlertCircleIcon}
      confirmLabel="Delete Now"
      onConfirm={() => Promise.reject(apiError({ error: "It is in use." }))}
    >
      <p>This is permanent.</p>
    </ConfirmActionDialog>,
  );
  const rows = screen.getByRole("dialog").childElementCount;
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Delete Now" })));

  expect(screen.getByText("It is in use.").closest(".absolute")).not.toBeNull();
  expect(screen.getByText("This is permanent.").closest(".invisible")).not.toBeNull();
  expect(screen.getByRole("dialog").childElementCount).toBe(rows);
});

test("a banner with no toast announces itself", () => {
  render(<ErrorBanner>Couldn’t load.</ErrorBanner>);
  expect(screen.getByRole("alert").textContent).toBe("Couldn’t load.");
});
