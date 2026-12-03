"use client";

import * as React from "react";
import { ErrorCode, useDropzone, type FileRejection } from "react-dropzone";
import type { FieldError as FormFieldError, Merge } from "react-hook-form";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, ImageAdd01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Carousel, CarouselContent, CarouselItem } from "@/components/ui/carousel";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { compressImage } from "@/lib/compress-image";
import { cn } from "@/lib/utils";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGES_PER_READING } from "@/lib/validation/images";

const ACCEPT = Object.fromEntries(ALLOWED_IMAGE_TYPES.map((type) => [type, []]));

/** The message to show for a photos field: the list's own error, or the first photo's. */
export function imagesErrorMessage(
  error: Merge<FormFieldError, (FormFieldError | undefined)[]> | undefined,
): string | undefined {
  if (!error) return undefined;
  if (error.message) return error.message;
  return Array.isArray(error) ? error.find((photo) => photo?.message)?.message : undefined;
}

/** One message for everything a drop left out: unsupported files by name, then the limit. */
function describeRejections(rejections: FileRejection[]): string {
  const unsupported = rejections
    .filter(({ errors }) => errors.some((e) => e.code === ErrorCode.FileInvalidType))
    .map(({ file }) => file.name);
  const messages: string[] = [];
  if (unsupported.length > 0) {
    messages.push(`Photos must be JPEG, WebP, or PNG; skipped ${unsupported.join(", ")}.`);
  }
  if (unsupported.length < rejections.length) {
    messages.push(`Only ${MAX_IMAGES_PER_READING} photos allowed; extra photos were skipped.`);
  }
  return messages.join(" ");
}

/** One photo at a time: compressing several at once can exhaust memory on a phone. */
async function compressAll(files: File[]): Promise<File[]> {
  const compressed: File[] = [];
  for (const file of files) {
    compressed.push(await compressImage(file));
  }
  return compressed;
}

interface ImageUploadFieldProps {
  id: string;
  label: string;
  value: File[];
  onChange: (files: File[]) => void;
  error?: string;
  disabled?: boolean;
  /** Told while dropped photos are being compressed: they are not in `value` yet. */
  onCompressingChange?: (isCompressing: boolean) => void;
}

/**
 * Picks photos by drop, paste or file dialog, compresses them client-side into memory, and
 * previews them in a carousel. Files are only sent to the server when the parent form submits.
 */
export function ImageUploadField({
  id,
  label,
  value,
  onChange,
  error,
  disabled = false,
  onCompressingChange,
}: ImageUploadFieldProps) {
  const [isCompressing, setIsCompressing] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);

  const previews = React.useMemo(
    () => value.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [value],
  );

  React.useEffect(() => {
    return () => previews.forEach((p) => URL.revokeObjectURL(p.url));
  }, [previews]);

  const remaining = MAX_IMAGES_PER_READING - value.length;
  const isLocked = disabled || isCompressing || remaining <= 0;

  const handleDrop = async (accepted: File[], rejections: FileRejection[]) => {
    setLocalError(rejections.length > 0 ? describeRejections(rejections) : null);
    if (accepted.length === 0) return;

    setIsCompressing(true);
    onCompressingChange?.(true);
    const compressed = await compressAll(accepted).catch((err: unknown) => {
      setLocalError(err instanceof Error ? err.message : "Failed to process photo.");
      return null;
    });
    setIsCompressing(false);
    onCompressingChange?.(false);
    if (compressed) onChange([...value, ...compressed]);
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: ACCEPT,
    maxFiles: remaining,
    disabled: isLocked,
    onDrop: handleDrop,
  });

  const message = error ?? localError;

  return (
    <Field data-invalid={Boolean(message)}>
      <div className="flex items-center justify-between">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <span className="font-mono text-2xs text-muted-foreground">
          {value.length}/{MAX_IMAGES_PER_READING}
        </span>
      </div>

      {previews.length > 0 && (
        <Carousel className="w-full" opts={{ align: "start" }}>
          <CarouselContent>
            {previews.map((preview, idx) => (
              <CarouselItem key={preview.url} className="basis-1/3">
                <div className="group relative aspect-video overflow-hidden rounded-md border border-border/75 bg-muted/30">
                  <img
                    src={preview.url}
                    alt={`${label} ${idx + 1}`}
                    className="size-full object-cover"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-xs"
                    disabled={disabled}
                    onClick={() => {
                      setLocalError(null);
                      onChange(value.filter((f) => f !== preview.file));
                    }}
                    className="absolute top-1 right-1 size-5 rounded-full"
                    aria-label={`Remove photo ${idx + 1}`}
                  >
                    <HugeiconsIcon icon={Cancel01Icon} className="size-3" />
                  </Button>
                  <span className="absolute bottom-1 left-1 rounded bg-background/80 px-1 font-mono text-[10px] text-muted-foreground">
                    {Math.round(preview.file.size / 1024)} KB
                  </span>
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>
        </Carousel>
      )}

      <div
        {...getRootProps({
          role: "button",
          className: cn(
            "flex h-14 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-dashed border-border px-3 text-xs text-muted-foreground outline-none transition-colors hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50",
            isDragActive && "border-primary bg-primary/5 text-foreground",
            isLocked && "cursor-not-allowed opacity-60 hover:bg-transparent",
          ),
        })}
      >
        <input {...getInputProps({ id })} />
        {isCompressing ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <HugeiconsIcon icon={ImageAdd01Icon} className="size-4 shrink-0" />
        )}
        {isCompressing
          ? "Compressing…"
          : remaining <= 0
            ? "Photo limit reached"
            : isDragActive
              ? "Drop photos to add them"
              : "Drop photos here or click to browse"}
      </div>

      {message ? (
        <FieldError errors={[{ message }]} />
      ) : (
        <FieldDescription>
          JPEG, PNG or WebP. Cropped to 16:9 and compressed on your device to 1 MB or less each.
        </FieldDescription>
      )}
    </Field>
  );
}
