// A fixed circle while the legend sits beside or under it, then it grows with the card up to
// 18rem and stays centred, so wide screens do not get an oversized chart.
export const CHART_BOX =
  "size-48 shrink-0 lg:size-full lg:min-h-48 lg:max-h-72 lg:max-w-72 lg:self-center lg:justify-self-center";

// Labels drawn on the chart use the page background color: light on the dark bars of the
// light theme, dark on the light bars of the dark theme.
export const ON_CHART_LABEL = "fill-background text-[11px] font-medium lg:text-xs";

export const ON_CHART_DETAIL = "fill-background text-[10px] tabular-nums opacity-90 lg:text-[11px]";

/** Pies narrower than this (px) wrap each slice's name onto two lines so it fits. */
export const COMPACT_LABEL_BELOW = 280;

/** Gap in px between stacked lines of a pie slice label. */
export const LINE_HEIGHT = 12;

/** Slices smaller than this share are left unlabelled; the legend still lists them. */
export const MIN_LABELLED_SHARE = 0.08;

export const RADIAN = Math.PI / 180;
