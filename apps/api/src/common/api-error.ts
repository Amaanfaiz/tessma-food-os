import { HttpException, HttpStatus } from '@nestjs/common';

/** Machine-readable error codes. Clients switch on these, never on the message text. */
export type ErrorCode =
  | 'validation_failed'
  | 'unauthenticated'
  | 'invalid_credentials'
  | 'too_many_attempts'
  | 'email_taken'
  | 'forbidden'
  | 'password_change_required'
  | 'not_found'
  | 'conflict'
  | 'already_accepted'
  | 'not_your_order'
  | 'basket_changed'
  | 'already_ordered'
  | 'table_changed'
  | 'slot_unavailable'
  | 'orders_off'
  | 'delivery_unavailable'
  | 'allergies_unread'
  | 'payment_failed'
  | 'payment_unavailable'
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

  static conflict(message: string): ApiError {
    return new ApiError(HttpStatus.CONFLICT, 'conflict', message);
  }
}

/** Prisma error codes we turn into API errors (duck-typed: no dependency on the runtime class). */
export function prismaErrorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined;
}

/**
 * Runs a database write and turns rule violations into API errors: a duplicate unique value
 * (P2002) → 409 with `conflict`, a missing row (P2025, e.g. an update scoped to the tenant that
 * matched nothing) → 404 for `notFound`.
 */
export async function withWriteErrors<T>(run: () => Promise<T>, messages: { notFound: string; conflict?: string }): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const code = prismaErrorCode(error);
    if (code === 'P2002') throw ApiError.conflict(messages.conflict ?? 'This value is already used.');
    if (code === 'P2025') throw ApiError.notFound(messages.notFound);
    throw error;
  }
}
