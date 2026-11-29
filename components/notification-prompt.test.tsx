import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { PushState } from "@/lib/push-client";
import { NotificationPrompt } from "./notification-prompt";

const ios = vi.hoisted(() => ({ value: false }));
vi.mock("@/hooks/use-install-prompt", () => ({ isIosBrowser: () => ios.value }));

const DISMISSED_KEY = "janus:push-prompt-dismissed";
const enable = vi.fn();
const renderPrompt = (state: PushState) =>
  render(<NotificationPrompt state={state} enable={enable} />);
const homeScreenDialog = () => screen.queryByRole("dialog", { name: /home screen/i });

describe("NotificationPrompt on iPhone Safari", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    ios.value = true;
  });

  it("shows the Add to Home Screen steps with a single OK", async () => {
    renderPrompt("unsupported");

    expect(homeScreenDialog()).toBeInTheDocument();
    expect(screen.getByText(/tap Share, then Add to Home Screen/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Allow" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Not now" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    await waitFor(() => expect(homeScreenDialog()).not.toBeInTheDocument());
    expect(sessionStorage.getItem(DISMISSED_KEY)).toBe("1");
    expect(enable).not.toHaveBeenCalled();
  });

  it("stays quiet once dismissed this visit", () => {
    sessionStorage.setItem(DISMISSED_KEY, "1");
    renderPrompt("unsupported");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks to allow alerts as before once permission can be asked", () => {
    renderPrompt("default");
    expect(screen.getByRole("dialog", { name: /allow notifications/i })).toBeInTheDocument();
    expect(homeScreenDialog()).not.toBeInTheDocument();
  });

  it.each(["granted", "denied"] as const)("renders nothing when %s", (state) => {
    const { container } = renderPrompt(state);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders nothing for other browsers that can't show alerts", () => {
    ios.value = false;
    renderPrompt("unsupported");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
