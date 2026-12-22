type LookupResult = { data: unknown; error: { message: string } | null };

/** A supabase client whose every session lookup answers `result`; `onEq` sees what was asked for. */
export const sessionLookupClient = (
  result: LookupResult,
  onEq?: (column: string, value: unknown) => void,
) => ({
  from: () => ({
    select: () => ({
      eq: (column: string, value: unknown) => {
        onEq?.(column, value);
        return { maybeSingle: async () => result };
      },
    }),
  }),
});
