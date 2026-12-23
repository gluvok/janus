/**
 * The actions column stays pinned so View and the row menu never scroll away. Its solid
 * background hides the columns that scroll under it, so the row's tint is painted over it again
 * from `--row-tint`.
 */
export const PINNED_ACTIONS_CLASS =
  "sticky right-0 bg-card bg-[linear-gradient(var(--row-tint,transparent),var(--row-tint,transparent))] max-md:px-1.5 shadow-[-1px_0_0_var(--border)]";

/** A row's background, and the same colour as the tint of its pinned actions cell. */
export const HOVER_ROW_CLASS =
  "hover:bg-muted/35 hover:[--row-tint:color-mix(in_oklab,var(--muted)_35%,transparent)] has-aria-expanded:[--row-tint:color-mix(in_oklab,var(--muted)_50%,transparent)] data-[state=selected]:[--row-tint:var(--muted)]";

/** Soft tint for rows whose record was changed after capture and is not void: plate corrected. */
export const EDITED_ROW_CLASS =
  "bg-warning/10 [--row-tint:color-mix(in_oklab,var(--warning)_10%,transparent)] hover:bg-warning/15 hover:[--row-tint:color-mix(in_oklab,var(--warning)_15%,transparent)]";

/**
 * Subtle grey for void records: a muted background and muted text, which stays readable where fading
 * the cells would not.
 */
export const VOID_ROW_CLASS =
  "bg-muted/50 [--row-tint:color-mix(in_oklab,var(--muted)_50%,transparent)] hover:bg-muted/60 hover:[--row-tint:color-mix(in_oklab,var(--muted)_60%,transparent)] [&_.text-foreground]:text-muted-foreground";

/** Soft blue for split records, so they stand apart from void ones even with the type scrolled away. */
export const SPLIT_ROW_CLASS =
  "bg-slate/10 [--row-tint:color-mix(in_oklab,var(--slate)_10%,transparent)] hover:bg-slate/15 hover:[--row-tint:color-mix(in_oklab,var(--slate)_15%,transparent)] [&_.text-foreground]:text-muted-foreground";
