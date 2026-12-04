import assert from "node:assert/strict";
import { test } from "vitest";
import {
  buildConfig,
  buildSeries,
} from "../app/(dashboard)/_components/dashboard/activity-series.ts";
import { parseModeRoute } from "../components/layout/app-breadcrumb.tsx";
import type { DashboardStats } from "../lib/schemas/dashboard.ts";

const stats: DashboardStats = {
  automatic: {
    inEntries: 5,
    outEntries: 4,
    inbound: 3,
    outbound: 2,
    inboundNet: 300,
    outboundNet: 200,
  },
  manual: { inEntries: 1, outEntries: 2, inbound: 1, outbound: 0, inboundNet: 50, outboundNet: 0 },
  totals: { entries: 12, weighments: 6, net: 550 },
};

test("buildSeries keeps only the chosen mode's in and out series", () => {
  const manual = buildSeries(
    stats,
    "manual",
    ["Inbound", "Outbound"],
    "inbound",
    "outbound",
    "inboundNet",
    "outboundNet",
  );
  assert.deepEqual(
    manual.map(({ key, name, value, net }) => ({ key, name, value, net })),
    [
      { key: "inManual", name: "Inbound", value: 1, net: 50 },
      { key: "outManual", name: "Outbound", value: 0, net: 0 },
    ],
  );

  const automatic = buildSeries(stats, "automatic", ["In", "Out"], "inEntries", "outEntries");
  assert.deepEqual(
    automatic.map(({ key, value, net }) => ({ key, value, net })),
    [
      { key: "inAutomatic", value: 5, net: undefined },
      { key: "outAutomatic", value: 4, net: undefined },
    ],
  );
});

test("buildConfig has one entry per series of the chosen mode", () => {
  assert.deepEqual(Object.keys(buildConfig("In", "Out", "manual")), ["inManual", "outManual"]);
});

test("parseModeRoute matches Home and the mode pages by exact path", () => {
  assert.equal(parseModeRoute("/")?.entity, "dashboard");
  assert.equal(parseModeRoute("/weighments")?.entity, "weighments");
  assert.equal(parseModeRoute("/entries/manual"), null);
  assert.equal(parseModeRoute("/centers"), null);
});
