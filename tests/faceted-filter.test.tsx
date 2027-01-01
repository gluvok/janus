// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { DataTableFacetedFilter } from "@/components/data-table/toolbar/faceted-filter";
import { appIcons } from "@/lib/icons";
import type { FacetedFilterOption } from "@/lib/table/filter-helpers";

const OPTIONS = [
  { label: "North", value: "1" },
  { label: "South", value: "2" },
];

function renderFilter(value: string, options: FacetedFilterOption[] = OPTIONS) {
  const onValueChange = vi.fn();
  const { container } = render(
    <DataTableFacetedFilter
      title="Center"
      icon={appIcons.centers}
      options={options}
      value={value}
      onValueChange={onValueChange}
    />,
  );
  return { container, onValueChange };
}

test.each(["all", "1"])("focusing a filter set to %s never changes its size", (value) => {
  const { container } = renderFilter(value);
  const input = screen.getByRole<HTMLInputElement>("combobox", { name: "Center" });
  const look = () => ({
    placeholder: input.placeholder,
    size: input.size,
    className: input.className,
    icons: container.querySelectorAll("svg").length,
  });
  const before = look();

  fireEvent.focus(input);

  expect(look()).toEqual(before);
});

test("each picked option's remove button names it", () => {
  const { onValueChange } = renderFilter("1,2");
  fireEvent.click(screen.getByRole("button", { name: "Remove North" }));
  expect(onValueChange).toHaveBeenCalledWith("2");
});

test("a saved filter shows its ids when the options failed to load", () => {
  const { onValueChange } = renderFilter("3", []);
  expect(screen.getByText("#3")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Remove #3" }));
  expect(onValueChange).toHaveBeenCalledWith("all");
});
