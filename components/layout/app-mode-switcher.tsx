"use client";

import type { AppIcon } from "@/lib/icons";
import { usePathname } from "next/navigation";
import { CpuIcon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import { getRouteTitle, modeEntityForPath } from "@/lib/navigation";
import type { OperationalMode } from "@/lib/rbac";
import { useModeStore } from "@/stores/use-mode-store";
import { SegmentedToggle } from "./segmented-toggle";

const MODE_OPTIONS: Array<{
  value: OperationalMode;
  label: string;
  /** What phones show, where the full label would crowd the header. */
  shortLabel: string;
  icon: AppIcon;
}> = [
  { value: "automatic", label: "Automatic", shortLabel: "Auto", icon: CpuIcon },
  { value: "manual", label: "Manual", shortLabel: "Manual", icon: UserEdit01Icon },
];

export function AppModeSwitcher() {
  const pathname = usePathname();
  const entity = modeEntityForPath(pathname);
  const currentMode = useModeStore((state) => (entity ? state.modes[entity] : "automatic"));
  const setMode = useModeStore((state) => state.setMode);

  if (!entity) {
    return null;
  }

  return (
    <SegmentedToggle
      value={currentMode}
      onValueChange={(mode) => setMode(entity, mode)}
      options={MODE_OPTIONS}
      ariaLabel={`${getRouteTitle(pathname)} mode`}
      renderLabel={(option) => (
        <>
          <span className="sm:hidden">{option.shortLabel}</span>
          <span className="hidden sm:inline">{option.label}</span>
        </>
      )}
    />
  );
}
