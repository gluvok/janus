import { createContext } from "react";
import type { User } from "@/lib/schemas/users";
import type { Factory } from "@/lib/schemas/factory";

export type ServerSession = { user: User; factory: Factory } | null;

/**
 * The server's session lookup, passed down unresolved so only the components that need the user
 * wait for it. Unwrap it with `use()` behind a `<Suspense>` boundary.
 */
export const SessionContext = createContext<Promise<ServerSession> | null>(null);
