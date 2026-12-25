export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}
export const badRequest = (m: string, d?: unknown) => new AppError(400, "bad_request", m, d);
export const unauthorized = (m = "Please log in") => new AppError(401, "unauthorized", m);
export const forbidden = (m = "You do not have access to this resource") => new AppError(403, "forbidden", m);
export const notFound = (m = "Not found") => new AppError(404, "not_found", m);
export const conflict = (m: string) => new AppError(409, "conflict", m);
export const tooMany = (m = "Too many attempts. Please wait and try again.") => new AppError(429, "rate_limited", m);
