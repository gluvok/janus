// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { GuidebookTopic } from "@/components/guidebook/guidebook-topic";
import { SECTIONS } from "@/components/guidebook/sections";

// Safari doesn't make a scrolling area focusable on its own, so arrow keys couldn't scroll it.
test("a guidebook topic can be reached with the keyboard", () => {
  render(<GuidebookTopic section={SECTIONS[0]} />);
  expect(screen.getByRole("region", { name: SECTIONS[0].title }).tabIndex).toBe(0);
});
