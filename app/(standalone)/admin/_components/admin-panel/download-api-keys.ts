import { downloadFile } from "@/lib/download-file";
import { factorySlug, type AddedCenters, type CreatedFactory } from "@/lib/schemas/onboarding";

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

/**
 * Saves the centers' API keys as a CSV file, with the factory's own key and the admin sign-in
 * when a factory was just created. Files for added centers name their range, so they don't
 * overwrite earlier ones.
 */
export function downloadApiKeys({
  factory,
  centers,
  admin,
  api_key,
}: AddedCenters & Partial<Pick<CreatedFactory, "admin" | "api_key">>): void {
  const rows = [
    ["name", "value"],
    ["Factory", factory.name],
    ...(api_key ? [["Factory API key", api_key]] : []),
    ...(admin
      ? [
          ["Admin username", admin.username],
          ["Admin password", admin.password],
        ]
      : []),
    ...centers.map((center) => [center.name, center.api_key]),
  ];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n");
  const slug = factorySlug(factory.name);
  downloadFile(
    csv,
    admin ? `${slug}_api_keys.csv` : `${slug}_${centers.length}_new_centers_api_keys.csv`,
    "text/csv",
  );
}
