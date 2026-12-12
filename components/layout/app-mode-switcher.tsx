"use client";

import type { AppIcon } from "@/lib/icons";
import { usePathname } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { CpuIcon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { type EntityMode, useModeStore } from "@/stores/use-mode-store";
import { parseModeRoute } from "./app-breadcrumb";

const MODE_OPTIONS: Array<{
  value: EntityMode;
  label: string;
  icon: AppIcon;
}> = [
  { value: "automatic", label: "Automatic", icon: CpuIcon },
  { value: "manual", label: "Manual", icon: UserEdit01Icon },
];

export function AppModeSwitcher() {
  const pathname = usePathname();
  const modeRoute = parseModeRoute(pathname);
  const currentMode = useModeStore((state) =>
    modeRoute ? state.modes[modeRoute.entity] : "automatic",
  );
  const setMode = useModeStore((state) => state.setMode);

  if (!modeRoute) {
    return null;
  }

  // A toggle group lets the pressed item be clicked off; keep one mode always selected.
  const handleModeChange = (value: unknown[]) => {
    const next = value[0];
    if (next !== "automatic" && next !== "manual") return;
    setMode(modeRoute.entity, next);
  };

  return (
    <ToggleGroup
      variant="outline"
      size="sm"
      spacing={0}
      value={[currentMode]}
      onValueChange={handleModeChange}
      aria-label={`${modeRoute.title} mode`}
    >
      {MODE_OPTIONS.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          className="data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground data-pressed:hover:bg-primary data-pressed:hover:text-primary-foreground"
        >
          <HugeiconsIcon icon={option.icon} data-icon="inline-start" />
          {/* Icons alone on phones; the label still names the button there. */}
          <span className="sr-only sm:not-sr-only">{option.label}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
