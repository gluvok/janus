/** Saves `content` to the browser's downloads as `fileName`, without opening it. */
export function downloadFile(content: string, fileName: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Revoking in the same task can cancel the download in some browsers, and the API keys saved
  // this way can't be shown again.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
