const TARGETS = {
  rows: "[data-table-rows]",
  // The date range, which every table has.
  filters: "[data-table-filters] button",
};

/**
 * Moves focus on from a control that goes away when pressed, which would leave it nowhere. Looked
 * up from the control, not the document: Next keeps pages already left, with their own tables.
 */
export function focusInTable(control: Element, target: keyof typeof TARGETS) {
  control.closest("[data-table-page]")?.querySelector<HTMLElement>(TARGETS[target])?.focus();
}
