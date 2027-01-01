// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { EditUserDialog } from "@/app/(dashboard)/users/_components/edit-user-dialog";
import { http } from "@/lib/http";
import { sampleUser } from "./validation/fixtures.ts";
import { renderWithClient } from "./helpers/query-client.tsx";

const toastAdd = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui/toast", () => ({ toast: { add: toastAdd } }));
vi.mock("@/lib/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/http")>()),
  http: { patch: vi.fn() },
}));

/** The row this page loaded some time ago. */
const user = {
  ...sampleUser,
  id: 2,
  username: "ravi",
  name: "Ravi Kumr",
  role: "manager" as const,
};

beforeEach(() => {
  window.matchMedia ??= () => ({ matches: false }) as MediaQueryList;
  toastAdd.mockReset();
  // Since then another admin has renamed and demoted the account.
  vi.mocked(http.patch)
    .mockReset()
    .mockResolvedValue({
      data: { data: { ...user, name: "Ravi Kumar", username: "ravi_k", role: "operator" } },
    });
});

test("only the fields that were edited are sent", async () => {
  const onSuccess = vi.fn();
  renderWithClient(
    <EditUserDialog open onOpenChange={() => {}} user={user} onSuccess={onSuccess} />,
  );

  fireEvent.change(await screen.findByLabelText(/Full Name/), { target: { value: "Ravi Kumar" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

  await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  const [path, body] = vi.mocked(http.patch).mock.calls[0];
  expect(path).toBe("/api/users");
  expect(JSON.parse(JSON.stringify(body))).toEqual({ id: 2, name: "Ravi Kumar" });
  // Names the account as it was saved, not as this page last saw it.
  expect(toastAdd).toHaveBeenCalledWith(
    expect.objectContaining({ title: "User Updated", description: "Updated account “ravi_k”." }),
  );
});
