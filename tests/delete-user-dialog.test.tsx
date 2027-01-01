// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { DeleteUserDialog } from "@/app/(dashboard)/users/_components/delete-user-dialog";
import { http } from "@/lib/http";
import { renderWithClient } from "./helpers/query-client.tsx";
import { sampleUser } from "./validation/fixtures.ts";

vi.mock("@/lib/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/http")>()),
  http: { delete: vi.fn(async () => ({})) },
}));

test("confirming deletes the one user the dialog names", async () => {
  const onSuccess = vi.fn();
  renderWithClient(
    <DeleteUserDialog
      open
      onOpenChange={() => {}}
      user={{ ...sampleUser, id: 7, name: "Ravi Kumar", username: "ravi" }}
      onSuccess={onSuccess}
    />,
  );
  expect(screen.getByRole("dialog", { name: "Delete User" }).textContent).toContain(
    "Delete “Ravi Kumar” (@ravi)?",
  );

  fireEvent.click(screen.getByRole("button", { name: "Delete User" }));

  await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
  expect(vi.mocked(http.delete).mock.calls).toEqual([["/api/users", { data: { id: 7 } }]]);
});
