// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { WeightInput } from "@/components/forms/weight-input";

afterEach(cleanup);

function renderInput(onChange = vi.fn()) {
  render(
    <WeightInput
      id="weight"
      name="weight"
      value={Number.NaN}
      onChange={onChange}
      onBlur={() => {}}
      ref={null}
      aria-invalid={false}
      aria-describedby={undefined}
    />,
  );
  return screen.getByPlaceholderText("kg") as HTMLInputElement;
}

// Weights are whole kg: integer columns, and the schemas require integers.
test("the weight input steps in whole kg and accepts an integer", () => {
  const onChange = vi.fn();
  const input = renderInput(onChange);
  expect(input.step).toBe("1");

  fireEvent.change(input, { target: { value: "42" } });
  expect(onChange).toHaveBeenLastCalledWith(42);
  expect(input.validity.valid).toBe(true);
});
