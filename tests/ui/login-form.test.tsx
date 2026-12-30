// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LoginForm } from "@/components/login-form";
import { Toaster } from "@/components/ui/toast";
import { sanitizeRedirectPath } from "@/server/guard/redirect";

const { fetchMock, FakeFetchError } = vi.hoisted(() => {
  class FakeFetchError extends Error {
    status: number;
    data: unknown;
    constructor(status: number, data: unknown) {
      super(`HTTP ${status}`);
      this.status = status;
      this.data = data;
    }
  }
  return { fetchMock: vi.fn(), FakeFetchError };
});

vi.mock("void/client", () => ({ fetch: fetchMock, FetchError: FakeFetchError }));

const assign = vi.fn();

function setSearch(search: string) {
  vi.stubGlobal("location", { ...window.location, search, assign });
}

function fillAndSubmit(username: string, password: string) {
  render(
    <Toaster>
      <LoginForm />
    </Toaster>,
  );
  fireEvent.change(screen.getByLabelText(/Username/), { target: { value: username } });
  fireEvent.change(screen.getByLabelText(/Password/), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: /^Login$/ }));
}

beforeEach(() => {
  fetchMock.mockReset();
  assign.mockReset();
  setSearch("");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("LoginForm success redirect", () => {
  it.each([
    ["?next=%2Fentries%3Fx%3D1", "/entries?x=1"],
    ["?next=//evil.com", "/"],
    ["?next=/login", "/"],
    ["", "/"],
  ])("search %s assigns %s", async (search, target) => {
    setSearch(search);
    fetchMock.mockResolvedValue({ ok: true });

    fillAndSubmit("alex", "pw");

    await waitFor(() => expect(assign).toHaveBeenCalledWith(target));
    expect(assign).toHaveBeenCalledTimes(1);
  });

  it("sends the password byte-for-byte and only trims the username", async () => {
    fetchMock.mockResolvedValue({ ok: true });

    fillAndSubmit("  alex  ", "  pw secret ");

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith("/api/login", {
      method: "POST",
      body: { username: "alex", password: "  pw secret " },
      retry: 0,
    });
  });
});

describe("LoginForm failure", () => {
  it.each([
    [429, "Too many attempts, try again shortly"],
    [401, "Invalid username or password"],
  ])("a %i shows the server text, clears and focuses the password", async (status, text) => {
    fetchMock.mockRejectedValue(new FakeFetchError(status, { error: text }));

    fillAndSubmit("alex", "wrong");

    expect(await screen.findByText(text)).toBeTruthy();
    const password = screen.getByLabelText(/Password/) as HTMLInputElement;
    await waitFor(() => expect(password.value).toBe(""));
    expect(document.activeElement).toBe(password);
    expect(assign).not.toHaveBeenCalled();
  });

  it("falls back to the generic text when the body has no error string", async () => {
    fetchMock.mockRejectedValue(new FakeFetchError(500, "<html>oops</html>"));

    fillAndSubmit("alex", "wrong");

    expect(await screen.findByText("Invalid username or password.")).toBeTruthy();
    expect(screen.queryByText("<html>oops</html>")).toBeNull();
  });
});

describe("sanitizeRedirectPath", () => {
  it.each(["/login", "/login/", "/login#x", "/login?next=%2F", "/login/extra?x=1"])(
    "maps the login page variant %s to /",
    (next) => {
      expect(sanitizeRedirectPath(next)).toBe("/");
    },
  );

  it.each([
    ["/entries?x=1", "/entries?x=1"],
    ["/loginx", "/loginx"],
    ["/entries#top", "/entries#top"],
  ])("keeps the internal path %s", (next, target) => {
    expect(sanitizeRedirectPath(next)).toBe(target);
  });

  it("always returns a single-slash path whose pathname is not the login page", () => {
    const candidate = fc.oneof(
      fc.string(),
      fc.string().map((s) => `/${s}`),
      fc.string().map((s) => `//${s}`),
      fc.constantFrom("/login", "/login/", "/login#", "/login?"),
      fc.string().map((s) => `/login/${s}`),
      fc.string().map((s) => `/login#${s}`),
      fc.string().map((s) => `/login?${s}`),
      fc.string().map((s) => `/login${s}`),
    );
    fc.assert(
      fc.property(candidate, (next) => {
        const target = sanitizeRedirectPath(next);
        expect(target.startsWith("/")).toBe(true);
        expect(target.startsWith("//")).toBe(false);
        const { pathname } = new URL(target, "http://localhost");
        expect(pathname !== "/login" && !pathname.startsWith("/login/")).toBe(true);
      }),
    );
  });
});
