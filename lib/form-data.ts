/**
 * Serializes a flat form payload (with primitive fields and File/Blob arrays) into FormData.
 */
export function toFormData(values: Record<string, unknown>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item instanceof Blob) {
          formData.append(key, item);
        } else if (item !== undefined && item !== null) {
          formData.append(key, String(item));
        }
      }
    } else if (value instanceof Blob) {
      formData.set(key, value);
    } else {
      formData.set(key, String(value));
    }
  }
  return formData;
}
