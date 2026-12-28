import { expect, test } from "vitest";
import {
  ACTIVITY_CHARTS,
  buildChart,
  buildConfig,
  buildSeries,
} from "../app/(dashboard)/_components/dashboard/activity-series.ts";
import type { DashboardStats } from "../lib/schemas/dashboard.ts";

const [weighmentsChart, entriesChart] = ACTIVITY_CHARTS;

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
};

test("buildSeries keeps only the chosen mode's in and out series", () => {
  const manual = buildSeries(stats, "manual", weighmentsChart);
  expect(manual.map(({ key, name, value, net }) => ({ key, name, value, net }))).toEqual([
    { key: "inManual", name: "Inbound", value: 1, net: 50 },
    { key: "outManual", name: "Outbound", value: 0, net: 0 },
  ]);

  const automatic = buildSeries(stats, "automatic", entriesChart);
  expect(automatic.map(({ key, value, net }) => ({ key, value, net }))).toEqual([
    { key: "inAutomatic", value: 5, net: undefined },
    { key: "outAutomatic", value: 4, net: undefined },
  ]);
});

test("buildConfig has one entry per series of the chosen mode", () => {
  expect(Object.keys(buildConfig(["In", "Out"], "manual"))).toEqual(["inManual", "outManual"]);
});

test("buildChart sums the totals from its series, with net weight only for weighments", () => {
  const weighments = buildChart(stats, "automatic", weighmentsChart);
  expect(weighments.total).toBe(5);
  expect(weighments.netTotal).toBe(500);

  const entries = buildChart(stats, "manual", entriesChart);
  expect(entries.total).toBe(3);
  expect(entries.netTotal).toBeUndefined();

  const loading = buildChart(null, "manual", weighmentsChart);
  expect(loading.series).toBeNull();
  expect(loading.total).toBeNull();
  expect(loading.netTotal).toBeNull();
});
