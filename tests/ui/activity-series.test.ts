import fc from "fast-check";
import { expect, test } from "vitest";
import { buildConfig, buildSeries } from "@/components/dashboard/activity-series";
import type { DashboardStats, ModeStats } from "@/schemas/dashboard";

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
  expect(manual.map(({ key, name, value, net }) => ({ key, name, value, net }))).toEqual([
    { key: "inManual", name: "Inbound", value: 1, net: 50 },
    { key: "outManual", name: "Outbound", value: 0, net: 0 },
  ]);

  const automatic = buildSeries(stats, "automatic", ["In", "Out"], "inEntries", "outEntries");
  expect(automatic.map(({ key, value, net }) => ({ key, value, net }))).toEqual([
    { key: "inAutomatic", value: 5, net: undefined },
    { key: "outAutomatic", value: 4, net: undefined },
  ]);
});

test("buildConfig has one entry per series of the chosen mode", () => {
  expect(Object.keys(buildConfig("In", "Out", "manual"))).toEqual(["inManual", "outManual"]);
});

const count = fc.nat({ max: 100_000 });
const modeStats: fc.Arbitrary<ModeStats> = fc.record({
  inEntries: count,
  outEntries: count,
  inbound: count,
  outbound: count,
  inboundNet: count,
  outboundNet: count,
});

test("for any stats, each mode draws exactly its in then out series, with the counts it was given", () => {
  fc.assert(
    fc.property(
      modeStats,
      modeStats,
      fc.constantFrom("automatic" as const, "manual" as const),
      (automatic, manual, mode) => {
        const all = { automatic, manual, totals: { entries: 0, weighments: 0, net: 0 } };
        const series = buildSeries(all, mode, ["In", "Out"], "inEntries", "outEntries");
        const suffix = mode === "automatic" ? "Automatic" : "Manual";
        expect(series.map((s) => s.key)).toEqual([`in${suffix}`, `out${suffix}`]);
        expect(series.map((s) => s.value)).toEqual([all[mode].inEntries, all[mode].outEntries]);
      },
    ),
  );
});
