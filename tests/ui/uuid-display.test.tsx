// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ChangelogActor } from "@/components/changelog/changelog-actor";
import { IdName } from "@/components/record-details";
import { UserReferenceDetails } from "@/components/record-details/reference-details";
import {
  CenterBadgeCell,
  CenterIdCell,
  IdNameCell,
  UserIdCell,
} from "@/components/records/columns/cells";
import { ReceiptPageFooter } from "@/components/weighment-receipt/sections/page-footer";
import { CreatorAttribution } from "@/components/weighment-receipt/sections/creator-attribution";

const UUID = "7f0e4c1a-2b1d-4f6e-9a55-0c2d1e3f4a5b";
const USER = { id: UUID, name: "Asha Rao", username: "asha", role: "manager" } as const;
// "#" followed by any part of the UUID, from its first block to the whole id.
const HASH_UUID = /#[0-9a-f]{4,}/i;

describe("user id display", () => {
  it.each([
    ["UserReferenceDetails", <UserReferenceDetails key="a" {...USER} />],
    ["ChangelogActor", <ChangelogActor key="b" {...USER} />],
    ["CreatorAttribution", <CreatorAttribution key="c" creator={USER} />],
    ["IdName", <IdName key="f" id={UUID} name={USER.name} />],
    ["IdNameCell", <IdNameCell key="d" id={UUID} name={USER.name} />],
    ["UserIdCell", <UserIdCell key="e" user={USER} />],
  ])("%s renders no # before a user UUID", (_name, element) => {
    const { container } = render(element);

    expect(container.textContent).not.toMatch(HASH_UUID);
  });

  it("still shows the user's name or username where the id was", () => {
    const { container } = render(<ChangelogActor {...USER} />);

    expect(container.textContent).toContain("Asha Rao");
    expect(container.textContent).toContain("@asha");
  });

  it("UserIdCell reads as the username", () => {
    const { container } = render(<UserIdCell user={USER} />);

    expect(container.textContent).toContain("@asha");
  });

  it("receipt page footer shows the printing user's name, not a # UUID", () => {
    const { container } = render(
      <ReceiptPageFooter
        label="Entry slip"
        printedAt="2026-12-16T10:00:00Z"
        printedBy={{ ...USER, factoryId: 1 }}
        page={1}
        totalPages={1}
      />,
    );

    expect(container.textContent).not.toMatch(HASH_UUID);
    expect(container.textContent).toContain("Asha Rao");
  });

  it("keeps # for numeric center ids", () => {
    const badge = render(<CenterBadgeCell id={3} name="North" />);
    const idCell = render(<CenterIdCell id={3} name="North" />);
    const person = render(<IdNameCell id={3} name="North" />);
    const line = render(<IdName id={3} name="North" />);

    expect(badge.container.textContent).toContain("#3");
    expect(idCell.container.textContent).toContain("#3");
    expect(person.container.textContent).toContain("#3");
    expect(line.container.textContent).toContain("#3");
  });
});
