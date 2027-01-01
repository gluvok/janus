import { AxiosError, AxiosHeaders } from "axios";

/** The error Axios throws when the app's API answers with a failure. */
export const apiError = (data: unknown, status = 400) =>
  new AxiosError(`Request failed with status code ${status}`, undefined, undefined, undefined, {
    status,
    data,
    statusText: "",
    headers: {},
    config: { headers: new AxiosHeaders() },
  });
