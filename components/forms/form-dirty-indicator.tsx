import { cn } from "@/lib/utils";

interface FormDirtyIndicatorProps {
  isDirty: boolean;
  className?: string;
}

export function FormDirtyIndicator({ isDirty, className }: FormDirtyIndicatorProps) {
  return (
    <div className={cn("flex items-center gap-2 text-2xs text-muted-foreground", className)}>
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          isDirty ? "bg-warning" : "bg-muted-foreground/60",
        )}
      />
      <span>{isDirty ? "You have unsaved changes." : "No unsaved changes."}</span>
    </div>
  );
}
