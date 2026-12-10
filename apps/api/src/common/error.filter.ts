import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import type { ErrorBody, ErrorCode } from './api-error.js';

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: 'validation_failed',
  [HttpStatus.UNAUTHORIZED]: 'unauthenticated',
  [HttpStatus.FORBIDDEN]: 'forbidden',
  [HttpStatus.NOT_FOUND]: 'not_found',
  [HttpStatus.CONFLICT]: 'conflict',
  [HttpStatus.TOO_MANY_REQUESTS]: 'too_many_attempts',
};

/**
 * Turns every error into { error: { code, message, details? } }.
 * Unexpected errors are logged on the server and answered with a generic 500: no stack traces,
 * SQL or internal messages ever reach the client.
 */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('ErrorFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (isErrorBody(body)) {
        res.status(status).json(body);
        return;
      }
      // Nest's own exceptions (e.g. unknown route → 404): keep the status, use our shape.
      const message = typeof body === 'string' ? body : exception.message;
      const out: ErrorBody = { error: { code: CODE_BY_STATUS[status] ?? 'internal_error', message } };
      res.status(status).json(out);
      return;
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    const out: ErrorBody = { error: { code: 'internal_error', message: 'Something went wrong.' } };
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json(out);
  }
}

function isErrorBody(value: unknown): value is ErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof (value as { error: unknown }).error === 'object'
  );
}
