// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { SupportDialog } from "@/components/layout/dialogs/support-dialog";
import { http } from "@/lib/http";

vi.mock("@/lib/http", () => ({ http: { post: vi.fn(async () => ({})) } }));

beforeEach(() => vi.mocked(http.post).mockClear());

function pressEnterOn(pointer: "fine" | "coarse") {
  window.matchMedia = vi.fn((query: string) => ({
    matches: query === `(pointer: ${pointer})`,
  })) as unknown as typeof window.matchMedia;
  render(<SupportDialog open onOpenChange={() => {}} />);
  const message = screen.getByLabelText(/^Message/);
  fireEvent.change(message, { target: { value: "The tare weight on weighment 37 is wrong." } });
  // fireEvent returns false when the key's default action, a new line, was prevented.
  return fireEvent.keyDown(message, { key: "Enter" });
}

test("Enter sends the message with a keyboard", async () => {
  expect(pressEnterOn("fine")).toBe(false);
  await waitFor(() => expect(http.post).toHaveBeenCalledTimes(1));
});

test("Enter adds a line on a touch screen", async () => {
  expect(pressEnterOn("coarse")).toBe(true);
  await Promise.resolve();
  expect(http.post).not.toHaveBeenCalled();
});

test("Enter while sending neither sends twice nor adds a line", async () => {
  let finish = () => {};
  vi.mocked(http.post).mockImplementationOnce(
    () => new Promise((resolve) => (finish = () => resolve({}))),
  );
  pressEnterOn("fine");
  const message = screen.getByLabelText<HTMLTextAreaElement>(/^Message/);
  await waitFor(() => expect(message.readOnly).toBe(true));

  expect(fireEvent.keyDown(message, { key: "Enter" })).toBe(false);
  await Promise.resolve();
  expect(http.post).toHaveBeenCalledTimes(1);

  finish();
  await waitFor(() => expect(message.readOnly).toBe(false));
});
