import { HttpException, HttpStatus } from '@nestjs/common';

/** Machine-readable error codes. Clients switch on these, never on the message text. */
export type ErrorCode =
  | 'validation_failed'
  | 'tenant_required'
  | 'tenant_not_found'
  | 'not_found'
  | 'internal_error';

export interface FieldIssue {
  /** Dotted path to the bad value, e.g. "params.brandId". */
  path: string;
  message: string;
}

/** The one error shape every endpoint returns: { error: { code, message, details? } }. */
export interface ErrorBody {
  error: { code: ErrorCode; message: string; details?: FieldIssue[] };
}

export class ApiError extends HttpException {
  constructor(status: HttpStatus, code: ErrorCode, message: string, details?: FieldIssue[]) {
    const body: ErrorBody = { error: { code, message, ...(details ? { details } : {}) } };
    super(body, status);
  }

  static notFound(what: string): ApiError {
    return new ApiError(HttpStatus.NOT_FOUND, 'not_found', `${what} not found.`);
  }
}
