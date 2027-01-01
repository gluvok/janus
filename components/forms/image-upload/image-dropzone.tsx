import { useDropzone, type FileRejection } from "react-dropzone";
import { HugeiconsIcon } from "@hugeicons/react";
import { ImageAdd01Icon } from "@hugeicons/core-free-icons";
import { DecorativeSpinner } from "@/components/decorative-spinner";
import { cn } from "@/lib/utils";
import { ACCEPT } from "./upload-utils";

/** Takes photos by drop, paste or the file dialog, up to `remaining` more. */
export function ImageDropzone({
  id,
  remaining,
  isLocked,
  isCompressing,
  onDrop,
}: {
  id: string;
  remaining: number;
  isLocked: boolean;
  isCompressing: boolean;
  onDrop: (accepted: File[], rejections: FileRejection[]) => void;
}) {
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: ACCEPT,
    maxFiles: remaining,
    disabled: isLocked,
    onDrop,
  });

  return (
    <div
      {...getRootProps({
        role: "button",
        // react-dropzone drops it while locked, which would throw the focus out of the form.
        tabIndex: 0,
        // Named by the field’s label and its own text, and described by the field’s hint or error.
        id: `${id}-drop`,
        "aria-disabled": isLocked || undefined,
        "data-disabled": isLocked ? "" : undefined,
        "aria-labelledby": `${id}-label ${id}-drop`,
        "aria-describedby": `${id}-hint`,
        className: cn(
          "flex h-14 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-dashed border-input px-3 text-xs text-muted-foreground outline-none transition-colors duration-150 ease-out hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50",
          isDragActive && "border-primary bg-primary/5 text-foreground",
          isLocked && "cursor-not-allowed opacity-60 hover:bg-transparent",
        ),
      })}
    >
      <input {...getInputProps({ id })} />
      {isCompressing ? (
        <DecorativeSpinner data-icon="inline-start" />
      ) : (
        <HugeiconsIcon icon={ImageAdd01Icon} className="size-4 shrink-0" aria-hidden="true" />
      )}
      {isCompressing
        ? "Compressing…"
        : remaining <= 0
          ? "Photo limit reached"
          : isDragActive
            ? "Drop photos to add them"
            : "Drop photos here or click to browse"}
    </div>
  );
}
