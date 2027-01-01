// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { EntryPairing } from "@/components/records/details/entry-pairing";
import { EntryReceiptPairing } from "@/components/weighment-receipt/sections/entry-pairing";
import { automaticEntry } from "./helpers/factory-api-records";

test("an unpaired entry and its slip name the pairing wait instead of promising a pair", () => {
  const entry = { ...automaticEntry, type: "in" as const, weighment_id: null, weighment: null };
  render(
    <>
      <EntryPairing entry={entry} />
      <EntryReceiptPairing entry={entry} />
    </>,
  );
  expect(screen.getAllByText(/^Not paired\..*within the factory’s pairing wait\.$/)).toHaveLength(
    2,
  );
});
