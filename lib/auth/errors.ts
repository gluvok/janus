import "server-only";
export class AuthError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number, options?: ErrorOptions) {
    super(message, options);
    this.name = "AuthError";
    this.statusCode = statusCode;
  }
}
