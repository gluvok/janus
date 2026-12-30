/** The URL of an entry photo; keys start with the factory id (`routes/api/photos/[...key].ts`). */
export function photoUrl(key: string): string {
  return `/api/photos/${key}`;
}
