// @vitest-environment jsdom
import { Activity } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { LoginForm } from "@/app/(standalone)/login/_components/login-form";
import { http } from "@/lib/http";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

vi.mock("@/lib/http", () => ({ http: { post: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("nuqs", () => ({ useQueryState: () => [null] }));

const page = (mode: "visible" | "hidden") => (
  <Activity mode={mode}>
    <LoginForm />
  </Activity>
);

test("the form is empty and ready again when Next brings the page back", async () => {
  vi.mocked(http.post).mockResolvedValue({
    data: { data: { user: sampleUser, factory: sampleFactory } },
  });
  const { container, rerender } = render(page("visible"));
  const input = (name: string) => container.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  fireEvent.change(input("username"), { target: { value: "jane_op" } });
  fireEvent.change(input("password"), { target: { value: "right-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Login" }));
  await waitFor(() => expect(http.post).toHaveBeenCalled());
  await screen.findByRole("button", { name: /Logging in/ });

  rerender(page("hidden"));
  rerender(page("visible"));

  const button = await screen.findByRole<HTMLButtonElement>("button", { name: "Login" });
  expect(button.disabled).toBe(false);
  expect(input("username").value).toBe("");
  expect(input("password").value).toBe("");
});
