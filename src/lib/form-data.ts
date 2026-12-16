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

/** A non-2xx answer, shaped like a FetchError: `getErrorMessage` and the 401 handler read it. */
export class PostFormError extends Error {
  readonly status: number;
  readonly data: unknown;

  constructor(status: number, data: unknown) {
    super(`[POST] ${status}`);
    this.name = "FetchError";
    this.status = status;
    this.data = data;
  }
}

/** The JSON body of a response, or undefined when it is empty or not JSON. */
async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * POSTs multipart `formData` on the platform fetch (typed fetch sends JSON only). Resolves with
 * the parsed body; a non-2xx answer throws a `PostFormError` with the status and parsed body.
 */
export async function postForm<T = unknown>(url: string, formData: FormData): Promise<T> {
  const response = await globalThis.fetch(url, { method: "POST", body: formData });
  const data = await readJson(response);
  if (!response.ok) throw new PostFormError(response.status, data);
  return data as T;
}
