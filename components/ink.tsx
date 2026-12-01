import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Sumi ink marks. Each is a plain filled shape roughened by an SVG turbulence filter, which
 * gives the dry, uneven edge of a brush dragged across paper. They are decoration only.
 */
function InkTexture({ id, scale }: { id: string; scale: number }) {
  return (
    <filter id={id} x="-5%" y="-40%" width="110%" height="180%">
      <feTurbulence type="fractalNoise" baseFrequency="0.035 0.9" numOctaves="3" seed="7" />
      <feDisplacementMap in="SourceGraphic" scale={scale} />
    </filter>
  );
}

/** A single horizontal brush stroke, thick where the brush lands and thin where it lifts. */
export function InkStroke({ className }: { className?: string }) {
  const id = React.useId();
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 200 14"
      preserveAspectRatio="none"
      className={cn("h-2 w-24 text-foreground", className)}
    >
      <defs>
        <InkTexture id={id} scale={5} />
      </defs>
      <path
        fill="currentColor"
        filter={`url(#${id})`}
        d="M3 8.5C2 5 9 3.2 22 3.4c28 .5 62-.6 96 .4 30 .9 56 .6 77 2.4 3 .3 2.6 1.8-.4 2-22 1.4-50 2.6-82 2.9-36 .3-70 1.2-98 .6C8 11.500 4 11 3 8.500Z"
      />
    </svg>
  );
}

/** An ensō: the brush circle drawn in one breath, left open where the stroke runs dry. */
export function Enso({ className }: { className?: string }) {
  const id = React.useId();
  return (
    <svg aria-hidden="true" viewBox="0 0 120 120" className={cn("text-foreground", className)}>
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
