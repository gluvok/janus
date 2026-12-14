import { defineHandler, type InferProps } from "void";

// The table fetches its rows in the browser through TanStack Query, so skip server rendering.
export const ssr = false;

export const loader = defineHandler((c) => ({ user: c.get("shared").user }));

export type Props = InferProps<typeof loader>;
