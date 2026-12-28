import { http } from "@/lib/http";
import type { Factory } from "@/lib/schemas/factory";
import type { User } from "@/lib/schemas/users";
import { useFactoryStore } from "@/stores/use-factory-store";
import { useUserStore } from "@/stores/use-user-store";

/** The signed-in user and their factory, as /api/users/me and /api/auth/login return them. */
export type ClientSession = { user: User; factory: Factory };

// Everyone signed in on this tab since it loaded, kept when their session ends.
const tabUserIds = new Set<number>();

/** Whether this tab may still hold someone else's pages, with their open dialogs and drafts. */
export function hasOtherUsersPages(user: User): boolean {
  return tabUserIds.size > (tabUserIds.has(user.id) ? 1 : 0);
}

/** Clears tracked tab users; intended for test isolation only. */
export function resetSessionTabUsers(): void {
  tabUserIds.clear();
}

/** Fills or, with `null`, clears both stores the app reads the session from. */
export function setSession(session: ClientSession | null): void {
  if (session) tabUserIds.add(session.user.id);
  useUserStore.getState().setUser(session?.user ?? null);
  useFactoryStore.getState().setFactory(session?.factory ?? null);
}

/** Re-reads the signed-in user and factory and puts them in the stores. */
export async function fetchSession(signal?: AbortSignal): Promise<ClientSession> {
  const res = await http.get<{ data: ClientSession }>("/api/users/me", { signal });
  setSession(res.data.data);
  return res.data.data;
}
