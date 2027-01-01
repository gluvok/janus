// @vitest-environment jsdom
import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { NumberInput } from "@/components/forms/number-input";

const props = { value: 5, onChange: () => {} };
/** False when the page stopped the browser from acting on it. */
const wheel = (node: Element) => fireEvent.wheel(node, { cancelable: true });

test("the wheel can't change a focused number, and still scrolls past an unfocused one", () => {
  render(<NumberInput {...props} />);
  const input = screen.getByRole("spinbutton");
  expect(wheel(input)).toBe(true);
  input.focus();
  expect(wheel(input)).toBe(false);
});

test("an object ref holds the input while it is mounted, and the listener goes with it", () => {
  const ref = createRef<HTMLInputElement>();
  const { unmount } = render(<NumberInput {...props} ref={ref} />);
  const input = screen.getByRole("spinbutton");
  expect(ref.current).toBe(input);
  const remove = vi.spyOn(input, "removeEventListener");
  unmount();
  expect(ref.current).toBeNull();
  expect(remove).toHaveBeenCalledWith("wheel", expect.any(Function));
});

test("a function ref is cleaned up the way it asks to be", () => {
  const plain = vi.fn();
  render(<NumberInput {...props} ref={(node) => void plain(node)} />).unmount();
  expect(plain.mock.calls.at(-1)).toEqual([null]);

  const cleanup = vi.fn();
  const attach = vi.fn();
  render(
    <NumberInput
      {...props}
      ref={(node) => {
        attach(node);
        return cleanup;
      }}
    />,
  ).unmount();
  expect(cleanup).toHaveBeenCalledOnce();
  expect(attach).not.toHaveBeenCalledWith(null);
});
