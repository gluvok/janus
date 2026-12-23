// @vitest-environment jsdom
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { DataTableSearchInput } from "@/components/data-table/toolbar/search-input";

function Search() {
  const [value, setValue] = useState("KA05");
  return <DataTableSearchInput value={value} onChange={setValue} placeholder="Search entries…" />;
}

test("clearing the search leaves the cursor in it", () => {
  render(<Search />);
  fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
  const input = screen.getByRole<HTMLInputElement>("textbox");
  expect(input.value).toBe("");
  expect(document.activeElement).toBe(input);
});
