// @vitest-environment jsdom
import * as React from "react";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { DialogBoundary } from "@/components/app-shell/dialog-boundary";

test("a dialog whose code is still downloading leaves the page on screen", () => {
  const Dialog = React.lazy(() => new Promise<{ default: React.ComponentType }>(() => {}));
  render(
    <React.Suspense fallback="Loading page">
      <p>Table</p>
      <DialogBoundary open={false} onOpenChange={() => {}}>
        <Dialog />
      </DialogBoundary>
    </React.Suspense>,
  );

  expect(screen.queryByText("Loading page")).toBeNull();
  expect(screen.getByText("Table")).toBeTruthy();
});
