import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { useState } from "react";

import type { Props } from "./entries.server";

// ponytail: placeholder row and column; the real entry columns and the list query come later.
type Entry = { id: number };

const features = tableFeatures({});
const helper = createColumnHelper<typeof features, Entry>();
const columns = helper.columns([helper.accessor("id", { header: "ID" })]);
const NO_ENTRIES: Entry[] = [];

export default function EntriesPage({ user }: Props) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <div className="p-6">
        <h1 className="text-lg font-semibold">Entries</h1>
        <p className="text-sm text-muted-foreground">Signed in as {user?.name}</p>
        <EntriesTable />
      </div>
    </QueryClientProvider>
  );
}

function EntriesTable() {
  const table = useTable({ features, columns, data: NO_ENTRIES });

  return (
    <table className="mt-4 w-full text-sm">
      <thead>
        {table.getHeaderGroups().map((group) => (
          <tr key={group.id}>
            {group.headers.map((header) => (
              <th key={header.id} className="text-left">
                {header.isPlaceholder ? null : <table.FlexRender header={header} />}
              </th>
            ))}
          </tr>
        ))}
      </thead>
      <tbody>
        {table.getRowModel().rows.map((row) => (
          <tr key={row.id}>
            {row.getAllCells().map((cell) => (
              <td key={cell.id}>
                <table.FlexRender cell={cell} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
