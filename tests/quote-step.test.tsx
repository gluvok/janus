// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { QuoteStep } from "@/app/(standalone)/admin/_components/quote/quote-step";

const quantities = () =>
  screen.getAllByLabelText(/^Qty/).map((input) => (input as HTMLInputElement).value);

test("the form starts at one device's price, and Devices scales the price-list rows", () => {
  render(<QuoteStep />);
  expect(quantities()).toEqual(["1", "1", "3"]);
  expect(screen.getByText("₹84,960.00")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Add item" }));
  fireEvent.change(screen.getByLabelText("Devices"), { target: { value: "2" } });
  expect(quantities()).toEqual(["2", "2", "6", "1"]);
  expect(screen.getByText("₹1,69,920.00")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Devices"), { target: { value: "" } });
  expect(quantities()).toEqual(["2", "2", "6", "1"]);
});

test.each(["", "0", "2.5"])("a Devices value of %j is refused and changes no quantity", (value) => {
  render(<QuoteStep />);
  const devices = screen.getByLabelText("Devices");

  fireEvent.change(devices, { target: { value } });

  expect(devices.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByText(/Enter a whole number of 1 or more/)).toBeTruthy();
  expect(quantities()).toEqual(["1", "1", "3"]);

  fireEvent.change(devices, { target: { value: "2" } });
  expect(devices.getAttribute("aria-invalid")).toBe("false");
});
