// Tests read process.env live, so vi.stubEnv applies after import; the real env.ts copies it once.
export const env = process.env;
