"use client";

import { Suspense, use, useEffect } from "react";
import { SessionContext, type ServerSession } from "@/stores/session-context";
import { userStore } from "@/stores/use-user-store";
import { factoryStore } from "@/stores/use-factory-store";

/** Copies the server's session into the stores once it streams in. */
function SessionSync({ sessionPromise }: { sessionPromise: Promise<ServerSession> }) {
  const session = use(sessionPromise);
  useEffect(() => {
    userStore.getState().setUser(session?.user ?? null);
    factoryStore.getState().setFactory(session?.factory ?? null);
  }, [session]);
  return null;
}

/** Hands the unresolved session down, so only the components that read the user wait for it. */
export function SessionProvider({
  sessionPromise,
  children,
}: {
  sessionPromise: Promise<ServerSession>;
  children: React.ReactNode;
}) {
  return (
    <SessionContext value={sessionPromise}>
      <Suspense fallback={null}>
        <SessionSync sessionPromise={sessionPromise} />
      </Suspense>
      {children}
    </SessionContext>
  );
}
