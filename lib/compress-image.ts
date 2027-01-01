/**
 * Lower than the server's MAX_IMAGE_BYTES: a weighment sends six photos in one request, and some
 * hosts refuse a body over 4.5 MB.
 */
const TARGET_IMAGE_BYTES = 700_000;
const MAX_DIMENSION = 1600;
const QUALITY_STEPS = [0.85, 0.75, 0.65, 0.55, 0.45];
const FILE_EXTENSION_REGEX = /\.[^.]+$/;

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/** The largest 16:9 rectangle centred in a `width` x `height` image, in source pixels. */
export function centerCrop16x9(width: number, height: number) {
  const sw = Math.min(width, Math.round((height * 16) / 9));
  const sh = Math.min(height, Math.round((width * 9) / 16));
  return { sx: Math.round((width - sw) / 2), sy: Math.round((height - sh) / 2), sw, sh };
}

/**
 * Crops an image to 16:9 around its centre and compresses it in the browser (kept in memory,
 * never uploaded raw) to a JPEG of at most TARGET_IMAGE_BYTES: scales the longest side to
 * MAX_DIMENSION, then lowers quality and size until it fits.
 */
export async function compressImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const { sx, sy, sw, sh } = centerCrop16x9(bitmap.width, bitmap.height);
  const initialScale = Math.min(1, MAX_DIMENSION / sw);
  let scale = initialScale;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Canvas is not supported in this browser.");
  }

  try {
    while (scale > initialScale * 0.1) {
      canvas.width = Math.round(sw * scale);
      canvas.height = Math.round(sh * scale);
      // White background so transparent PNGs don't turn black as JPEG.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

      for (const quality of QUALITY_STEPS) {
        const blob = await canvasToBlob(canvas, quality);
        if (blob && blob.size <= TARGET_IMAGE_BYTES) {
          const baseName = file.name.replace(FILE_EXTENSION_REGEX, "") || "photo";
          return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
        }
      }
      scale *= 0.75;
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    bitmap.close();
  }

  throw new Error(`Could not compress ${file.name} enough.`);
}
