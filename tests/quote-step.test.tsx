// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { QuoteStep } from "@/app/(standalone)/admin/_components/quote/quote-step";

afterEach(() => vi.useRealTimers());

const quantities = () => screen.getAllByLabelText<HTMLInputElement>(/^Qty/).map((i) => i.value);

test("the form starts at one device's price, and Devices scales the price-list rows", () => {
  render(<QuoteStep />);
  expect(quantities()).toEqual(["1", "1", "3"]);
  expect(screen.getByText("₹84,960.00")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Add Item" }));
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

test("the total is announced once typing stops, not on every digit", () => {
  vi.useFakeTimers();
  const { container } = render(<QuoteStep />);
  expect(container.querySelector("[aria-live]")).toBeNull();
  const devices = screen.getByLabelText("Devices");
  const announced = () => screen.getByRole("status").textContent;
  const before = announced();

  fireEvent.change(devices, { target: { value: "2" } });
  act(() => vi.advanceTimersByTime(500));
  fireEvent.change(devices, { target: { value: "20" } });
  act(() => vi.advanceTimersByTime(900));
  expect(announced()).toBe(before);

  act(() => vi.advanceTimersByTime(100));
  expect(announced()).toBe("Estimated total ₹16,99,200.00");
});
