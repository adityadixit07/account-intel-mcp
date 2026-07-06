/**
 * Domain error taxonomy. Services throw these; the MCP tool wrapper maps them to
 * safe, structured tool errors (see mcp/toolWrapper.ts). Keeping them typed means
 * the transport layer never leaks stack traces or internals to the client.
 */
export type ErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "RATE_LIMITED"
  | "INTERNAL";

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super("VALIDATION", message);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id: string) {
    super("NOT_FOUND", `${resource} '${id}' was not found`);
  }
}

/** Missing/invalid token. */
export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super("UNAUTHORIZED", message);
  }
}

/** Authenticated, but the token lacks the required scope. */
export class ForbiddenError extends AppError {
  constructor(requiredScope: string) {
    super("FORBIDDEN", `Missing required scope: ${requiredScope}`);
  }
}

export class RateLimitError extends AppError {
  constructor(message = "Rate limit exceeded") {
    super("RATE_LIMITED", message);
  }
}
