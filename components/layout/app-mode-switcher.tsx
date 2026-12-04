"use client";

import { Suspense } from "react";
import type { AppIcon } from "@/lib/icons";
import { usePathname } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { CpuIcon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { EntityMode } from "@/lib/mode";
import { switchMode, useMode } from "@/hooks/use-mode";
import { parseModeRoute } from "./app-breadcrumb";

const MODE_OPTIONS: Array<{
  value: EntityMode;
  label: string;
  icon: AppIcon;
}> = [
  { value: "automatic", label: "Automatic", icon: CpuIcon },
  { value: "manual", label: "Manual", icon: UserEdit01Icon },
];

type ModeRoute = NonNullable<ReturnType<typeof parseModeRoute>>;

export function AppModeSwitcher() {
  const modeRoute = parseModeRoute(usePathname());
  if (!modeRoute) {
    return null;
  }

  return (
    // The prerendered shell has no URL query yet, so it shows the toggle with nothing pressed.
    <Suspense fallback={<ModeToggle modeRoute={modeRoute} value={[]} disabled />}>
      <UrlModeToggle modeRoute={modeRoute} />
    </Suspense>
  );
}

function UrlModeToggle({ modeRoute }: { modeRoute: ModeRoute }) {
  const currentMode = useMode();

  // A toggle group lets the pressed item be clicked off; keep one mode always selected.
  const handleModeChange = (value: unknown[]) => {
    const next = value[0];
    if (next !== "automatic" && next !== "manual") return;
    switchMode(next);
  };

  return (
    <ModeToggle modeRoute={modeRoute} value={[currentMode]} onValueChange={handleModeChange} />
  );
}

function ModeToggle({
  modeRoute,
  value,
  onValueChange,
  disabled,
}: {
  modeRoute: ModeRoute;
  value: EntityMode[];
  onValueChange?: (value: unknown[]) => void;
  disabled?: boolean;
}) {
  return (
    <ToggleGroup
      variant="outline"
      size="sm"
      spacing={0}
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      aria-label={`${modeRoute.title} mode`}
    >
      {MODE_OPTIONS.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          className="data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground data-pressed:hover:bg-primary data-pressed:hover:text-primary-foreground"
        >
          <HugeiconsIcon icon={option.icon} data-icon="inline-start" />
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
