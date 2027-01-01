// @vitest-environment jsdom
import { useForm } from "react-hook-form";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { FormField } from "@/components/forms";
import { Input } from "@/components/ui/input";

function Form() {
  const { control, setError } = useForm({ defaultValues: { name: "" } });
  return (
    <form>
      <FormField control={control} name="name" label="Name" description="Shown on Home.">
        {(field) => <Input {...field} />}
      </FormField>
      <button type="button" onClick={() => setError("name", { message: "Enter a name." })}>
        Fail
      </button>
    </form>
  );
}

test("an error takes the place of the description", () => {
  render(<Form />);
  const input = screen.getByLabelText(/^Name/);
  const field = input.closest("[data-slot=field]")!;
  const description = screen.getByText("Shown on Home.");
  expect(input.getAttribute("aria-describedby")).toBe(description.id);
  const lines = field.childElementCount;

  fireEvent.click(screen.getByRole("button", { name: "Fail" }));

  expect(screen.queryByText("Shown on Home.")).toBeNull();
  expect(input.getAttribute("aria-describedby")).toBe(screen.getByText("Enter a name.").id);
  expect(field.childElementCount).toBe(lines);
});
