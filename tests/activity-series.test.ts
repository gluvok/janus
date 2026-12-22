import assert from "node:assert/strict";
import { test } from "vitest";
import {
  ACTIVITY_CHARTS,
  buildChart,
  buildConfig,
  buildSeries,
} from "../app/(dashboard)/_components/dashboard/activity-series.ts";
import type { DashboardStats } from "../lib/schemas/dashboard.ts";

const [entriesChart, weighmentsChart] = ACTIVITY_CHARTS;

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
  const manual = buildSeries(stats, "manual", weighmentsChart);
  assert.deepEqual(
    manual.map(({ key, name, value, net }) => ({ key, name, value, net })),
    [
      { key: "inManual", name: "Inbound", value: 1, net: 50 },
      { key: "outManual", name: "Outbound", value: 0, net: 0 },
    ],
  );

  const automatic = buildSeries(stats, "automatic", entriesChart);
  assert.deepEqual(
    automatic.map(({ key, value, net }) => ({ key, value, net })),
    [
      { key: "inAutomatic", value: 5, net: undefined },
      { key: "outAutomatic", value: 4, net: undefined },
    ],
  );
});

test("buildConfig has one entry per series of the chosen mode", () => {
  assert.deepEqual(Object.keys(buildConfig(["In", "Out"], "manual")), ["inManual", "outManual"]);
});

test("buildChart sums the totals from its series, with net weight only for weighments", () => {
  const weighments = buildChart(stats, "automatic", weighmentsChart);
  assert.equal(weighments.total, 5);
  assert.equal(weighments.netTotal, 500);

  const entries = buildChart(stats, "manual", entriesChart);
  assert.equal(entries.total, 3);
  assert.equal(entries.netTotal, undefined);

  const loading = buildChart(null, "manual", weighmentsChart);
  assert.equal(loading.series, null);
  assert.equal(loading.total, null);
  assert.equal(loading.netTotal, null);
});
