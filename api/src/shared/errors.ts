/**
 * A business-rule violation. The server turns it into `{ code, message, details }` with this HTTP status
 * (src/server.ts), so domain code stays free of HTTP concerns and can be unit-tested on its own.
 *
 * `code` is stable and machine-readable. The web app maps it to Thai or English text, so wording
 * lives in one place per language (REQ-001 BR-20).
 */
export class DomainError extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409;
  readonly code: string;
  readonly details: Record<string, unknown> | undefined;

  constructor(code: string, status: 400 | 401 | 403 | 404 | 409 = 409, details?: Record<string, unknown>, message?: string) {
    super(message ?? code);
    this.name = 'DomainError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}
