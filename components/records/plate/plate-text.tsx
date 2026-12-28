import { HugeiconsIcon } from "@hugeicons/react";
import { CameraOff01Icon } from "@hugeicons/core-free-icons";
import { NO_PLATE_DETECTED } from "@/lib/schemas/entries";
import { cn } from "@/lib/utils";

/** A vehicle's plate as text. An unread one is marked with an icon, sized to the text. */
export function PlateText({
  plate,
  iconColor,
  unreadClassName,
}: {
  plate: string;
  iconColor?: string;
  /** For places sized for a real plate, which the unread marker is much longer than. */
  unreadClassName?: string;
}) {
  if (plate !== NO_PLATE_DETECTED) return <span translate="no">{plate}</span>;
  return (
    // Inline, not flex, so that a corrected plate’s strike-through crosses it.
    <span className={cn("whitespace-nowrap", unreadClassName)}>
      <HugeiconsIcon
        icon={CameraOff01Icon}
        color={iconColor}
        className="mr-[0.35em] inline size-[1em] align-[-0.125em]"
        aria-hidden="true"
      />
      {plate}
    </span>
  );
}
