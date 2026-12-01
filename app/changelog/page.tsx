"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useModeStore } from "@/stores/use-mode-store";

export default function ChangelogPage() {
  const router = useRouter();
  const mode = useModeStore((s) => s.modes.changelog);

  useEffect(() => {
    router.replace(`/changelog/${mode}`);
  }, [mode, router]);

  return null;
}
