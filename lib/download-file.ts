/**
 * How long the file stays in memory after the download starts. Revoking sooner can cancel the
 * download in some browsers, and the API keys saved this way can't be shown again.
 */
const RELEASE_AFTER_MS = 60_000;

/** Saves `content` to the browser's downloads as `fileName`, with no tab or viewer. */
export function downloadFile(content: string | Blob, fileName: string, type?: string): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), RELEASE_AFTER_MS);
}
