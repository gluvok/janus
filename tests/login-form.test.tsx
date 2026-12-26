// @vitest-environment jsdom
import { Activity } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { LoginForm } from "@/app/(standalone)/login/_components/login-form";
import { http } from "@/lib/http";
import type { User } from "@/lib/schemas/users";
import { setSession } from "@/stores/session";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

vi.mock("@/lib/http", () => ({ http: { post: vi.fn() } }));
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("nuqs", () => ({ useQueryState: () => ["/entries"] }));

const loadPage = vi.fn();
beforeEach(() => vi.stubGlobal("location", { assign: loadPage }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const page = (mode: "visible" | "hidden") => (
  <Activity mode={mode}>
    <LoginForm />
  </Activity>
);

async function logInAs(user: User) {
  vi.mocked(http.post).mockResolvedValue({ data: { data: { user, factory: sampleFactory } } });
  const { container, rerender } = render(page("visible"));
  const input = (name: string) => container.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  fireEvent.change(input("username"), { target: { value: "jane_op" } });
  fireEvent.change(input("password"), { target: { value: "right-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Login" }));
  await waitFor(() => expect(http.post).toHaveBeenCalled());
  await screen.findByRole("button", { name: /Logging in/ });
  return { input, rerender };
}

test("the form is empty and ready again when Next brings the page back", async () => {
  const { input, rerender } = await logInAs(sampleUser);

  rerender(page("hidden"));
  rerender(page("visible"));

  const button = await screen.findByRole<HTMLButtonElement>("button", { name: "Login" });
  expect(button.disabled).toBe(false);
  expect(input("username").value).toBe("");
  expect(input("password").value).toBe("");
});

// Next keeps the pages behind the login mounted, with any open dialog and what was typed in it.
test("the same user goes back to the page as they left it once their session expired", async () => {
  setSession({ user: sampleUser, factory: sampleFactory });
  setSession(null);

  await logInAs(sampleUser);

  expect(router.push).toHaveBeenCalledWith("/entries");
  expect(loadPage).not.toHaveBeenCalled();
});

test("a different user gets a full page load, so nothing of the last user's is left", async () => {
  setSession({ user: sampleUser, factory: sampleFactory });
  setSession(null);

  await logInAs({ ...sampleUser, id: 1 });

  expect(loadPage).toHaveBeenCalledWith("/entries");
  expect(router.push).not.toHaveBeenCalled();
});

test("a user from before the last one also counts as different", async () => {
  // The session changed under this tab, as when someone else signs in on another one. This
  // test goes last: the tab remembers both users.
  setSession({ user: { ...sampleUser, id: 1 }, factory: sampleFactory });
  setSession({ user: sampleUser, factory: sampleFactory });
  setSession(null);

  await logInAs(sampleUser);

  expect(loadPage).toHaveBeenCalledWith("/entries");
});
