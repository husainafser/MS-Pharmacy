/** An error whose status and message are safe to send to the client. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: string
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const badRequest = (message = "Bad request.") => new AppError(400, message, "bad_request");
export const unauthorized = (message = "Unauthorized") => new AppError(401, message, "unauthorized");
export const forbidden = (message = "Forbidden") => new AppError(403, message, "forbidden");
export const notFound = (message = "Not found") => new AppError(404, message, "not_found");
