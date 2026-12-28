"use client";

import * as React from "react";
import type { FileRejection } from "react-dropzone";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { getErrorMessage } from "@/lib/http";
import { MAX_IMAGES_PER_READING } from "@/lib/validation/images";
import { ImageDropzone } from "./image-dropzone";
import { ImagePreviewCarousel } from "./image-preview-carousel";
import { compressAll, describeRejections } from "./upload-utils";
import { useObjectUrls } from "./use-object-urls";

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
  const latestValueRef = React.useRef(value);
  const isMountedRef = React.useRef(true);
  const generationRef = React.useRef(0);

  React.useEffect(() => {
    latestValueRef.current = value;
  }, [value]);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      generationRef.current += 1;
    };
  }, []);

  // Invalidate any in-flight drop if the form resets or clears `value` externally.
  const prevLenRef = React.useRef(value.length);
  React.useEffect(() => {
    if (value.length < prevLenRef.current) generationRef.current += 1;
    prevLenRef.current = value.length;
  }, [value.length]);

  const previews = useObjectUrls(value);

  const remaining = MAX_IMAGES_PER_READING - value.length;
  const isLocked = disabled || isCompressing || remaining <= 0;

  const handleDrop = async (accepted: File[], rejections: FileRejection[]) => {
    setLocalError(rejections.length > 0 ? describeRejections(rejections) : null);
    if (accepted.length === 0) return;

    const gen = generationRef.current;
    setIsCompressing(true);
    onCompressingChange?.(true);
    const compressed = await compressAll(accepted).catch((err: unknown) => {
      if (isMountedRef.current && gen === generationRef.current) {
        setLocalError(
          getErrorMessage(err, "Couldn’t process photo. Try another JPEG, PNG, or WebP file."),
        );
      }
      return null;
    });
    if (isMountedRef.current) {
      setIsCompressing(false);
      onCompressingChange?.(false);
      if (compressed && gen === generationRef.current) {
        const current = latestValueRef.current;
        const room = Math.max(0, MAX_IMAGES_PER_READING - current.length);
        if (room > 0) onChange([...current, ...compressed.slice(0, room)]);
      }
    }
  };

  const message = error ?? localError;

  return (
    <Field data-invalid={Boolean(message)}>
      <div className="flex items-center justify-between">
        <FieldLabel id={`${id}-label`} htmlFor={id}>
          {label}
        </FieldLabel>
        <span className="font-mono text-2xs tabular-nums text-muted-foreground">
          {value.length}/{MAX_IMAGES_PER_READING}
        </span>
      </div>

      {previews.length > 0 ? (
        <ImagePreviewCarousel
          previews={previews}
          label={label}
          // The drop appends to the photos it started with, so a removal now would be undone.
          disabled={disabled || isCompressing}
          onRemove={(file) => {
            setLocalError(null);
            onChange(value.filter((f) => f !== file));
          }}
        />
      ) : null}

      <ImageDropzone
        id={id}
        remaining={remaining}
        isLocked={isLocked}
        isCompressing={isCompressing}
        onDrop={handleDrop}
      />

      {message ? (
        <FieldError id={`${id}-hint`} errors={[{ message }]} />
      ) : (
        <FieldDescription id={`${id}-hint`}>
          JPEG, PNG, or WebP. Cropped to 16:9 and compressed on your device to 1{"\u00A0"}MB or less
          each.
        </FieldDescription>
      )}
    </Field>
  );
}
