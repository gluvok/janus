/** Puts a validated form's values into FormData; a list of files repeats its key. */
export function toFormData(values: Record<string, string | number | File[]>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (Array.isArray(value)) {
      for (const file of value) formData.append(key, file);
    } else {
      formData.set(key, String(value));
    }
  }
  return formData;
}
