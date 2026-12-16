// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { RecordBase, RecordKind } from "@/components/records/table/types";
import { useRecordTableDialogs } from "@/components/records/table/use-record-table-dialogs";
import { recordRowClassName } from "@/components/records/table/record-row-class-name";
import { EDITED_ROW_CLASS, VOID_ROW_CLASS } from "@/components/data-table";
import {
  evaluateEntryPlateEdit,
  evaluateWeighmentPlateEdit,
  type OperationalMode,
} from "@/lib/rbac";
import type { UserRole } from "@/schemas/users";

type Role = UserRole | null;

const ROLES: Role[] = ["admin", "manager", "operator", null];
const MODES: OperationalMode[] = ["automatic", "manual"];
const TYPES = {
  entry: ["in", "out", "void"],
  weighment: ["inbound", "outbound", "void", "split"],
} as const satisfies Record<RecordKind, readonly string[]>;

function record(overrides: Partial<RecordBase> = {}): RecordBase {
  return {
    id: 7,
    type: "in",
    vehicle_number: "MH12AB1234",
    changes: [],
    plate_edited: false,
    weighment_id: null,
    weighment_type: null,
    ...overrides,
  };
}

function setup(kind: RecordKind, role: Role, mode: OperationalMode) {
  return renderHook(() => useRecordTableDialogs<RecordBase>({ kind, role, mode }));
}

/** Clicks "Correct Plate" on a row and returns what the hook opened. */
function correctPlate(kind: RecordKind, role: Role, mode: OperationalMode, row: RecordBase) {
  const { result } = setup(kind, role, mode);
  act(() => result.current.onCorrectPlate(row));
  const { isCorrectPlateOpen, plateBlocked } = result.current;
  return { isCorrectPlateOpen, blocked: plateBlocked.open ? plateBlocked.reason : null };
}

/** Written from the policy table (admin edits any number of times, operator and manager once). */
function expectedPlateOutcome(
  role: Role,
  mode: OperationalMode,
  type: string,
  plateEdited: boolean,
) {
  if (mode !== "automatic") return { isCorrectPlateOpen: false, blocked: "unsupported-mode" };
  if (role === null) return { isCorrectPlateOpen: false, blocked: "permission" };
  if (type === "void") return { isCorrectPlateOpen: false, blocked: "voided" };
  if (type === "split") return { isCorrectPlateOpen: false, blocked: "split" };
  if (role !== "admin" && plateEdited) {
    return { isCorrectPlateOpen: false, blocked: "already-edited" };
  }
  return { isCorrectPlateOpen: true, blocked: null };
}

describe("plate correction choice", () => {
  it("opens the plate dialog for an operator on an unedited automatic row", () => {
    expect(correctPlate("entry", "operator", "automatic", record())).toEqual({
      isCorrectPlateOpen: true,
      blocked: null,
    });
  });

  it("explains 'already-edited' to an operator when plate_edited is true", () => {
    expect(correctPlate("entry", "operator", "automatic", record({ plate_edited: true }))).toEqual({
      isCorrectPlateOpen: false,
      blocked: "already-edited",
    });
  });

  it("opens the plate dialog for an admin even when plate_edited is true", () => {
    expect(correctPlate("entry", "admin", "automatic", record({ plate_edited: true }))).toEqual({
      isCorrectPlateOpen: true,
      blocked: null,
    });
  });

  it("explains 'unsupported-mode' in manual mode", () => {
    expect(correctPlate("weighment", "admin", "manual", record({ type: "inbound" }))).toEqual({
      isCorrectPlateOpen: false,
      blocked: "unsupported-mode",
    });
  });

  it("explains 'voided' for a void row", () => {
    expect(correctPlate("entry", "admin", "automatic", record({ type: "void" }))).toEqual({
      isCorrectPlateOpen: false,
      blocked: "voided",
    });
  });

  it("treats an entry paired into a voided weighment as voided", () => {
    expect(
      correctPlate(
        "entry",
        "admin",
        "automatic",
        record({ weighment_id: 3, weighment_type: "void" }),
      ),
    ).toEqual({ isCorrectPlateOpen: false, blocked: "voided" });
  });

  it("matches the rbac evaluators and the policy table for every role x mode x type x plateEdited", () => {
    let checked = 0;
    for (const kind of ["entry", "weighment"] as const) {
      for (const role of ROLES) {
        for (const mode of MODES) {
          for (const type of TYPES[kind]) {
            for (const plateEdited of [false, true]) {
              const row = record({ type, plate_edited: plateEdited });
              const evaluation =
                kind === "entry"
                  ? evaluateEntryPlateEdit({ role, mode, type: type as "in", plateEdited })
                  : evaluateWeighmentPlateEdit({
                      role,
                      mode,
                      type: type as "inbound",
                      plateEdited,
                    });
              const outcome = correctPlate(kind, role, mode, row);
              const label = JSON.stringify({ kind, role, mode, type, plateEdited });

              expect(outcome.isCorrectPlateOpen, label).toBe(evaluation.allowed);
              expect(outcome.blocked, label).toBe(evaluation.allowed ? null : evaluation.reason);
              expect(outcome, label).toEqual(expectedPlateOutcome(role, mode, type, plateEdited));
              checked += 1;
            }
          }
        }
      }
    }
    expect(checked).toBe((3 + 4) * 4 * 2 * 2);
  });
});

describe("void choice", () => {
  function voidClick(kind: RecordKind, role: Role, row: RecordBase) {
    const { result } = setup(kind, role, "automatic");
    act(() => result.current.onVoid(row));
    const { isVoidOpen, voidBlocked, voidRecord } = result.current;
    return {
      isVoidOpen,
      voidRecord,
      blocked: voidBlocked.open ? voidBlocked.reason : null,
      weighmentId: voidBlocked.weighmentId,
    };
  }

  it("opens the void dialog for a manager on a free entry", () => {
    const row = record();
    expect(voidClick("entry", "manager", row)).toMatchObject({
      isVoidOpen: true,
      voidRecord: row,
      blocked: null,
    });
  });

  it("explains 'permission' to an operator", () => {
    expect(voidClick("entry", "operator", record())).toMatchObject({
      isVoidOpen: false,
      blocked: "permission",
    });
  });

  it("explains 'already-void' for a void weighment, before permission", () => {
    expect(voidClick("weighment", "operator", record({ type: "void" }))).toMatchObject({
      isVoidOpen: false,
      blocked: "already-void",
    });
  });

  it("explains 'split' for a split weighment, before permission", () => {
    expect(voidClick("weighment", "operator", record({ type: "split" }))).toMatchObject({
      isVoidOpen: false,
      blocked: "split",
    });
  });

  it("explains 'linked' with the weighment id for an entry paired into a weighment", () => {
    expect(voidClick("entry", "admin", record({ weighment_id: 12 }))).toMatchObject({
      isVoidOpen: false,
      blocked: "linked",
      weighmentId: 12,
    });
  });

  it("gives an operator 'permission' on a linked entry, not 'linked'", () => {
    expect(voidClick("entry", "operator", record({ weighment_id: 12 }))).toMatchObject({
      isVoidOpen: false,
      blocked: "permission",
    });
  });

  it("gives a void entry that has a weighment_id 'already-void', not 'linked'", () => {
    expect(voidClick("entry", "admin", record({ type: "void", weighment_id: 12 }))).toMatchObject({
      isVoidOpen: false,
      blocked: "already-void",
    });
  });

  it("ignores weighment_id on a weighment", () => {
    expect(
      voidClick("weighment", "admin", record({ type: "inbound", weighment_id: 12 })),
    ).toMatchObject({ isVoidOpen: true, blocked: null });
  });

  it("lets a weighment be voided by an admin", () => {
    expect(voidClick("weighment", "admin", record({ type: "inbound" }))).toMatchObject({
      isVoidOpen: true,
      blocked: null,
    });
  });
});

describe("row class", () => {
  it("greys out void rows, marks plate_edited rows and leaves the rest alone", () => {
    expect(recordRowClassName({ type: "void", plate_edited: true })).toBe(VOID_ROW_CLASS);
    expect(recordRowClassName({ type: "in", plate_edited: true })).toBe(EDITED_ROW_CLASS);
    expect(recordRowClassName({ type: "in", plate_edited: false })).toBeUndefined();
    expect(recordRowClassName({ type: "in" })).toBeUndefined();
  });
});
