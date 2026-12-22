/**
 * Automatic and manual entries for both factories, with photos uploaded to storage where
 * possible.
 */

import { supabase } from "../supabase.ts";
import { requireId } from "./ensure-rows.ts";
import { buildStoragePath, uploadPhotos, type PhotoTarget } from "./photos.ts";
import type { SeedContext } from "./types.ts";
import { uuidv7At } from "../crypto.ts";

export interface SeededEntry {
  id: number;
  center_id: number;
}

export interface EntryGroup {
  pairedInEntries: SeededEntry[];
  pairedOutEntries: SeededEntry[];
  standaloneEntries: SeededEntry[];
}

type Role = "pairedIn" | "pairedOut" | "standalone";

interface EntrySpec {
  role: Role;
  center_id: number;
  vehicle_number: string;
  weight: number;
  photoPaths: string[];
  created_at: string;
}

const SAMPLE_PLATES = [
  "MH12AB1234",
  "MH14CD5678",
  "KA01EF9012",
  "KA05GH3456",
  "DL01AB9999",
  "HR26BC1111",
  "GJ01XY4444",
  "UP32AB7777",
  "TN09PQ3333",
  "WB19JK8888",
  "RJ14MN5555",
  "MP09ST2222",
] as const;

function daysAgo(days: number, minutesOffset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setMinutes(d.getMinutes() - minutesOffset);
  return d.toISOString();
}

function pairOutWeight(inWeight: number, index: number, deltaIn: number, deltaOut: number): number {
  const scenario = index % 3;
  if (scenario === 0) return inWeight - deltaIn;
  if (scenario === 1) return inWeight + deltaOut;
  return inWeight;
}

function splitGroup(specs: EntrySpec[], rows: SeededEntry[]): EntryGroup {
  const group: EntryGroup = { pairedInEntries: [], pairedOutEntries: [], standaloneEntries: [] };
  rows.forEach((row, i) => group[`${specs[i].role}Entries` as const].push(row));
  return group;
}

export async function seedEntries(
  ctx: SeedContext,
): Promise<{ automatic: EntryGroup; manual: EntryGroup }> {
  console.log(
    "\n⚖️ [4/6] Seeding Automatic & Manual Scale Entries with unique photos & idempotency keys...",
  );

  const { primaryFactoryId, secondaryFactoryId, userMap, primaryCenterIds, secondaryCenterIds } =
    ctx;
  const operator1Id = requireId(userMap, "operator1");
  const operator2Id = requireId(userMap, "operator2");
  const operatorApexId = requireId(userMap, "operatorApex1");

  const photoTargets: PhotoTarget[] = [];
  const nextPhotos = (factoryId: number, role: Role): string[] => {
    const entryIndex = photoTargets.length / 2;
    const direction = role === "pairedOut" ? "out" : "in";
    return [0, 1].map((photoIndex) => {
      const target = { factoryId, entryIndex, direction, photoIndex } as const;
      photoTargets.push(target);
      return buildStoragePath(target);
    });
  };

  function pairedAndStandalone<Extra extends object>(
    opts: {
      factoryId: number;
      centerIds: number[];
      pairedCount: number;
      standaloneCount: number;
      plateOffset: number;
      baseInWeight: number;
    },
    extraFor: (role: Role) => Extra,
  ): (EntrySpec & Extra)[] {
    const specs: (EntrySpec & Extra)[] = [];
    const push = (role: Role, center_id: number, plate: string, weight: number, time: string) =>
      specs.push({
        role,
        center_id,
        vehicle_number: plate,
        weight,
        photoPaths: nextPhotos(opts.factoryId, role),
        created_at: time,
        ...extraFor(role),
      });

    for (let i = 0; i < opts.pairedCount; i++) {
      const plate = SAMPLE_PLATES[(i + opts.plateOffset) % SAMPLE_PLATES.length];
      const inWeight = opts.baseInWeight + ((i * 370) % 15000);
      push(
        "pairedIn",
        opts.centerIds[i % opts.centerIds.length],
        plate,
        inWeight,
        daysAgo(Math.floor(i / 3), (i % 24) * 20),
      );
      push(
        "pairedOut",
        opts.centerIds[(i + 1) % opts.centerIds.length],
        plate,
        pairOutWeight(inWeight, i, 10000 + ((i * 150) % 3000), 9500 + ((i * 200) % 4000)),
        daysAgo(Math.floor(i / 3), (i % 24) * 20 - 45),
      );
    }

    for (let s = 0; s < opts.standaloneCount; s++) {
      push(
        "standalone",
        opts.centerIds[s % opts.centerIds.length],
        SAMPLE_PLATES[(s + opts.plateOffset + 5) % SAMPLE_PLATES.length],
        20000 + ((s * 410) % 10000),
        daysAgo(s, s * 30 + 10),
      );
    }
    return specs;
  }

  const automaticOnly = () => ({});
  const autoSpecs = [
    ...pairedAndStandalone(
      {
        factoryId: primaryFactoryId,
        centerIds: primaryCenterIds,
        pairedCount: 20,
        standaloneCount: 6,
        plateOffset: 0,
        baseInWeight: 25000,
      },
      automaticOnly,
    ),
    ...pairedAndStandalone(
      {
        factoryId: secondaryFactoryId,
        centerIds: secondaryCenterIds,
        pairedCount: 10,
        standaloneCount: 4,
        plateOffset: 4,
        baseInWeight: 22000,
      },
      automaticOnly,
    ),
  ];
  const manualSpecs = [
    ...pairedAndStandalone(
      {
        factoryId: primaryFactoryId,
        centerIds: primaryCenterIds,
        pairedCount: 15,
        standaloneCount: 5,
        plateOffset: 2,
        baseInWeight: 26000,
      },
      (role) => ({ creator_id: role === "pairedOut" ? operator2Id : operator1Id }),
    ),
    ...pairedAndStandalone(
      {
        factoryId: secondaryFactoryId,
        centerIds: secondaryCenterIds,
        pairedCount: 10,
        standaloneCount: 4,
        plateOffset: 6,
        baseInWeight: 23000,
      },
      () => ({ creator_id: operatorApexId }),
    ),
  ];

  const resolvedPhotoUrls = await uploadPhotos(photoTargets);
  const images = (spec: EntrySpec) => spec.photoPaths.map((p) => resolvedPhotoUrls.get(p) ?? p);

  const { data: createdAuto, error: autoErr } = await supabase
    .from("automatic_entries")
    .insert(
      // The trigger derives created_at and updated_at from the key's timestamp.
      autoSpecs.map((spec) => ({
        center_id: spec.center_id,
        vehicle_number: spec.vehicle_number,
        weight: spec.weight,
        images: images(spec),
        idempotency_key: uuidv7At(spec.created_at),
      })),
    )
    .select("id, center_id");
  if (autoErr) throw new Error(`Failed to seed automatic_entries: ${autoErr.message}`);

  const { data: createdManual, error: manualErr } = await supabase
    .from("manual_entries")
    .insert(
      manualSpecs.map((spec) => ({
        center_id: spec.center_id,
        creator_id: spec.creator_id,
        vehicle_number: spec.vehicle_number,
        weight: spec.weight,
        // Set here so pairing has nothing to rewrite: any later write to a manual entry
        // moves its updated_at, which would make every out entry look edited.
        type: spec.role === "pairedOut" ? "out" : "in",
        images: images(spec),
        created_at: spec.created_at,
        updated_at: spec.created_at,
      })),
    )
    .select("id, center_id");
  if (manualErr) throw new Error(`Failed to seed manual_entries: ${manualErr.message}`);

  console.log(
    `  ✓ Seeded ${createdAuto.length} automatic_entries and ${createdManual.length} manual_entries across both factories.`,
  );

  return {
    automatic: splitGroup(autoSpecs, createdAuto),
    manual: splitGroup(manualSpecs, createdManual),
  };
}
