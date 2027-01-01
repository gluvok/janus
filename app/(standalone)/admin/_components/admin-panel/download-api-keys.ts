import { downloadFile } from "@/lib/download-file";
import { factorySlug, type AddedCenters, type CreatedFactory } from "@/lib/schemas/onboarding";

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

/** 5 in "Center 5 of Acme", the form the server gives every new center. */
const centerNumber = ({ name }: { name: string }) => /\d+/.exec(name)?.[0] ?? "center";

/**
 * Saves the centers’ API keys as a CSV file, with the factory’s own key and the admin sign-in
 * when a factory was just created. Files for added centers name their numbers, which are never
 * used twice, so they don’t overwrite earlier ones.
 */
export function downloadApiKeys(result: AddedCenters | CreatedFactory): void {
  const { factory, centers } = result;
  const rows = [
    ["name", "value"],
    ["Factory", factory.name],
    ...("admin" in result
      ? [
          ["Factory API key", result.api_key],
          ["Admin username", result.admin.username],
          ["Admin password", result.admin.password],
        ]
      : []),
    ...centers.map((center) => [center.name, center.api_key]),
  ];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n");
  const slug = factorySlug(factory.name);
  const first = centers[0];
  const last = centers[centers.length - 1];
  downloadFile(
    csv,
    "admin" in result
      ? `${slug}_api_keys.csv`
      : `${slug}_centers_${centerNumber(first)}_to_${centerNumber(last)}_api_keys.csv`,
    "text/csv",
  );
}
