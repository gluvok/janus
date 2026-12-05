import type { CreatedFactory } from "@/lib/schemas/onboarding";

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

/** Saves the new factory's admin sign-in and its centers' API keys as a CSV file. */
export function downloadApiKeys({ factory, admin, centers }: CreatedFactory): void {
  const rows = [
    ["name", "value"],
    ["Factory", factory.name],
    ["Admin username", admin.username],
    ["Admin password", admin.password],
    ...centers.map((center) => [center.name, center.api_key]),
  ];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${admin.username.replace(/_admin$/, "")}_api_keys.csv`;
  link.click();
  // Revoking in the same task can cancel the download in some browsers, and these
  // credentials can't be shown again.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
