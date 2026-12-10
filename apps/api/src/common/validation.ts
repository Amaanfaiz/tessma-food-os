import { HttpStatus, StandardSchemaValidationPipe } from '@nestjs/common';
import { ApiError, type FieldIssue } from './api-error.js';

/** Validates every @Body/@Param/@Query that declares a Zod schema, with our error shape. */
export function validationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) => {
      const details: FieldIssue[] = issues.map((issue) => ({
        path: (issue.path ?? [])
          .map((p) => (typeof p === 'object' && p !== null && 'key' in p ? String(p.key) : String(p)))
          .join('.'),
        message: issue.message,
      }));
      return new ApiError(HttpStatus.BAD_REQUEST, 'validation_failed', 'Some values are not valid.', details);
    },
  });
}
