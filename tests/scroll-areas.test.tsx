// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { DeleteUsersDialog } from "@/app/(dashboard)/users/_components/delete-users-dialog";
import { GuidebookTopic } from "@/components/guidebook/guidebook-topic";
import { SECTIONS } from "@/components/guidebook/sections";
import type { UserRow } from "@/lib/schemas/users";
import { renderWithClient } from "./helpers/query-client.tsx";
import { sampleUser } from "./validation/fixtures.ts";

// Safari doesn't make a scrolling area focusable on its own, so arrow keys couldn't scroll it.
test("a guidebook topic can be reached with the keyboard", () => {
  render(<GuidebookTopic section={SECTIONS[0]} />);
  expect(screen.getByRole("region", { name: SECTIONS[0].title }).tabIndex).toBe(0);
});

test("both lists of the delete dialog can be reached with the keyboard", () => {
  const user: UserRow = { ...sampleUser, is_linked: false };
  renderWithClient(
    <DeleteUsersDialog
      open
      onOpenChange={() => {}}
      target={{ kind: "selection", users: [user], blocked: [{ user, reason: "It is you." }] }}
      onSuccess={() => {}}
    />,
  );
  expect(screen.getByRole("group", { name: "Selected for deletion:" }).tabIndex).toBe(0);
  expect(screen.getByRole("list", { name: "Users that can’t be deleted" }).tabIndex).toBe(0);
});
