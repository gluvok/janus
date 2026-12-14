import type { AddedCenters, CreatedFactory } from "@/lib/schemas/onboarding";

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

function factorySlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Saves the centers' API keys as a CSV file, with the admin sign-in when a factory was just
 * created. Files for added centers name their range, so they don't overwrite earlier ones.
 */
export function downloadApiKeys({
  factory,
  centers,
  admin,
}: AddedCenters & { admin?: CreatedFactory["admin"] }): void {
  const rows = [
    ["name", "value"],
    ["Factory", factory.name],
    ...(admin
      ? [
          ["Admin username", admin.username],
          ["Admin password", admin.password],
        ]
      : []),
    ...centers.map((center) => [center.name, center.api_key]),
  ];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = admin
    ? `${admin.username.replace(/_admin$/, "")}_api_keys.csv`
    : `${factorySlug(factory.name)}_${centers.length}_new_centers_api_keys.csv`;
  link.click();
  // Revoking in the same task can cancel the download in some browsers, and these
  // credentials can't be shown again.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
