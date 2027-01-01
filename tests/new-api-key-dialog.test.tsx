// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { NewApiKeyDialog } from "@/components/layout/dialogs/settings/new-api-key-dialog";

test("NewApiKeyDialog keeps dismissal confirmation active when clipboard copy fails", async () => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
  });
  const onOpenChange = vi.fn();
  render(<NewApiKeyDialog open onOpenChange={onOpenChange} apiKey="abc123" factoryName="Deccan" />);

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Copy API key" }));
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
  });

  expect(await screen.findByRole("dialog", { name: "Close Without Saving?" })).toBeTruthy();
  expect(onOpenChange).not.toHaveBeenCalled();
});
