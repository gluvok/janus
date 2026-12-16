// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { Bar, BarChart } from "recharts";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { Calendar } from "@/components/ui/calendar";
import { ChartContainer } from "@/components/ui/chart";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sidebar, SidebarContent, SidebarProvider } from "@/components/ui/sidebar";

// jsdom has neither matchMedia (use-mobile) nor ResizeObserver (recharts).
beforeAll(() => {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(cleanup);

describe("ui primitives smoke", () => {
  it("renders an opened Dialog", () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm weighment</DialogTitle>
            <DialogDescription>Check the plate first.</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>,
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Confirm weighment")).toBeTruthy();
  });

  it("renders a SidebarProvider with Sidebar", () => {
    const { container } = render(
      <SidebarProvider>
        <Sidebar>
          <SidebarContent>Menu</SidebarContent>
        </Sidebar>
      </SidebarProvider>,
    );
    expect(screen.getByText("Menu")).toBeTruthy();
    expect(container.querySelector('[data-slot="sidebar"]')).not.toBeNull();
  });

  it("renders a Calendar in range mode with the selected range marked", () => {
    const { container } = render(
      <Calendar
        mode="range"
        defaultMonth={new Date(2026, 0, 1)}
        selected={{ from: new Date(2026, 0, 10), to: new Date(2026, 0, 12) }}
      />,
    );
    expect(container.querySelector('[data-slot="calendar"]')).not.toBeNull();
    expect(container.querySelectorAll('[data-range-start="true"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-range-middle="true"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-range-end="true"]')).toHaveLength(1);
  });

  it("renders a ChartContainer", () => {
    const { container } = render(
      <ChartContainer config={{ total: { label: "Total", color: "var(--chart-2)" } }}>
        <BarChart data={[{ day: "Mon", total: 3 }]}>
          <Bar dataKey="total" fill="var(--color-total)" />
        </BarChart>
      </ChartContainer>,
    );
    expect(container.querySelector('[data-slot="chart"]')).not.toBeNull();
    expect(container.querySelector("style")?.textContent).toContain("--color-total");
  });
});
