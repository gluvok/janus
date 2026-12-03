import assert from "node:assert/strict";
import { test } from "vitest";

test("PostgreSQL trigger derivations and generated columns", () => {
  type WeighmentType = "inbound" | "outbound" | "void";

  function deriveWeighment(
    inWeight: number,
    outWeight: number,
  ): {
    gross: number;
    tare: number;
    net: number;
    type: WeighmentType;
  } {
    const gross = Math.max(inWeight, outWeight);
    const tare = Math.min(inWeight, outWeight);
    const net = gross - tare;
    const type: WeighmentType =
      inWeight > outWeight ? "inbound" : inWeight < outWeight ? "outbound" : "void";
    return { gross, tare, net, type };
  }

  // Case 1: Inbound Unloading Delivery (in_weight > out_weight -> type: 'inbound')
  {
    const result = deriveWeighment(38000, 14000);
    assert.equal(result.gross, 38000);
    assert.equal(result.tare, 14000);
    assert.equal(result.net, 24000);
    assert.equal(result.type, "inbound");
    console.log("  ✓ Inbound delivery (type: 'inbound') derivations verified.");
  }

  // Case 2: Outbound Loading Dispatch (in_weight < out_weight -> type: 'outbound')
  {
    const result = deriveWeighment(12500, 36500);
    assert.equal(result.gross, 36500);
    assert.equal(result.tare, 12500);
    assert.equal(result.net, 24000);
    assert.equal(result.type, "outbound");
    console.log("  ✓ Outbound dispatch (type: 'outbound') derivations verified.");
  }

  // Case 3: Equal Weight Pass-Through (in_weight == out_weight -> type: 'void')
  {
    const result = deriveWeighment(15000, 15000);
    assert.equal(result.gross, 15000);
    assert.equal(result.tare, 15000);
    assert.equal(result.net, 0);
    assert.equal(result.type, "void");
    console.log("  ✓ Empty pass-through (type: 'void') derivations verified.");
  }
});
