import * as React from "react";
import { cn } from "@/lib/utils";

/** An ensō: the brush circle drawn in one breath, left open where the stroke runs dry. */
export function Enso({ className }: { className?: string }) {
  const id = React.useId();
  return (
    <svg aria-hidden="true" viewBox="0 0 120 120" className={cn("text-primary", className)}>
      <defs>
        <filter id={id} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="3" seed="11" />
          <feDisplacementMap in="SourceGraphic" scale="6" />
        </filter>
      </defs>
      {/* Two offset arcs make a ring that is heavy at the bottom left and thin at the top right. */}
      <path
        fill="currentColor"
        filter={`url(#${id})`}
        d="M86 17C68 4 41 7 25 24 8 42 7 71 22 91c15 19 42 25 64 14 20-10 31-33 26-55-1-4-4-5-5-1 3 19-7 38-25 46-18 8-40 3-52-13C19 66 20 43 33 29 46 15 67 12 82 21c4 2 7-1 4-4Z"
      />
    </svg>
  );
}
