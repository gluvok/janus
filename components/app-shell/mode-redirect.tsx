"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useModeStore, type ModeEntity } from "@/stores/use-mode-store";
import { LoadingState } from "@/components/data-table/loading-state";

/** Sends `/entries`, `/weighments` or `/changelog` on to the mode last used for it. */
export function ModeRedirect({ entity }: { entity: ModeEntity }) {
  const router = useRouter();
  const mode = useModeStore((state) => state.modes[entity]);

  useEffect(() => {
    router.replace(`/${entity}/${mode}`);
  }, [entity, mode, router]);

  return <LoadingState />;
}
