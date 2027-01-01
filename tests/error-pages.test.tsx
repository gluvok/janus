// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";
import DashboardErrorPage from "@/app/(dashboard)/error";
import ErrorPage from "@/app/error";
import GlobalError from "@/app/global-error";

vi.mock("next/navigation", () => ({ usePathname: () => "/entries" }));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const props = { error: new Error("failed"), retry: () => {} };

/** The message is announced from inside the page's one main landmark, which holds the button. */
function expectAlertInMain() {
  const main = screen.getByRole("main");
  expect(within(main).getByRole("alert").textContent).toMatch(/^Something Went Wrong.*Try again/);
  expect(within(main).getByRole("button", { name: "Try Again" })).toBeTruthy();
}

test("the root error page keeps its main landmark", () => {
  render(<ErrorPage {...props} />);
  expectAlertInMain();
});

test("the dashboard error page sits inside the shell's main landmark", () => {
  render(
    <main>
      <DashboardErrorPage {...props} />
    </main>,
  );
  expectAlertInMain();
});

test("the global error page keeps its main landmark", () => {
  // It brings its own document, which can't be rendered into this one.
  document.body.innerHTML = new DOMParser().parseFromString(
    renderToStaticMarkup(<GlobalError {...props} />),
    "text/html",
  ).body.innerHTML;
  expectAlertInMain();
});
