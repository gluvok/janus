"use client";

import { Suspense, use } from "react";
import { browser } from "react-dom";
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

type ModeRoute = NonNullable<ReturnType<typeof parseModeRoute>>;

export function AppModeSwitcher() {
  const modeRoute = parseModeRoute(usePathname());
  if (!modeRoute) {
    return null;
  }

  return (
    // The server can't see the saved mode, so it renders the toggle with nothing pressed.
    <Suspense fallback={<ModeToggle modeRoute={modeRoute} value={[]} disabled />}>
      <SavedModeToggle modeRoute={modeRoute} />
    </Suspense>
  );
}

function SavedModeToggle({ modeRoute }: { modeRoute: ModeRoute }) {
  use(browser("The automatic/manual mode is saved in localStorage."));
  const currentMode = useModeStore((state) => state.modes[modeRoute.entity]);
  const setMode = useModeStore((state) => state.setMode);

  // A toggle group lets the pressed item be clicked off; keep one mode always selected.
  const handleModeChange = (value: unknown[]) => {
    const next = value[0];
    if (next !== "automatic" && next !== "manual") return;
    setMode(modeRoute.entity, next);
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
